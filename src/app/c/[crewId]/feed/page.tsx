import type { Metadata } from "next";
import Link from "next/link";
import { CheckCircle2, ChevronDown, ChevronLeft, ChevronRight, CircleAlert, Coffee, Newspaper } from "lucide-react";
import { requireMembership } from "@/lib/session";
import { addDays, formatDay, isValidDateString, isWeekend, timeZoneLabel, todayIn } from "@/lib/dates";
import { buildQuery, cn, crewPath, pageParam, param } from "@/lib/utils";
import { getFeed, getNotPosted, listTeams } from "@/server/queries";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { AvatarStack } from "@/components/avatar-stack";
import { EmptyState } from "@/components/empty-state";
import { FilterForm } from "@/components/filter-form";
import { PageHeader } from "@/components/page-header";
import { Pagination } from "@/components/pagination";
import { PendingLink, PendingNavProvider, PendingRegion } from "@/components/pending-nav";
import { RelativeTime } from "@/components/relative-time";
import { StatusBadge } from "@/components/status-badge";
import { UserAvatar } from "@/components/user-avatar";

export const metadata: Metadata = { title: "Feed" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default async function FeedPage({
  params,
  searchParams,
}: {
  params: Promise<{ crewId: string }>;
  searchParams: SearchParams;
}) {
  const { crewId } = await params;
  const { crew } = await requireMembership(crewId);
  const sp = await searchParams;
  const feedPath = crewPath(crew.id, "feed");

  const today = todayIn(crew.timezone);
  const rawDate = param(sp.date);
  const date = isValidDateString(rawDate) && rawDate <= today ? rawDate : today;
  const team = param(sp.team) || undefined;
  const page = pageParam(sp.page);
  const npage = pageParam(sp.npage);

  const [teams, feed, notPosted] = await Promise.all([
    listTeams(crew.id),
    getFeed({ crewId: crew.id, date, team, page }),
    getNotPosted({ crewId: crew.id, date, team, page: npage }),
  ]);

  const isToday = date === today;
  const weekend = isWeekend(date);
  const base = { date: isToday ? undefined : date, team };
  const dayHref = (d: string) => `${feedPath}${buildQuery({ date: d === today ? undefined : d, team })}`;

  return (
    <PendingNavProvider>
      <div className="mx-auto max-w-3xl space-y-6">
        <PageHeader
          title="Feed"
          description={
            <>
              {formatDay(date)}
              {isToday && <span className="type-meta"> · today, {timeZoneLabel(crew.timezone)}</span>}
            </>
          }
        />

        {/* Toolbar: day navigation + team filter */}
        <FilterForm
          action={feedPath}
          className="bg-card flex flex-wrap items-center gap-2 rounded-lg border p-2 shadow-xs"
          aria-label="Feed filters"
        >
          <div className="flex items-center gap-1">
            <Button asChild variant="ghost" size="icon" aria-label="Previous day">
              <PendingLink href={dayHref(addDays(date, -1))} scroll={false}>
                <ChevronLeft />
              </PendingLink>
            </Button>
            <Input
              type="date"
              name="date"
              defaultValue={date}
              max={today}
              aria-label="Date"
              className="w-[9.75rem] tabular-nums"
              key={date}
            />
            {isToday ? (
              <Button variant="ghost" size="icon" disabled aria-label="Next day">
                <ChevronRight />
              </Button>
            ) : (
              <Button asChild variant="ghost" size="icon" aria-label="Next day">
                <PendingLink href={dayHref(addDays(date, 1))} scroll={false}>
                  <ChevronRight />
                </PendingLink>
              </Button>
            )}
          </div>
          {!isToday && (
            <Button asChild variant="outline" size="sm">
              <PendingLink href={dayHref(today)} scroll={false}>
                Today
              </PendingLink>
            </Button>
          )}
          <div className="w-full sm:ml-auto sm:w-48">
            <NativeSelect name="team" defaultValue={team ?? ""} aria-label="Team" key={team ?? ""}>
              <option value="">All teams</option>
              {teams.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </NativeSelect>
          </div>
          <noscript>
            <Button type="submit" variant="outline" size="sm">
              Apply
            </Button>
          </noscript>
        </FilterForm>

        <PendingRegion className="space-y-6">
          {notPosted.total === 0 && feed.items.length > 0 && (
            <p className="text-status-resolved-foreground flex items-center gap-2 text-sm">
              <CheckCircle2 className="size-4" aria-hidden /> Everyone{team ? ` in ${team}` : ""} has posted.
            </p>
          )}

          {/* Not posted yet: compact avatar stack that expands into a list */}
          {notPosted.total > 0 && (
            <details
              className={cn(
                "group bg-card rounded-lg border shadow-xs",
                weekend && "bg-transparent opacity-80 shadow-none",
              )}
              open={npage > 1}
            >
              <summary className="flex cursor-pointer list-none items-center gap-3 rounded-lg px-4 py-3">
                {weekend ? (
                  <Coffee className="text-muted-foreground size-4 shrink-0" aria-hidden />
                ) : (
                  <AvatarStack users={notPosted.items} total={notPosted.total} />
                )}
                <span className="min-w-0 flex-1 text-sm">
                  {weekend ? (
                    <span className="text-muted-foreground">
                      Weekend · {notPosted.total} haven&apos;t posted, no pressure
                    </span>
                  ) : (
                    <>
                      <span className="font-medium">{notPosted.total} not posted yet</span>
                      <span className="type-meta hidden sm:inline"> · members without a standup</span>
                    </>
                  )}
                </span>
                <ChevronDown
                  className="text-muted-foreground size-4 shrink-0 transition-transform group-open:rotate-180"
                  aria-hidden
                />
              </summary>
              <div className="border-t px-4 py-3">
                <ul className="grid gap-x-4 gap-y-2.5 sm:grid-cols-2">
                  {notPosted.items.map((u) => (
                    <li key={u.id} className="flex min-w-0 items-center gap-2 text-sm">
                      <UserAvatar user={u} className="size-6" />
                      <span className="truncate">{u.name ?? u.email}</span>
                      {u.team && !team && <span className="type-meta shrink-0">{u.team}</span>}
                    </li>
                  ))}
                </ul>
                <Pagination
                  path={feedPath}
                  params={{ ...base, page: page > 1 ? page : undefined }}
                  page={npage}
                  hasNext={notPosted.hasNext}
                  pageKey="npage"
                />
              </div>
            </details>
          )}

          {/* Standups */}
          {feed.items.length === 0 ? (
            page > 1 ? (
              <EmptyState icon={Newspaper} title="No more standups" description="You've reached the end of this day." />
            ) : (
              <EmptyState
                icon={Newspaper}
                title={isToday ? "No standups yet today" : `No standups on ${formatDay(date)}`}
                description={isToday ? "Be the first. It takes a minute." : "Nobody posted on this day."}
                action={
                  <Button asChild size="sm">
                    <Link href={crewPath(crew.id, "today")}>{isToday ? "Post your standup" : "Go to today"}</Link>
                  </Button>
                }
              />
            )
          ) : (
            <ul className="space-y-4">
              {feed.items.map((s) => (
                <li key={s.id}>
                  <article className="bg-card rounded-xl border shadow-xs" aria-labelledby={`s-${s.id}`}>
                    <header className="flex items-center gap-3 px-4 pt-4 sm:px-5">
                      <UserAvatar user={s.user} className="size-9" />
                      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1">
                        <h2 id={`s-${s.id}`} className="truncate text-sm font-semibold">
                          {s.user.name ?? s.user.email}
                        </h2>
                        {s.user.team && (
                          <Badge variant="outline" className="font-normal">
                            {s.user.team}
                          </Badge>
                        )}
                      </div>
                      <RelativeTime date={s.updatedAt} className="type-meta shrink-0" />
                    </header>
                    <div className="grid gap-4 px-4 py-4 sm:grid-cols-2 sm:gap-0 sm:px-5">
                      <section className="min-w-0 sm:pr-5">
                        <h3 className="type-label">Yesterday</h3>
                        <p className="mt-1.5 text-sm leading-relaxed break-words whitespace-pre-wrap">{s.yesterday}</p>
                      </section>
                      <section className="min-w-0 border-t pt-4 sm:border-t-0 sm:border-l sm:pt-0 sm:pl-5">
                        <h3 className="type-label">Today</h3>
                        <p className="mt-1.5 text-sm leading-relaxed break-words whitespace-pre-wrap">{s.today}</p>
                      </section>
                    </div>
                    {s.blockers.length > 0 && (
                      <footer className="space-y-1 border-t px-2 py-2">
                        {s.blockers.map((b) => (
                          <Link
                            key={b.id}
                            href={crewPath(crew.id, `blockers/${b.id}`)}
                            className="hover:bg-accent flex min-w-0 items-center gap-2 rounded-md px-2 py-1.5 text-sm transition-colors"
                          >
                            <CircleAlert className="text-muted-foreground size-4 shrink-0" aria-hidden />
                            <span className="sr-only">Blocker:</span>
                            <span className="min-w-0 flex-1 truncate">{b.title}</span>
                            <StatusBadge status={b.status} />
                          </Link>
                        ))}
                      </footer>
                    )}
                  </article>
                </li>
              ))}
            </ul>
          )}

          <Pagination
            path={feedPath}
            params={{ ...base, npage: npage > 1 ? npage : undefined }}
            page={page}
            hasNext={feed.hasNext}
          />
        </PendingRegion>
      </div>
    </PendingNavProvider>
  );
}

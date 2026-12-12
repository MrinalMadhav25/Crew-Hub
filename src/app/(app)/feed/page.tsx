import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { requireUser } from "@/lib/session";
import { addDays, formatDateTime, formatDay, isValidDateString, istToday } from "@/lib/dates";
import { buildQuery, pageParam, param } from "@/lib/utils";
import { getFeed, getNotPosted, listTeams } from "@/server/queries";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { FilterForm } from "@/components/filter-form";
import { Pagination } from "@/components/pagination";
import { StatusBadge } from "@/components/status-badge";
import { UserAvatar } from "@/components/user-avatar";

export const metadata: Metadata = { title: "Feed" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default async function FeedPage({ searchParams }: { searchParams: SearchParams }) {
  await requireUser();
  const sp = await searchParams;

  const today = istToday();
  const rawDate = param(sp.date);
  const date = isValidDateString(rawDate) && rawDate <= today ? rawDate : today;
  const team = param(sp.team) || undefined;
  const page = pageParam(sp.page);
  const npage = pageParam(sp.npage);

  const [teams, feed, notPosted] = await Promise.all([
    listTeams(),
    getFeed({ date, team, page }),
    getNotPosted({ date, team, page: npage }),
  ]);

  const base = { date: date === today ? undefined : date, team };
  const dayHref = (d: string) => `/feed${buildQuery({ date: d === today ? undefined : d, team })}`;

  return (
    <div className="space-y-6">
      <div className="space-y-3">
        <h1 className="text-2xl font-semibold tracking-tight">Feed</h1>

        <FilterForm action="/feed" className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1">
            <Button asChild variant="ghost" size="icon" aria-label="Previous day">
              <Link href={dayHref(addDays(date, -1))}>
                <ChevronLeft />
              </Link>
            </Button>
            <Input type="date" name="date" defaultValue={date} max={today} aria-label="Date" className="w-40" key={date} />
            {date < today ? (
              <Button asChild variant="ghost" size="icon" aria-label="Next day">
                <Link href={dayHref(addDays(date, 1))}>
                  <ChevronRight />
                </Link>
              </Button>
            ) : (
              <span className="size-9" />
            )}
          </div>
          <div className="min-w-40 flex-1 sm:flex-none">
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
            <Button type="submit" variant="outline">
              Apply
            </Button>
          </noscript>
        </FilterForm>

        <p className="text-muted-foreground text-sm">
          {formatDay(date)}
          {date === today && " (today, IST)"}
        </p>
      </div>

      <details className="group rounded-xl border" open={notPosted.total > 0 && notPosted.total <= 10}>
        <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-4 py-3 text-sm font-medium">
          <span>
            Not posted yet <span className="text-muted-foreground font-normal">({notPosted.total})</span>
          </span>
          <ChevronRight className="text-muted-foreground size-4 transition-transform group-open:rotate-90" />
        </summary>
        <div className="border-t px-4 py-3">
          {notPosted.total === 0 ? (
            <p className="text-muted-foreground text-sm">Everyone has posted. 🎉</p>
          ) : (
            <>
              <ul className="grid gap-2 sm:grid-cols-2">
                {notPosted.items.map((u) => (
                  <li key={u.id} className="flex min-w-0 items-center gap-2 text-sm">
                    <UserAvatar user={u} className="size-6" />
                    <span className="truncate">{u.name ?? u.email}</span>
                    {u.team && !team && <span className="text-muted-foreground shrink-0 text-xs">{u.team}</span>}
                  </li>
                ))}
              </ul>
              <Pagination path="/feed" params={{ ...base, page: page > 1 ? page : undefined }} page={npage} hasNext={notPosted.hasNext} pageKey="npage" />
            </>
          )}
        </div>
      </details>

      {feed.items.length === 0 ? (
        <p className="text-muted-foreground rounded-xl border border-dashed p-8 text-center text-sm">
          {page > 1 ? "No more standups." : "No standups posted for this day yet."}
        </p>
      ) : (
        <ul className="space-y-4">
          {feed.items.map((s) => (
            <li key={s.id}>
              <Card className="gap-3">
                <CardHeader className="flex flex-row items-center gap-3">
                  <UserAvatar user={s.user} className="size-9" />
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-medium">{s.user.name ?? s.user.email}</div>
                    <div className="text-muted-foreground text-xs">
                      {s.user.team ?? "No team"} · {formatDateTime(s.updatedAt)}
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="space-y-3 text-sm">
                  <section>
                    <h3 className="text-muted-foreground text-xs font-medium uppercase tracking-wide">Yesterday</h3>
                    <p className="mt-1 whitespace-pre-wrap break-words">{s.yesterday}</p>
                  </section>
                  <section>
                    <h3 className="text-muted-foreground text-xs font-medium uppercase tracking-wide">Today</h3>
                    <p className="mt-1 whitespace-pre-wrap break-words">{s.today}</p>
                  </section>
                  {s.blockers.length > 0 && (
                    <div className="flex flex-col gap-2 pt-1">
                      {s.blockers.map((b) => (
                        <Link
                          key={b.id}
                          href={`/blockers/${b.id}`}
                          className="hover:bg-accent flex min-w-0 items-center gap-2 rounded-md border px-3 py-2"
                        >
                          <Badge variant="outline" className="shrink-0">
                            Blocker
                          </Badge>
                          <span className="min-w-0 flex-1 truncate">{b.title}</span>
                          <StatusBadge status={b.status} className="shrink-0" />
                        </Link>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            </li>
          ))}
        </ul>
      )}

      <Pagination path="/feed" params={{ ...base, npage: npage > 1 ? npage : undefined }} page={page} hasNext={feed.hasNext} />
    </div>
  );
}

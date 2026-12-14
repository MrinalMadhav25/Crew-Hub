import type { Metadata } from "next";
import Link from "next/link";
import { CircleCheckBig, Clock, Hand, Inbox, Search, SearchX, X } from "lucide-react";
import { blockerStatus, type BlockerStatus } from "@/db/schema";
import { requireMembership } from "@/lib/session";
import { formatAge } from "@/lib/dates";
import { buildQuery, cn, crewPath, pageParam, param, paramList } from "@/lib/utils";
import { countBlockersByStatus, listBlockers, listTeams, popularTags } from "@/server/queries";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { EmptyState } from "@/components/empty-state";
import { Hint } from "@/components/hint";
import { FilterForm } from "@/components/filter-form";
import { PageHeader } from "@/components/page-header";
import { Pagination } from "@/components/pagination";
import { PendingLink, PendingNavProvider, PendingRegion } from "@/components/pending-nav";
import { RelativeTime } from "@/components/relative-time";
import { StatusBadge } from "@/components/status-badge";
import { UserAvatar } from "@/components/user-avatar";

export const metadata: Metadata = { title: "Blockers" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const TABS: { status: BlockerStatus; label: string }[] = [
  { status: "open", label: "Open" },
  { status: "claimed", label: "Claimed" },
  { status: "resolved", label: "Resolved" },
];

const EMPTY: Record<BlockerStatus, { title: string; description: string; icon: typeof Inbox }> = {
  open: { title: "No open blockers. Nice.", description: "Everyone is unblocked right now.", icon: CircleCheckBig },
  claimed: { title: "Nothing claimed", description: "Open blockers that someone picks up show here.", icon: Hand },
  resolved: { title: "No resolved blockers yet", description: "Resolutions collect here so the next person can find them.", icon: Inbox },
};

/** Open blockers older than this are highlighted as stale. */
const STALE_MS = 24 * 60 * 60 * 1000;

/** Request time, read once per render. */
function requestTime() {
  return Date.now();
}

export default async function BlockersPage({
  params,
  searchParams,
}: {
  params: Promise<{ crewId: string }>;
  searchParams: SearchParams;
}) {
  const { crewId } = await params;
  const { crew } = await requireMembership(crewId);
  const sp = await searchParams;
  const boardPath = crewPath(crew.id, "blockers");

  const rawStatus = param(sp.status);
  const status: BlockerStatus = (blockerStatus.enumValues as readonly string[]).includes(rawStatus ?? "")
    ? (rawStatus as BlockerStatus)
    : "open";
  const team = param(sp.team) || undefined;
  const q = param(sp.q)?.trim().slice(0, 100) || undefined;
  const tags = [...new Set(paramList(sp.tag).map((t) => t.toLowerCase()).filter(Boolean))].slice(0, 5);
  const page = pageParam(sp.page);

  const [teams, chips, counts, list] = await Promise.all([
    listTeams(crew.id),
    popularTags(crew.id),
    countBlockersByStatus({ crewId: crew.id, team, tags, q }),
    listBlockers({ crewId: crew.id, status, team, tags, q, page }),
  ]);

  const now = requestTime();
  const filters = { status: status === "open" ? undefined : status, team, q, tag: tags };
  const href = (overrides: Partial<typeof filters>) => `${boardPath}${buildQuery({ ...filters, ...overrides })}`;
  const toggleTag = (tag: string) =>
    href({ tag: tags.includes(tag) ? tags.filter((t) => t !== tag) : [...tags, tag] });
  const chipTags = [...new Set([...tags, ...chips])];
  const hasFilters = Boolean(team || q || tags.length);
  const clearHref = href({ team: undefined, q: undefined, tag: [] });
  const empty = EMPTY[status];

  return (
    <PendingNavProvider>
      <div className="mx-auto max-w-3xl space-y-5">
        <PageHeader title="Blockers" description="Help each other get unstuck. Newest first." />

        <div className="space-y-3">
          {/* Status tabs (links, so they're shareable and keyboard-friendly) */}
          <nav aria-label="Blocker status" className="bg-muted grid grid-cols-3 rounded-lg p-1 sm:inline-grid">
            {TABS.map((t) => {
              const active = t.status === status;
              return (
                <PendingLink
                  key={t.status}
                  href={href({ status: t.status === "open" ? undefined : t.status })}
                  scroll={false}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium whitespace-nowrap transition-colors sm:px-4",
                    active ? "bg-card text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {t.label}
                  <span
                    className={cn(
                      "rounded px-1 text-xs tabular-nums",
                      active ? "bg-muted text-foreground" : "text-muted-foreground",
                    )}
                  >
                    {counts[t.status]}
                  </span>
                </PendingLink>
              );
            })}
          </nav>

          {/* Toolbar: search, team, tags */}
          <div className="bg-card rounded-lg border shadow-xs">
            <FilterForm action={boardPath} className="flex flex-col gap-2 p-2 sm:flex-row" aria-label="Blocker filters">
              {filters.status && <input type="hidden" name="status" value={filters.status} />}
              {tags.map((t) => (
                <input key={t} type="hidden" name="tag" value={t} />
              ))}
              <div className="relative flex-1">
                <Search
                  className="text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2"
                  aria-hidden
                />
                <Input
                  type="search"
                  name="q"
                  defaultValue={q}
                  key={q}
                  placeholder="Search title, description, resolution…"
                  aria-label="Search blockers"
                  className="pl-8"
                />
              </div>
              <div className="sm:w-44">
                <NativeSelect name="team" defaultValue={team ?? ""} key={team ?? ""} aria-label="Team">
                  <option value="">All teams</option>
                  {teams.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </NativeSelect>
              </div>
            </FilterForm>

            {chipTags.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 border-t px-3 py-2.5">
                <span className="type-meta mr-1" id="tag-filter-label">
                  Tags
                </span>
                <ul className="contents" aria-labelledby="tag-filter-label">
                  {chipTags.map((tag) => {
                    const active = tags.includes(tag);
                    return (
                      <li key={tag}>
                        <PendingLink
                          href={toggleTag(tag)}
                          scroll={false}
                          aria-pressed={active}
                          aria-label={`${active ? "Remove" : "Add"} tag filter ${tag}`}
                          className={cn(
                            "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs transition-colors",
                            active
                              ? "border-primary bg-primary text-primary-foreground"
                              : "text-muted-foreground hover:bg-accent hover:text-foreground",
                          )}
                        >
                          #{tag}
                          {active && <X className="size-3" aria-hidden />}
                        </PendingLink>
                      </li>
                    );
                  })}
                </ul>
                {hasFilters && (
                  <PendingLink
                    href={clearHref}
                    scroll={false}
                    className="text-muted-foreground hover:text-foreground ml-auto text-xs underline-offset-4 hover:underline"
                  >
                    Clear filters
                  </PendingLink>
                )}
              </div>
            )}
          </div>
        </div>

        <PendingRegion className="space-y-5">
          {list.items.length === 0 ? (
            page > 1 ? (
              <EmptyState icon={Inbox} title="No more blockers" description="You've reached the end of the list." />
            ) : hasFilters ? (
              <EmptyState
                icon={SearchX}
                title="No blockers match these filters"
                description="Try a different search, or clear the filters."
                action={
                  <Button asChild variant="outline" size="sm">
                    <PendingLink href={clearHref} scroll={false}>
                      Clear filters
                    </PendingLink>
                  </Button>
                }
              />
            ) : (
              <EmptyState
                icon={empty.icon}
                title={empty.title}
                description={empty.description}
                action={
                  <Button asChild variant="outline" size="sm">
                    <Link href={crewPath(crew.id, "today")}>Go to today&apos;s standup</Link>
                  </Button>
                }
              />
            )
          ) : (
            <ul className="bg-card divide-y overflow-hidden rounded-xl border shadow-xs">
              {list.items.map((b) => {
                const stale = b.status === "open" && now - b.createdAt.getTime() > STALE_MS;
                return (
                  <li
                    key={b.id}
                    className={cn(
                      // Stretched link: the title link covers the row; the timestamp and claimer
                      // avatar sit above it so their tooltips work on hover, focus and tap.
                      "hover:bg-accent/60 relative flex gap-3 border-l-2 border-l-transparent px-4 py-3.5 transition-colors",
                      "has-[a:focus-visible]:outline-ring has-[a:focus-visible]:outline-2 has-[a:focus-visible]:-outline-offset-2",
                      stale && "border-l-status-open bg-status-open-subtle/40",
                    )}
                  >
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <StatusBadge status={b.status} />
                        {stale && (
                          <Badge variant="outline" className="text-status-open-foreground border-status-open/40">
                            <Clock aria-hidden /> Waiting {formatAge(b.createdAt, now)}
                          </Badge>
                        )}
                      </div>
                      <h2 className="text-sm font-medium break-words">
                        <Link href={crewPath(crew.id, `blockers/${b.id}`)} className="outline-none after:absolute after:inset-0">
                          {b.title}
                        </Link>
                      </h2>
                      <div className="type-meta flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span className="flex min-w-0 items-center gap-1.5">
                          <UserAvatar user={b.author} className="size-4" />
                          <span className="truncate">{b.author.name ?? b.author.email}</span>
                        </span>
                        {b.author.team && <span>· {b.author.team}</span>}
                        <span>
                          · <RelativeTime date={b.createdAt} className="relative z-10" />
                        </span>
                        {b.tags.map((t) => (
                          <span key={t} className="bg-muted rounded px-1.5 py-px">
                            #{t}
                          </span>
                        ))}
                      </div>
                    </div>
                    {b.claimer?.id && (
                      <div className="relative z-10 flex shrink-0 items-start pt-0.5">
                        <Hint content={`Claimed by ${b.claimer.name ?? b.claimer.email}`} side="left">
                          <span tabIndex={0} className="focus-ring rounded-full">
                            <UserAvatar
                              user={{ name: b.claimer.name, email: b.claimer.email ?? "", image: b.claimer.image ?? null }}
                              className="size-6"
                            />
                            <span className="sr-only">Claimed by {b.claimer.name ?? b.claimer.email}</span>
                          </span>
                        </Hint>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}

          <Pagination path={boardPath} params={filters} page={page} hasNext={list.hasNext} />
        </PendingRegion>
      </div>
    </PendingNavProvider>
  );
}

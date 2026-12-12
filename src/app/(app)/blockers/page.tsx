import type { Metadata } from "next";
import Link from "next/link";
import { Search, X } from "lucide-react";
import { blockerStatus, type BlockerStatus } from "@/db/schema";
import { requireUser } from "@/lib/session";
import { formatDateTime } from "@/lib/dates";
import { buildQuery, cn, pageParam, param, paramList } from "@/lib/utils";
import { countBlockersByStatus, listBlockers, listTeams, popularTags } from "@/server/queries";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { FilterForm } from "@/components/filter-form";
import { Pagination } from "@/components/pagination";
import { StatusBadge } from "@/components/status-badge";
import { UserAvatar } from "@/components/user-avatar";

export const metadata: Metadata = { title: "Blockers" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const TABS: { status: BlockerStatus; label: string }[] = [
  { status: "open", label: "Open" },
  { status: "claimed", label: "Claimed" },
  { status: "resolved", label: "Resolved" },
];

export default async function BlockersPage({ searchParams }: { searchParams: SearchParams }) {
  await requireUser();
  const sp = await searchParams;

  const rawStatus = param(sp.status);
  const status: BlockerStatus = (blockerStatus.enumValues as readonly string[]).includes(rawStatus ?? "")
    ? (rawStatus as BlockerStatus)
    : "open";
  const team = param(sp.team) || undefined;
  const q = param(sp.q)?.trim().slice(0, 100) || undefined;
  const tags = [...new Set(paramList(sp.tag).map((t) => t.toLowerCase()).filter(Boolean))].slice(0, 5);
  const page = pageParam(sp.page);

  const [teams, chips, counts, list] = await Promise.all([
    listTeams(),
    popularTags(),
    countBlockersByStatus({ team, tags, q }),
    listBlockers({ status, team, tags, q, page }),
  ]);

  const filters = { status: status === "open" ? undefined : status, team, q, tag: tags };
  const href = (overrides: Partial<typeof filters>) => `/blockers${buildQuery({ ...filters, ...overrides })}`;
  const toggleTag = (tag: string) =>
    href({ tag: tags.includes(tag) ? tags.filter((t) => t !== tag) : [...tags, tag] });
  const chipTags = [...new Set([...tags, ...chips])];
  const hasFilters = Boolean(team || q || tags.length);

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-semibold tracking-tight">Blockers</h1>

      <nav aria-label="Status" className="bg-muted text-muted-foreground inline-flex w-full rounded-lg p-1 sm:w-auto">
        {TABS.map((t) => (
          <Link
            key={t.status}
            href={href({ status: t.status === "open" ? undefined : t.status })}
            aria-current={t.status === status ? "page" : undefined}
            className={cn(
              "flex-1 rounded-md px-3 py-1.5 text-center text-sm font-medium whitespace-nowrap transition-colors sm:flex-none",
              t.status === status ? "bg-background text-foreground shadow-sm" : "hover:text-foreground",
            )}
          >
            {t.label} <span className="text-muted-foreground text-xs">{counts[t.status]}</span>
          </Link>
        ))}
      </nav>

      <FilterForm action="/blockers" className="flex flex-col gap-2 sm:flex-row">
        {filters.status && <input type="hidden" name="status" value={filters.status} />}
        {tags.map((t) => (
          <input key={t} type="hidden" name="tag" value={t} />
        ))}
        <div className="relative flex-1">
          <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2" />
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
        <div className="flex flex-wrap gap-1.5" aria-label="Filter by tag">
          {chipTags.map((tag) => {
            const active = tags.includes(tag);
            return (
              <Link
                key={tag}
                href={toggleTag(tag)}
                aria-pressed={active}
                className={cn(
                  "rounded-full border px-2.5 py-0.5 text-xs transition-colors",
                  active ? "bg-primary text-primary-foreground border-primary" : "hover:bg-accent",
                )}
              >
                #{tag}
              </Link>
            );
          })}
          {hasFilters && (
            <Link
              href={href({ team: undefined, q: undefined, tag: [] })}
              className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1 px-2 py-0.5 text-xs"
            >
              <X className="size-3" /> Clear filters
            </Link>
          )}
        </div>
      )}

      {list.items.length === 0 ? (
        <p className="text-muted-foreground rounded-xl border border-dashed p-8 text-center text-sm">
          {page > 1 ? "No more blockers." : hasFilters ? "No blockers match these filters." : `No ${status} blockers.`}
        </p>
      ) : (
        <ul className="space-y-3">
          {list.items.map((b) => (
            <li key={b.id}>
              <Link href={`/blockers/${b.id}`} className="block">
                <Card className="hover:bg-accent/50 gap-2 px-4 py-4 transition-colors">
                  <div className="flex items-start justify-between gap-3">
                    <h2 className="min-w-0 font-medium break-words">{b.title}</h2>
                    <StatusBadge status={b.status} className="shrink-0" />
                  </div>
                  <p className="text-muted-foreground line-clamp-2 text-sm break-words">{b.description}</p>
                  <div className="text-muted-foreground flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs">
                    <span className="flex items-center gap-1.5">
                      <UserAvatar user={b.author} className="size-5" />
                      {b.author.name ?? b.author.email}
                      {b.author.team && <> · {b.author.team}</>}
                    </span>
                    <span>{formatDateTime(b.createdAt)}</span>
                    {b.claimer?.id && <span>Claimed by {b.claimer.name ?? b.claimer.email}</span>}
                    {b.tags.map((t) => (
                      <Badge key={t} variant="secondary">
                        #{t}
                      </Badge>
                    ))}
                  </div>
                </Card>
              </Link>
            </li>
          ))}
        </ul>
      )}

      <Pagination path="/blockers" params={filters} page={page} hasNext={list.hasNext} />
    </div>
  );
}

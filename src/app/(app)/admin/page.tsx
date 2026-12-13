import type { Metadata } from "next";
import { Search, UsersRound } from "lucide-react";
import { requireAdmin } from "@/lib/session";
import { pageParam, param } from "@/lib/utils";
import { listTeams, listUsers } from "@/server/queries";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { EmptyState } from "@/components/empty-state";
import { FilterForm } from "@/components/filter-form";
import { PageHeader } from "@/components/page-header";
import { Pagination } from "@/components/pagination";
import { PendingLink, PendingNavProvider, PendingRegion } from "@/components/pending-nav";
import { UserAvatar } from "@/components/user-avatar";
import { RoleTeamFields } from "./user-row";

export const metadata: Metadata = { title: "People" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default async function AdminPage({ searchParams }: { searchParams: SearchParams }) {
  const me = await requireAdmin();
  const sp = await searchParams;
  const q = param(sp.q)?.trim().slice(0, 100) || undefined;
  const page = pageParam(sp.page);

  const [teams, list] = await Promise.all([listTeams(), listUsers({ q, page })]);

  return (
    <PendingNavProvider>
      <div className="mx-auto max-w-4xl space-y-5">
        <PageHeader title="People" description="Set roles and teams. People appear here after their first sign-in." />

        <FilterForm action="/admin" className="bg-card rounded-lg border p-2 shadow-xs" aria-label="Search people">
          <div className="relative">
            <Search
              className="text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2"
              aria-hidden
            />
            <Input
              type="search"
              name="q"
              defaultValue={q}
              key={q}
              placeholder="Search name, email or team…"
              aria-label="Search people"
              className="pl-8"
            />
          </div>
        </FilterForm>

        <datalist id="team-options">
          {teams.map((t) => (
            <option key={t} value={t} />
          ))}
        </datalist>

        <PendingRegion className="space-y-5">
          {list.items.length === 0 ? (
            <EmptyState
              icon={UsersRound}
              title="No people found"
              description={q ? "Nobody matches that search." : "People show up after they sign in."}
              action={
                q ? (
                  <Button asChild variant="outline" size="sm">
                    <PendingLink href="/admin" scroll={false}>
                      Clear search
                    </PendingLink>
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <div className="bg-card overflow-hidden rounded-xl border shadow-xs">
              <table className="w-full text-sm">
                <thead className="bg-muted/50 hidden border-b md:table-header-group">
                  <tr className="type-label text-left">
                    <th scope="col" className="px-4 py-2.5 font-medium">Person</th>
                    <th scope="col" className="w-32 px-2 py-2.5 font-medium">Role</th>
                    <th scope="col" className="w-44 px-2 py-2.5 font-medium">Team</th>
                    <th scope="col" className="w-44 px-4 py-2.5 font-medium">
                      <span className="sr-only">Save</span>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {list.items.map((u) => (
                    <tr key={u.id} className="grid grid-cols-2 gap-x-3 gap-y-2 p-4 md:table-row md:p-0">
                      <th scope="row" className="col-span-2 text-left font-normal md:px-4 md:py-3">
                        <div className="flex min-w-0 items-center gap-3">
                          <UserAvatar user={u} />
                          <div className="min-w-0">
                            <div className="truncate font-medium">
                              {u.name ?? u.email}
                              {u.id === me.id && <span className="type-meta font-normal"> (you)</span>}
                            </div>
                            <div className="type-meta truncate">{u.email}</div>
                          </div>
                        </div>
                      </th>
                      <RoleTeamFields
                        user={{ id: u.id, role: u.role, team: u.team }}
                        personLabel={u.name ?? u.email}
                        isSelf={u.id === me.id}
                      />
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <Pagination path="/admin" params={{ q }} page={page} hasNext={list.hasNext} />
        </PendingRegion>
      </div>
    </PendingNavProvider>
  );
}

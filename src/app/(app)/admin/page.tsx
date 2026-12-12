import type { Metadata } from "next";
import { requireAdmin } from "@/lib/session";
import { pageParam, param } from "@/lib/utils";
import { listTeams, listUsers } from "@/server/queries";
import { Input } from "@/components/ui/input";
import { FilterForm } from "@/components/filter-form";
import { Pagination } from "@/components/pagination";
import { UserAvatar } from "@/components/user-avatar";
import { UserRow } from "./user-row";

export const metadata: Metadata = { title: "People" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default async function AdminPage({ searchParams }: { searchParams: SearchParams }) {
  const me = await requireAdmin();
  const sp = await searchParams;
  const q = param(sp.q)?.trim().slice(0, 100) || undefined;
  const page = pageParam(sp.page);

  const [teams, list] = await Promise.all([listTeams(), listUsers({ q, page })]);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">People</h1>
        <p className="text-muted-foreground text-sm">Set roles and teams. People appear here after their first sign-in.</p>
      </div>

      <FilterForm action="/admin">
        <Input type="search" name="q" defaultValue={q} key={q} placeholder="Search name, email or team…" aria-label="Search people" />
      </FilterForm>

      <datalist id="team-options">
        {teams.map((t) => (
          <option key={t} value={t} />
        ))}
      </datalist>

      {list.items.length === 0 ? (
        <p className="text-muted-foreground rounded-xl border border-dashed p-8 text-center text-sm">No people found.</p>
      ) : (
        <ul className="divide-y rounded-xl border">
          {list.items.map((u) => (
            <li key={u.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
              <div className="flex min-w-0 flex-1 items-center gap-3">
                <UserAvatar user={u} />
                <div className="min-w-0">
                  <div className="truncate text-sm font-medium">{u.name ?? u.email}</div>
                  <div className="text-muted-foreground truncate text-xs">{u.email}</div>
                </div>
              </div>
              <UserRow user={{ id: u.id, role: u.role, team: u.team }} isSelf={u.id === me.id} />
            </li>
          ))}
        </ul>
      )}

      <Pagination path="/admin" params={{ q }} page={page} hasNext={list.hasNext} />
    </div>
  );
}

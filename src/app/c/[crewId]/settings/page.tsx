import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { CircleCheckBig } from "lucide-react";
import { requireMembership } from "@/lib/session";
import { canManageCrew, canViewMembers } from "@/lib/permissions";
import { formatJoinCode } from "@/lib/join-code";
import { timeZoneName } from "@/lib/timezones";
import { listMembers, listTeams } from "@/server/queries";
import { Badge } from "@/components/ui/badge";
import { CopyButton } from "@/components/copy-button";
import { PageHeader } from "@/components/page-header";
import { UserAvatar } from "@/components/user-avatar";
import { CrewDetailsForm, JoinToggle, MemberFields, RegenerateCodeButton } from "./settings-forms";

export const metadata: Metadata = { title: "Crew settings" };

const ROLE_LABEL = { owner: "Owner", mentor: "Mentor", member: "Member" } as const;

/** Absolute origin for the invite link, from the request (works locally and behind Vercel's proxy). */
async function origin() {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") || host.startsWith("127.") ? "http" : "https");
  return `${proto}://${host}`;
}

/** Owners edit everything; mentors can read the members list; members get a 404. */
export default async function SettingsPage({
  params,
  searchParams,
}: {
  params: Promise<{ crewId: string }>;
  searchParams: Promise<{ created?: string }>;
}) {
  const { crewId } = await params;
  const { user, crew, role } = await requireMembership(crewId);
  if (!canViewMembers(role)) notFound();
  const isOwner = canManageCrew(role);
  const { created } = await searchParams;

  const [members, teams] = await Promise.all([listMembers(crew.id), listTeams(crew.id)]);
  const code = formatJoinCode(crew.joinCode);
  const inviteUrl = `${await origin()}/join/${code}`;

  return (
    <div className="mx-auto max-w-4xl space-y-8">
      <PageHeader
        title="Crew settings"
        description={isOwner ? `Manage ${crew.name} and its members.` : `Members of ${crew.name}. Only owners can make changes.`}
      />

      {isOwner && created === "1" && (
        <p
          role="status"
          className="border-status-resolved/35 bg-status-resolved-subtle text-status-resolved-foreground flex gap-2 rounded-lg border p-3 text-sm"
        >
          <CircleCheckBig className="mt-0.5 size-4 shrink-0" aria-hidden />
          <span>
            <span className="font-medium">{crew.name} is ready.</span> Share the code or the invite link below to bring
            people in.
          </span>
        </p>
      )}

      {isOwner && (
        <section aria-labelledby="invite-title" className="bg-card space-y-5 rounded-xl border p-4 shadow-xs sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <h2 id="invite-title" className="type-section-title">
                Invite people
              </h2>
              <p className="text-muted-foreground text-sm">Anyone with the code or link can join while joining is on.</p>
            </div>
            <RegenerateCodeButton crewId={crew.id} />
          </div>

          <div className="grid gap-4 sm:grid-cols-[auto_1fr]">
            <div className="space-y-2">
              <p className="type-label" id="code-label">
                Join code
              </p>
              <div className="flex items-center gap-2">
                <code
                  aria-labelledby="code-label"
                  className="bg-muted rounded-md px-3 py-1.5 font-mono text-lg font-semibold tracking-widest"
                  data-testid="join-code"
                >
                  {code}
                </code>
                <CopyButton value={code} label="Copy join code" toastText="Join code copied" />
              </div>
            </div>
            <div className="min-w-0 space-y-2">
              <p className="type-label" id="link-label">
                Invite link
              </p>
              <div className="flex items-center gap-2">
                <input
                  readOnly
                  value={inviteUrl}
                  aria-labelledby="link-label"
                  className="border-input bg-muted/40 h-9 min-w-0 flex-1 rounded-md border px-3 font-mono text-xs"
                  data-testid="invite-link"
                />
                <CopyButton value={inviteUrl} label="Copy invite link" toastText="Invite link copied" />
              </div>
            </div>
          </div>

          <div className="border-t pt-4">
            <JoinToggle key={String(crew.joinEnabled)} crewId={crew.id} enabled={crew.joinEnabled} />
          </div>
        </section>
      )}

      {isOwner ? (
        <section aria-labelledby="details-title" className="bg-card space-y-4 rounded-xl border p-4 shadow-xs sm:p-6">
          <h2 id="details-title" className="type-section-title">
            Crew details
          </h2>
          <CrewDetailsForm key={`${crew.name}|${crew.timezone}`} crewId={crew.id} name={crew.name} timezone={crew.timezone} />
        </section>
      ) : (
        <p className="type-meta">Timezone: {timeZoneName(crew.timezone)}</p>
      )}

      <section aria-labelledby="members-title" className="space-y-3">
        <h2 id="members-title" className="type-section-title flex items-center gap-2">
          Members <span className="type-meta font-normal tabular-nums">{members.length}</span>
        </h2>
        <datalist id="team-options">
          {teams.map((t) => (
            <option key={t} value={t} />
          ))}
        </datalist>
        <div className="bg-card overflow-hidden rounded-xl border shadow-xs">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 hidden border-b md:table-header-group">
              <tr className="type-label text-left">
                <th scope="col" className="px-4 py-2.5 font-medium">Person</th>
                <th scope="col" className="w-32 px-2 py-2.5 font-medium">Role</th>
                <th scope="col" className="w-44 px-2 py-2.5 font-medium">Team</th>
                {isOwner && (
                  <th scope="col" className="w-52 px-4 py-2.5 font-medium">
                    <span className="sr-only">Actions</span>
                  </th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y">
              {members.map((m) => {
                const label = m.name ?? m.email;
                return (
                  <tr
                    key={m.id}
                    className="grid grid-cols-2 gap-x-3 gap-y-2 p-4 md:table-row md:p-0"
                  >
                    <th scope="row" className="col-span-2 text-left font-normal md:px-4 md:py-3">
                      <div className="flex min-w-0 items-center gap-3">
                        <UserAvatar user={m} />
                        <div className="min-w-0">
                          <div className="truncate font-medium">
                            {label}
                            {m.id === user.id && <span className="type-meta font-normal"> (you)</span>}
                          </div>
                          <div className="type-meta truncate">{m.email}</div>
                        </div>
                      </div>
                    </th>
                    {isOwner ? (
                      <MemberFields
                        crewId={crew.id}
                        member={{ id: m.id, role: m.role, team: m.team }}
                        label={label}
                        isSelf={m.id === user.id}
                      />
                    ) : (
                      <>
                        <td className="md:px-2 md:py-3">
                          <Badge variant={m.role === "member" ? "outline" : "secondary"}>{ROLE_LABEL[m.role]}</Badge>
                        </td>
                        <td className="type-meta md:px-2 md:py-3">{m.team ?? "No team"}</td>
                      </>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

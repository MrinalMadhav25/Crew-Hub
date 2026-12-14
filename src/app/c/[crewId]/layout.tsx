import { requireMembership } from "@/lib/session";
import { listMyCrews } from "@/server/queries";
import { AppShell } from "@/components/app-shell";
import { CrewProvider } from "@/components/crew-context";

/** Every page under /c/[crewId] requires membership; others get a 404. */
export default async function CrewLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ crewId: string }>;
}) {
  const { crewId } = await params;
  const { user, crew, role } = await requireMembership(crewId);
  const crews = await listMyCrews(user.id);

  return (
    <AppShell user={user} crew={{ id: crew.id, name: crew.name, role }} crews={crews}>
      <CrewProvider crewId={crew.id} timezone={crew.timezone}>
        {children}
      </CrewProvider>
    </AppShell>
  );
}

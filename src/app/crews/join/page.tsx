import type { Metadata } from "next";
import { requireUser } from "@/lib/session";
import { listMyCrews } from "@/server/queries";
import { AccountPage } from "@/components/account-page";
import { JoinCrewForm } from "@/components/crew-forms";

export const metadata: Metadata = { title: "Join a crew" };

export default async function JoinCrewPage({ searchParams }: { searchParams: Promise<{ code?: string }> }) {
  const user = await requireUser();
  const crews = await listMyCrews(user.id);
  const { code } = await searchParams;
  return (
    <AccountPage
      user={user}
      back={crews.length > 0}
      title="Join a crew"
      description="Enter the code a crew owner shared with you."
    >
      <JoinCrewForm defaultCode={typeof code === "string" ? code.slice(0, 12) : ""} />
    </AccountPage>
  );
}

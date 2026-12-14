import type { Metadata } from "next";
import { requireUser } from "@/lib/session";
import { listMyCrews } from "@/server/queries";
import { AccountPage } from "@/components/account-page";
import { CreateCrewForm } from "@/components/crew-forms";

export const metadata: Metadata = { title: "Create a crew" };

export default async function NewCrewPage() {
  const user = await requireUser();
  const crews = await listMyCrews(user.id);
  return (
    <AccountPage
      user={user}
      back={crews.length > 0}
      title="Create a crew"
      description="You'll be the owner. Next you'll get a join code and an invite link to share."
    >
      <CreateCrewForm />
    </AccountPage>
  );
}

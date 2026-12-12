import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "@/lib/session";
import { formatDateTime, formatDay, istToday } from "@/lib/dates";
import { getStandupWithBlocker } from "@/server/queries";
import { StandupForm } from "./standup-form";

export const metadata: Metadata = { title: "Today" };

export default async function TodayPage() {
  const user = await requireUser();
  const date = istToday();
  const { standup, blocker } = await getStandupWithBlocker(user.id, date);
  // Only an unresolved linked blocker is editable from here.
  const editableBlocker = blocker && blocker.status !== "resolved" ? blocker : null;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Today&apos;s standup</h1>
        <p className="text-muted-foreground text-sm">
          {formatDay(date)} (IST)
          {standup && <> · last updated {formatDateTime(standup.updatedAt)}</>}
        </p>
      </div>

      <StandupForm
        initial={{
          yesterday: standup?.yesterday ?? "",
          today: standup?.today ?? "",
          blocked: Boolean(editableBlocker),
          blockerTitle: editableBlocker?.title ?? "",
          blockerDescription: editableBlocker?.description ?? "",
          blockerTags: editableBlocker?.tags.join(", ") ?? "",
        }}
        isUpdate={Boolean(standup)}
        linkedBlocker={blocker ? { id: blocker.id, status: blocker.status } : null}
      />

      <p className="text-muted-foreground text-sm">
        See what everyone else is up to in the <Link href="/feed" className="underline underline-offset-4">feed</Link>.
      </p>
    </div>
  );
}

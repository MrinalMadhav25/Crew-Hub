import type { Metadata } from "next";
import Link from "next/link";
import { requireMembership } from "@/lib/session";
import { formatDay, timeZoneLabel, todayIn } from "@/lib/dates";
import { crewPath } from "@/lib/utils";
import { getStandupWithBlocker } from "@/server/queries";
import { PageHeader } from "@/components/page-header";
import { RelativeTime } from "@/components/relative-time";
import { StandupForm } from "./standup-form";

export const metadata: Metadata = { title: "Today" };

export default async function TodayPage({ params }: { params: Promise<{ crewId: string }> }) {
  const { crewId } = await params;
  const { user, crew } = await requireMembership(crewId);
  const date = todayIn(crew.timezone);
  const { standup, blocker } = await getStandupWithBlocker(crew.id, user.id, date);
  // Only an unresolved linked blocker is editable from here.
  const editableBlocker = blocker && blocker.status !== "resolved" ? blocker : null;

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <PageHeader
        title="Today's standup"
        description={
          <>
            {formatDay(date)} <span className="type-meta">· {timeZoneLabel(crew.timezone)}</span>
          </>
        }
        actions={
          standup ? (
            <span className="type-meta">
              Last updated <RelativeTime date={standup.updatedAt} />
            </span>
          ) : null
        }
      />

      <StandupForm
        crewId={crew.id}
        initial={{
          yesterday: standup?.yesterday ?? "",
          today: standup?.today ?? "",
          blocked: Boolean(editableBlocker),
          blockerTitle: editableBlocker?.title ?? "",
          blockerDescription: editableBlocker?.description ?? "",
          blockerTags: editableBlocker?.tags.join(", ") ?? "",
        }}
        isUpdate={Boolean(standup)}
        linkedBlocker={blocker ? { id: blocker.id, title: blocker.title, status: blocker.status } : null}
      />

      <p className="type-meta">
        Want to see what everyone else is up to?{" "}
        <Link href={crewPath(crew.id, "feed")} className="text-foreground font-medium underline-offset-4 hover:underline">
          Open the feed
        </Link>
      </p>
    </div>
  );
}

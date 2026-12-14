import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, CircleCheckBig, Clock, MessageSquare } from "lucide-react";
import { requireMembership } from "@/lib/session";
import { crewPath } from "@/lib/utils";
import { formatAge, formatDay } from "@/lib/dates";
import { canClaim, canResolve, canUnclaim } from "@/lib/permissions";
import { uuidSchema } from "@/lib/validation";
import { getBlocker, listComments } from "@/server/queries";
import { Badge } from "@/components/ui/badge";
import { RelativeTime } from "@/components/relative-time";
import { StatusBadge } from "@/components/status-badge";
import { UserAvatar } from "@/components/user-avatar";
import { BlockerActions } from "./blocker-actions";
import { CommentForm } from "./comment-form";

export const metadata: Metadata = { title: "Blocker" };

const STALE_MS = 24 * 60 * 60 * 1000;
function requestTime() {
  return Date.now();
}

export default async function BlockerPage({ params }: { params: Promise<{ crewId: string; id: string }> }) {
  const { crewId, id } = await params;
  const { user, crew, role } = await requireMembership(crewId);
  if (!uuidSchema.safeParse(id).success) notFound();

  const [row, thread] = await Promise.all([getBlocker(crew.id, id), listComments(crew.id, id)]);
  if (!row) notFound();
  const { blocker, author, claimer, standupDate } = row;

  const now = requestTime();
  const stale = blocker.status === "open" && now - blocker.createdAt.getTime() > STALE_MS;
  const claimerName = claimer?.id ? (claimer.id === user.id ? "you" : (claimer.name ?? claimer.email)) : null;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Link
        href={crewPath(crew.id, "blockers")}
        className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1 text-sm transition-colors"
      >
        <ArrowLeft className="size-4" aria-hidden /> All blockers
      </Link>

      {/* Header: status, title, meta and the primary action */}
      <header className="space-y-4">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status={blocker.status} />
              {stale && (
                <Badge variant="outline" className="text-status-open-foreground border-status-open/40">
                  <Clock aria-hidden /> Waiting {formatAge(blocker.createdAt, now)}
                </Badge>
              )}
            </div>
            <h1 className="type-page-title break-words">{blocker.title}</h1>
          </div>
          <BlockerActions
            blockerId={blocker.id}
            canClaim={canClaim(blocker)}
            canUnclaim={canUnclaim(user.id, blocker)}
            canResolve={canResolve(user.id, role, blocker)}
          />
        </div>

        <div className="type-meta flex flex-wrap items-center gap-x-3 gap-y-2">
          <span className="text-foreground flex items-center gap-2 text-sm">
            <UserAvatar user={author} className="size-6" />
            {author.name ?? author.email}
          </span>
          {author.team && <Badge variant="outline" className="font-normal">{author.team}</Badge>}
          <span>
            Opened <RelativeTime date={blocker.createdAt} />
          </span>
          {standupDate && (
            <Link href={`${crewPath(crew.id, "feed")}?date=${standupDate}`} className="underline-offset-4 hover:underline">
              From standup on {formatDay(standupDate)}
            </Link>
          )}
        </div>

        {claimerName && blocker.status !== "open" && (
          <p className="text-muted-foreground flex items-center gap-2 text-sm">
            <UserAvatar
              user={{ name: claimer!.name, email: claimer!.email ?? "", image: claimer!.image ?? null }}
              className="size-5"
            />
            {blocker.status === "claimed" ? "Claimed by" : "Was claimed by"}{" "}
            <span className="text-foreground font-medium">{claimerName}</span>
          </p>
        )}
      </header>

      {blocker.status === "resolved" && (
        <section
          aria-labelledby="resolution-title"
          className="border-status-resolved/35 bg-status-resolved-subtle rounded-xl border p-4 sm:p-5"
        >
          <h2
            id="resolution-title"
            className="text-status-resolved-foreground flex flex-wrap items-center gap-2 text-sm font-semibold"
          >
            <CircleCheckBig className="size-4" aria-hidden /> Resolution
            {blocker.resolvedAt && (
              <span className="type-meta font-normal">
                · <RelativeTime date={blocker.resolvedAt} />
              </span>
            )}
          </h2>
          <p className="mt-2 text-sm leading-relaxed break-words whitespace-pre-wrap">{blocker.resolution}</p>
        </section>
      )}

      <section aria-labelledby="details-title" className="bg-card rounded-xl border p-4 shadow-xs sm:p-5">
        <h2 id="details-title" className="type-label">
          Details
        </h2>
        <p className="mt-2 text-sm leading-relaxed break-words whitespace-pre-wrap">{blocker.description}</p>
        {blocker.tags.length > 0 && (
          <div className="mt-4 flex flex-wrap gap-1.5">
            {blocker.tags.map((t) => (
              <Badge key={t} variant="secondary" asChild>
                <Link href={`${crewPath(crew.id, "blockers")}?tag=${encodeURIComponent(t)}`}>#{t}</Link>
              </Badge>
            ))}
          </div>
        )}
      </section>

      <section aria-labelledby="comments-title" className="space-y-4">
        <h2 id="comments-title" className="type-section-title flex items-center gap-2">
          Comments <span className="type-meta font-normal tabular-nums">{thread.length}</span>
        </h2>
        {thread.length === 0 ? (
          <p className="text-muted-foreground flex items-center gap-2 text-sm">
            <MessageSquare className="size-4" aria-hidden /> No comments yet. Got an idea? Share it below.
          </p>
        ) : (
          <ol className="space-y-5">
            {thread.map((c) => (
              <li key={c.id} className="flex gap-3">
                <UserAvatar user={c.author} className="size-8" />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-baseline gap-x-2">
                    <span className="text-sm font-medium">{c.author.name ?? c.author.email}</span>
                    <RelativeTime date={c.createdAt} className="type-meta" />
                  </div>
                  <p className="mt-1 text-sm leading-relaxed break-words whitespace-pre-wrap">{c.body}</p>
                </div>
              </li>
            ))}
          </ol>
        )}
        <CommentForm blockerId={blocker.id} />
      </section>
    </div>
  );
}

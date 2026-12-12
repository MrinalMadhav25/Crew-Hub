import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { requireUser } from "@/lib/session";
import { formatDateTime, formatDay } from "@/lib/dates";
import { canClaim, canResolve, canUnclaim } from "@/lib/permissions";
import { uuidSchema } from "@/lib/validation";
import { getBlocker, listComments } from "@/server/queries";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { StatusBadge } from "@/components/status-badge";
import { UserAvatar } from "@/components/user-avatar";
import { BlockerActions } from "./blocker-actions";
import { CommentForm } from "./comment-form";

export const metadata: Metadata = { title: "Blocker" };

export default async function BlockerPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  if (!uuidSchema.safeParse(id).success) notFound();

  const [row, thread] = await Promise.all([getBlocker(id), listComments(id)]);
  if (!row) notFound();
  const { blocker, author, claimer, standupDate } = row;

  return (
    <div className="space-y-6">
      <Link href="/blockers" className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1 text-sm">
        <ArrowLeft className="size-4" /> All blockers
      </Link>

      <div className="space-y-3">
        <div className="flex items-start justify-between gap-3">
          <h1 className="min-w-0 text-2xl font-semibold tracking-tight break-words">{blocker.title}</h1>
          <StatusBadge status={blocker.status} className="mt-1.5 shrink-0" />
        </div>
        <div className="text-muted-foreground flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
          <span className="flex items-center gap-2">
            <UserAvatar user={author} className="size-6" />
            {author.name ?? author.email}
            {author.team && <> · {author.team}</>}
          </span>
          <span>{formatDateTime(blocker.createdAt)}</span>
          {standupDate && (
            <Link href={`/feed?date=${standupDate}`} className="underline underline-offset-4">
              from standup on {formatDay(standupDate)}
            </Link>
          )}
        </div>
        {blocker.tags.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {blocker.tags.map((t) => (
              <Badge key={t} variant="secondary" asChild>
                <Link href={`/blockers?tag=${encodeURIComponent(t)}`}>#{t}</Link>
              </Badge>
            ))}
          </div>
        )}
      </div>

      <p className="text-sm leading-relaxed whitespace-pre-wrap break-words">{blocker.description}</p>

      {claimer?.id && blocker.status !== "open" && (
        <p className="text-muted-foreground flex items-center gap-2 text-sm">
          <UserAvatar user={claimer} className="size-5" />
          {blocker.status === "claimed" ? "Claimed by" : "Was claimed by"} {claimer.id === user.id ? "you" : (claimer.name ?? claimer.email)}
        </p>
      )}

      {blocker.status === "resolved" && (
        <Card className="gap-2 border-emerald-200 bg-emerald-50/50 dark:border-emerald-900 dark:bg-emerald-950/30">
          <CardContent className="space-y-1">
            <h2 className="text-sm font-medium">
              Resolution{blocker.resolvedAt && <span className="text-muted-foreground font-normal"> · {formatDateTime(blocker.resolvedAt)}</span>}
            </h2>
            <p className="text-sm whitespace-pre-wrap break-words">{blocker.resolution}</p>
          </CardContent>
        </Card>
      )}

      <BlockerActions
        blockerId={blocker.id}
        canClaim={canClaim(user, blocker)}
        canUnclaim={canUnclaim(user, blocker)}
        canResolve={canResolve(user, blocker)}
      />

      <section className="space-y-4 border-t pt-6">
        <h2 className="font-semibold">
          Comments <span className="text-muted-foreground text-sm font-normal">({thread.length})</span>
        </h2>
        {thread.length === 0 ? (
          <p className="text-muted-foreground text-sm">No comments yet. Got an idea? Share it below.</p>
        ) : (
          <ul className="space-y-4">
            {thread.map((c) => (
              <li key={c.id} className="flex gap-3">
                <UserAvatar user={c.author} className="size-8" />
                <div className="min-w-0 flex-1">
                  <div className="text-sm">
                    <span className="font-medium">{c.author.name ?? c.author.email}</span>
                    <span className="text-muted-foreground text-xs"> · {formatDateTime(c.createdAt)}</span>
                  </div>
                  <p className="mt-0.5 text-sm whitespace-pre-wrap break-words">{c.body}</p>
                </div>
              </li>
            ))}
          </ul>
        )}
        <CommentForm blockerId={blocker.id} />
      </section>
    </div>
  );
}

"use client";

import { useActionState, useState } from "react";
import { SendHorizontal } from "lucide-react";
import { toast } from "sonner";
import { addComment } from "@/server/actions";
import type { ActionResult } from "@/lib/validation";
import { Textarea } from "@/components/ui/textarea";
import { SubmitButton } from "@/components/form-bits";
import { useCrew } from "@/components/crew-context";

/** Sticky above the mobile tab bar; inline on larger screens. */
export function CommentForm({ blockerId }: { blockerId: string }) {
  const [body, setBody] = useState("");
  const crewId = useCrew()?.crewId ?? "";
  const [, formAction] = useActionState(async (prev: ActionResult, fd: FormData) => {
    const r = await addComment(prev, fd);
    if (r?.ok) {
      setBody("");
      toast.success("Comment posted");
    } else if (r) {
      toast.error("Couldn't post your comment", { description: r.error });
    }
    return r;
  }, null);

  return (
    <form
      action={formAction}
      onKeyDown={(e) => {
        if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
          e.preventDefault();
          e.currentTarget.requestSubmit();
        }
      }}
      className="bg-background/95 supports-[backdrop-filter]:bg-background/80 sticky bottom-[calc(4rem+env(safe-area-inset-bottom))] -mx-4 border-t px-4 py-3 backdrop-blur sm:static sm:mx-0 sm:border-t-0 sm:bg-transparent sm:p-0 sm:backdrop-blur-none"
    >
      <input type="hidden" name="crewId" value={crewId} />
      <input type="hidden" name="blockerId" value={blockerId} />
      <div className="flex items-end gap-2">
        <Textarea
          name="body"
          required
          maxLength={2000}
          rows={1}
          placeholder="Add a comment…"
          aria-label="Add a comment"
          className="max-h-40 min-h-9 resize-none sm:min-h-20"
          value={body}
          onChange={(e) => setBody(e.target.value)}
        />
        <SubmitButton size="icon" pendingText="" aria-label="Post comment" disabled={!body.trim()} className="sm:hidden">
          <SendHorizontal aria-hidden />
        </SubmitButton>
      </div>
      <div className="mt-2 hidden items-center justify-between sm:flex">
        <span className="type-meta">
          <kbd className="bg-muted rounded border px-1 font-mono text-[0.625rem]">Ctrl</kbd> +{" "}
          <kbd className="bg-muted rounded border px-1 font-mono text-[0.625rem]">Enter</kbd> to post
        </span>
        <SubmitButton size="sm" pendingText="Posting…" disabled={!body.trim()}>
          Comment
        </SubmitButton>
      </div>
    </form>
  );
}

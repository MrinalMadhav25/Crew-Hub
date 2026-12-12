"use client";

import { useActionState, useEffect, useState } from "react";
import { addComment } from "@/server/actions";
import { Textarea } from "@/components/ui/textarea";
import { FormMessage, SubmitButton } from "@/components/form-bits";

export function CommentForm({ blockerId }: { blockerId: string }) {
  const [state, formAction] = useActionState(addComment, null);
  const [body, setBody] = useState("");

  useEffect(() => {
    if (state?.ok) setBody("");
  }, [state]);

  return (
    <form action={formAction} className="space-y-2">
      <input type="hidden" name="blockerId" value={blockerId} />
      <Textarea
        name="body"
        required
        maxLength={2000}
        rows={3}
        placeholder="Add a comment…"
        aria-label="Comment"
        value={body}
        onChange={(e) => setBody(e.target.value)}
      />
      <div className="flex items-center gap-3">
        <SubmitButton size="sm" pendingText="Posting…">
          Comment
        </SubmitButton>
        <FormMessage state={state} />
      </div>
    </form>
  );
}

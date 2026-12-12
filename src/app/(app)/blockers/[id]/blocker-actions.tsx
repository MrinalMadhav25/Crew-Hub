"use client";

import { useActionState, useState } from "react";
import { claimBlocker, resolveBlocker, unclaimBlocker } from "@/server/actions";
import type { ActionResult } from "@/lib/validation";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { FormMessage, SubmitButton } from "@/components/form-bits";

/** One state for all three actions so the message shown is always from the latest one. */
async function dispatch(prev: ActionResult, formData: FormData): Promise<ActionResult> {
  switch (formData.get("intent")) {
    case "claim":
      return claimBlocker(prev, formData);
    case "unclaim":
      return unclaimBlocker(prev, formData);
    case "resolve":
      return resolveBlocker(prev, formData);
    default:
      return { ok: false, error: "Unknown action." };
  }
}

export function BlockerActions({
  blockerId,
  canClaim,
  canUnclaim,
  canResolve,
}: {
  blockerId: string;
  canClaim: boolean;
  canUnclaim: boolean;
  canResolve: boolean;
}) {
  const [state, action] = useActionState(dispatch, null);
  const [resolving, setResolving] = useState(false);
  const [resolution, setResolution] = useState("");

  return (
    <div className="space-y-3">
      {(canClaim || canUnclaim || (canResolve && !resolving)) && (
        <div className="flex flex-wrap items-center gap-2">
          {canClaim && (
            <form action={action}>
              <input type="hidden" name="blockerId" value={blockerId} />
              <input type="hidden" name="intent" value="claim" />
              <SubmitButton pendingText="Claiming…">Claim</SubmitButton>
            </form>
          )}
          {canUnclaim && (
            <form action={action}>
              <input type="hidden" name="blockerId" value={blockerId} />
              <input type="hidden" name="intent" value="unclaim" />
              <SubmitButton variant="outline" pendingText="Unclaiming…">
                Unclaim
              </SubmitButton>
            </form>
          )}
          {canResolve && !resolving && (
            <Button variant="outline" onClick={() => setResolving(true)}>
              Resolve…
            </Button>
          )}
        </div>
      )}

      {canResolve && resolving && (
        <Card className="py-4">
          <CardContent className="px-4">
            <form action={action} className="space-y-3">
              <input type="hidden" name="blockerId" value={blockerId} />
              <input type="hidden" name="intent" value="resolve" />
              <div className="space-y-2">
                <Label htmlFor="resolution">How was it resolved?</Label>
                <Textarea
                  id="resolution"
                  name="resolution"
                  required
                  maxLength={4000}
                  rows={3}
                  autoFocus
                  placeholder="Write down the fix so the next person can find it."
                  value={resolution}
                  onChange={(e) => setResolution(e.target.value)}
                />
              </div>
              <div className="flex gap-2">
                <SubmitButton pendingText="Resolving…">Mark resolved</SubmitButton>
                <Button type="button" variant="ghost" onClick={() => setResolving(false)}>
                  Cancel
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      <FormMessage state={state} />
    </div>
  );
}

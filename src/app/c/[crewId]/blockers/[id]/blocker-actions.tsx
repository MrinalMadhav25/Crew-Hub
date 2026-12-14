"use client";

import { useRouter } from "next/navigation";
import { useActionState, useState } from "react";
import { CircleCheckBig, Hand, Undo2 } from "lucide-react";
import { toast } from "sonner";
import { claimBlocker, resolveBlocker, unclaimBlocker } from "@/server/actions";
import type { ActionResult } from "@/lib/validation";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { SubmitButton } from "@/components/form-bits";
import { useCrew } from "@/components/crew-context";

function notify(result: ActionResult, failTitle: string) {
  if (!result) return;
  if (result.ok) {
    if (result.message) toast.success(result.message);
  } else {
    toast.error(failTitle, { description: result.error });
  }
}

/**
 * Only the actions the server says this user may take are rendered.
 * The server actions enforce the same rules again.
 */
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
  const router = useRouter();
  const crewId = useCrew()?.crewId ?? "";
  // After any claim/unclaim result, success or failure, re-fetch the route so the
  // status, claimer and buttons match the database. This covers pages that were out
  // of date when clicked: someone else claimed first, another tab changed it, or
  // "You already claimed this." (a success the server doesn't revalidate for).
  const [, claimAction] = useActionState(async (prev: ActionResult, fd: FormData) => {
    const r = await claimBlocker(prev, fd);
    notify(r, "Couldn't claim this blocker");
    router.refresh();
    return r;
  }, null);
  const [, unclaimAction] = useActionState(async (prev: ActionResult, fd: FormData) => {
    const r = await unclaimBlocker(prev, fd);
    notify(r, "Couldn't unclaim this blocker");
    router.refresh();
    return r;
  }, null);

  const [open, setOpen] = useState(false);
  const [resolution, setResolution] = useState("");
  const [resolveError, setResolveError] = useState<string | null>(null);
  const [, resolveAction] = useActionState(async (prev: ActionResult, fd: FormData) => {
    const r = await resolveBlocker(prev, fd);
    if (r?.ok) {
      setOpen(false);
      setResolution("");
      setResolveError(null);
    } else if (r) {
      setResolveError(r.error);
    }
    notify(r, "Couldn't resolve this blocker");
    return r;
  }, null);

  if (!canClaim && !canUnclaim && !canResolve) return null;

  // Claim is the primary action when available; otherwise Resolve is.
  const resolvePrimary = !canClaim;

  return (
    <div className="flex shrink-0 flex-col gap-2 sm:flex-row sm:items-center">
      {canUnclaim && (
        <form action={unclaimAction}>
          <input type="hidden" name="crewId" value={crewId} />
          <input type="hidden" name="blockerId" value={blockerId} />
          <SubmitButton variant="outline" pendingText="Unclaiming…" className="w-full sm:w-auto">
            <Undo2 aria-hidden /> Unclaim
          </SubmitButton>
        </form>
      )}

      {canResolve && (
        <Dialog
          open={open}
          onOpenChange={(next) => {
            setOpen(next);
            if (!next) setResolveError(null);
          }}
        >
          <DialogTrigger asChild>
            <Button variant={resolvePrimary ? "default" : "outline"} className="w-full sm:w-auto">
              <CircleCheckBig aria-hidden /> Resolve
            </Button>
          </DialogTrigger>
          <DialogContent>
            <form action={resolveAction} className="grid gap-4">
              <DialogHeader>
                <DialogTitle>Resolve blocker</DialogTitle>
                <DialogDescription>Write down the fix so the next person who hits this can find it.</DialogDescription>
              </DialogHeader>
              <input type="hidden" name="crewId" value={crewId} />
          <input type="hidden" name="blockerId" value={blockerId} />
              <div className="space-y-2">
                <Label htmlFor="resolution">Resolution note</Label>
                <Textarea
                  id="resolution"
                  name="resolution"
                  required
                  maxLength={4000}
                  rows={4}
                  placeholder="e.g. Added platform: linux/amd64 to the postgres service in docker-compose."
                  aria-invalid={resolveError ? true : undefined}
                  aria-describedby={resolveError ? "resolution-error" : undefined}
                  value={resolution}
                  onChange={(e) => setResolution(e.target.value)}
                />
                {resolveError && (
                  <p id="resolution-error" className="text-destructive text-sm">
                    {resolveError}
                  </p>
                )}
              </div>
              <DialogFooter>
                <DialogClose asChild>
                  <Button type="button" variant="ghost">
                    Cancel
                  </Button>
                </DialogClose>
                <SubmitButton pendingText="Resolving…" disabled={!resolution.trim()}>
                  Mark resolved
                </SubmitButton>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      )}

      {canClaim && (
        <form action={claimAction} className="sm:order-last">
          <input type="hidden" name="crewId" value={crewId} />
          <input type="hidden" name="blockerId" value={blockerId} />
          <SubmitButton pendingText="Claiming…" className="w-full sm:w-auto">
            <Hand aria-hidden /> Claim
          </SubmitButton>
        </form>
      )}
    </div>
  );
}

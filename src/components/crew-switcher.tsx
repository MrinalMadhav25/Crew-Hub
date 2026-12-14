"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { Check, ChevronsUpDown, LogOut, Plus, Settings, Ticket } from "lucide-react";
import { toast } from "sonner";
import type { CrewRole } from "@/db/schema";
import { leaveCrew } from "@/server/crew-actions";
import type { ActionResult } from "@/lib/validation";
import { crewPath } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { SubmitButton } from "@/components/form-bits";

type CrewItem = { id: string; name: string; role: CrewRole };

/** Current crew name in the header; lists my crews plus create / join / settings / leave. */
export function CrewSwitcher({ current, crews }: { current: CrewItem; crews: CrewItem[] }) {
  const [leaveOpen, setLeaveOpen] = useState(false);
  const [, leaveAction] = useActionState(async (prev: ActionResult, fd: FormData) => {
    const r = await leaveCrew(prev, fd); // redirects to "/" on success
    if (r && !r.ok) toast.error("Couldn't leave this crew", { description: r.error });
    return r;
  }, null);

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" className="max-w-44 gap-1.5 px-2 sm:max-w-60" aria-label={`Current crew: ${current.name}. Switch crew`}>
            <span className="truncate font-semibold">{current.name}</span>
            <ChevronsUpDown className="text-muted-foreground size-4 shrink-0" aria-hidden />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-64">
          <DropdownMenuLabel className="type-label py-1">Your crews</DropdownMenuLabel>
          {crews.map((c) => (
            <DropdownMenuItem key={c.id} asChild>
              <Link href={crewPath(c.id, "today")} aria-current={c.id === current.id ? "page" : undefined}>
                <span className="min-w-0 flex-1 truncate">{c.name}</span>
                {c.id === current.id ? <Check className="text-primary" aria-label="Current crew" /> : null}
              </Link>
            </DropdownMenuItem>
          ))}
          <DropdownMenuSeparator />
          <DropdownMenuItem asChild>
            <Link href="/crews/new">
              <Plus aria-hidden /> Create crew
            </Link>
          </DropdownMenuItem>
          <DropdownMenuItem asChild>
            <Link href="/crews/join">
              <Ticket aria-hidden /> Join crew
            </Link>
          </DropdownMenuItem>
          {current.role !== "member" && (
            <DropdownMenuItem asChild>
              <Link href={crewPath(current.id, "settings")}>
                <Settings aria-hidden /> Crew settings
              </Link>
            </DropdownMenuItem>
          )}
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={() => setLeaveOpen(true)} className="text-destructive focus:text-destructive">
            <LogOut aria-hidden /> Leave crew…
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <Dialog open={leaveOpen} onOpenChange={setLeaveOpen}>
        <DialogContent>
          <form action={leaveAction} className="grid gap-4">
            <input type="hidden" name="crewId" value={current.id} />
            <DialogHeader>
              <DialogTitle>Leave {current.name}?</DialogTitle>
              <DialogDescription>
                You&apos;ll lose access to its feed and blockers. Your posts stay, and blockers you claimed go back to open.
                You can rejoin later with a code if joining is on.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <DialogClose asChild>
                <Button type="button" variant="ghost">
                  Cancel
                </Button>
              </DialogClose>
              <SubmitButton variant="destructive" pendingText="Leaving…">
                Leave crew
              </SubmitButton>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}

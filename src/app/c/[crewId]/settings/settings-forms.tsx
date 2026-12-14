"use client";

import { useActionState, useRef, useState } from "react";
import { Check, RefreshCw, Save, UserMinus } from "lucide-react";
import { toast } from "sonner";
import type { CrewRole } from "@/db/schema";
import {
  regenerateJoinCode,
  removeMember,
  setJoinEnabled,
  updateCrew,
  updateMember,
} from "@/server/crew-actions";
import type { ActionResult } from "@/lib/validation";
import { Button } from "@/components/ui/button";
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { Switch } from "@/components/ui/switch";
import { SubmitButton } from "@/components/form-bits";
import { TimeZoneSelect } from "@/components/crew-forms";

type Action = (prev: ActionResult, fd: FormData) => Promise<ActionResult>;

/** Toast on every result (success and failure); returns the action for a <form>. */
function useToastAction(action: Action, failTitle: string, onOk?: () => void) {
  return useActionState(async (prev: ActionResult, fd: FormData) => {
    const r = await action(prev, fd);
    if (r?.ok) {
      if (r.message) toast.success(r.message);
      onOk?.();
    } else if (r) {
      toast.error(failTitle, { description: r.error });
    }
    return r;
  }, null);
}

export function CrewDetailsForm({ crewId, name, timezone }: { crewId: string; name: string; timezone: string }) {
  const [value, setValue] = useState(name);
  const [, action] = useToastAction(updateCrew, "Couldn't update the crew");
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="crewId" value={crewId} />
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="settings-name">Crew name</Label>
          <Input id="settings-name" name="name" required maxLength={60} value={value} onChange={(e) => setValue(e.target.value)} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="settings-timezone">Timezone</Label>
          {/* key: re-mount with the saved value after a change elsewhere */}
          <TimeZoneSelect key={timezone} id="settings-timezone" defaultValue={timezone} />
        </div>
      </div>
      <SubmitButton size="sm" pendingText="Saving…">
        <Save aria-hidden /> Save changes
      </SubmitButton>
    </form>
  );
}

export function JoinToggle({ crewId, enabled }: { crewId: string; enabled: boolean }) {
  const [checked, setChecked] = useState(enabled);
  const formRef = useRef<HTMLFormElement>(null);
  const [, action, pending] = useToastAction(setJoinEnabled, "Couldn't change joining");
  return (
    <form ref={formRef} action={action} className="flex items-start justify-between gap-4">
      <input type="hidden" name="crewId" value={crewId} />
      <input type="hidden" name="enabled" value={checked ? "on" : ""} />
      <div className="space-y-0.5">
        <Label htmlFor="join-enabled" className="cursor-pointer">
          Allow new members to join
        </Label>
        <p id="join-enabled-help" className="type-meta">
          When off, the code and invite link stop working. Existing members aren&apos;t affected.
        </p>
      </div>
      <Switch
        id="join-enabled"
        // Detached from the form on purpose (see standup-form): Radix would reset it on form reset.
        form="join-enabled-switch-detached"
        checked={checked}
        disabled={pending}
        aria-describedby="join-enabled-help"
        onCheckedChange={(next) => {
          setChecked(next);
          // Submit right away with the new value (set on the DOM input before React re-renders).
          const form = formRef.current;
          if (!form) return;
          (form.elements.namedItem("enabled") as HTMLInputElement).value = next ? "on" : "";
          form.requestSubmit();
        }}
        className="mt-0.5"
      />
    </form>
  );
}

export function RegenerateCodeButton({ crewId }: { crewId: string }) {
  const [open, setOpen] = useState(false);
  const [, action] = useToastAction(regenerateJoinCode, "Couldn't change the code", () => setOpen(false));
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          <RefreshCw aria-hidden /> New code
        </Button>
      </DialogTrigger>
      <DialogContent>
        <form action={action} className="grid gap-4">
          <input type="hidden" name="crewId" value={crewId} />
          <DialogHeader>
            <DialogTitle>Generate a new join code?</DialogTitle>
            <DialogDescription>
              The current code and invite link stop working immediately. People already in the crew stay in.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="ghost">
                Cancel
              </Button>
            </DialogClose>
            <SubmitButton pendingText="Generating…">Generate new code</SubmitButton>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Role/team/remove cells for one member. Inputs live in table cells and point at a
 * per-row <form> via the `form` attribute (a <form> can't wrap a <tr>).
 */
export function MemberFields({
  crewId,
  member,
  label,
  isSelf,
}: {
  crewId: string;
  member: { id: string; role: CrewRole; team: string | null };
  label: string;
  isSelf: boolean;
}) {
  const formId = `member-${member.id}`;
  const [role, setRole] = useState<CrewRole>(member.role);
  const [team, setTeam] = useState(member.team ?? "");
  const [saved, setSaved] = useState(false);
  const [removeOpen, setRemoveOpen] = useState(false);

  // When the stored values change (after a save, or another owner's edit), show them.
  // Adjusting state during render keeps the "Saved" flag, unlike re-mounting the row.
  const [stored, setStored] = useState(member);
  if (stored.role !== member.role || stored.team !== member.team) {
    setStored(member);
    setRole(member.role);
    setTeam(member.team ?? "");
  }

  const [, saveAction] = useActionState(async (prev: ActionResult, fd: FormData) => {
    const r = await updateMember(prev, fd);
    if (r?.ok) setSaved(true);
    else if (r) {
      // Put the select back to what's stored (e.g. the last owner can't be demoted).
      setRole(member.role);
      toast.error(`Couldn't update ${label}`, { description: r.error });
    }
    return r;
  }, null);
  const [, removeAction] = useToastAction(removeMember, `Couldn't remove ${label}`, () => setRemoveOpen(false));

  const dirty = role !== member.role || team.trim() !== (member.team ?? "");

  return (
    <>
      <td className="md:px-2 md:py-3">
        <NativeSelect
          form={formId}
          name="role"
          value={role}
          onChange={(e) => {
            setRole(e.target.value as CrewRole);
            setSaved(false);
          }}
          aria-label={`Role for ${label}`}
        >
          <option value="owner">Owner</option>
          <option value="mentor">Mentor</option>
          <option value="member">Member</option>
        </NativeSelect>
      </td>
      <td className="md:px-2 md:py-3">
        <Input
          form={formId}
          name="team"
          value={team}
          onChange={(e) => {
            setTeam(e.target.value);
            setSaved(false);
          }}
          placeholder="No team"
          aria-label={`Team for ${label}`}
          list="team-options"
          maxLength={40}
        />
      </td>
      <td className="col-span-2 md:px-4 md:py-3">
        <div className="flex items-center justify-end gap-2">
          <form id={formId} action={saveAction} className="flex items-center gap-3">
            <input type="hidden" name="crewId" value={crewId} />
            <input type="hidden" name="userId" value={member.id} />
            <span aria-live="polite" className="text-xs">
              {saved && !dirty ? (
                <span className="text-status-resolved-foreground inline-flex items-center gap-1 font-medium">
                  <Check className="size-3.5" aria-hidden /> Saved
                </span>
              ) : dirty ? (
                <span className="text-muted-foreground">Unsaved</span>
              ) : null}
            </span>
            <SubmitButton size="sm" variant={dirty ? "default" : "outline"} pendingText="Saving…" disabled={!dirty}>
              Save
            </SubmitButton>
          </form>
          <Dialog open={removeOpen} onOpenChange={setRemoveOpen}>
            <DialogTrigger asChild>
              <Button variant="ghost" size="icon" aria-label={isSelf ? "Leave the crew" : `Remove ${label}`}>
                <UserMinus aria-hidden />
              </Button>
            </DialogTrigger>
            <DialogContent>
              <form action={removeAction} className="grid gap-4">
                <input type="hidden" name="crewId" value={crewId} />
                <input type="hidden" name="userId" value={member.id} />
                <DialogHeader>
                  <DialogTitle>{isSelf ? "Remove yourself from this crew?" : `Remove ${label}?`}</DialogTitle>
                  <DialogDescription>
                    {isSelf ? "You'll" : "They'll"} lose access to the crew. Posts stay, and blockers{" "}
                    {isSelf ? "you" : "they"} claimed go back to open.
                  </DialogDescription>
                </DialogHeader>
                <DialogFooter>
                  <DialogClose asChild>
                    <Button type="button" variant="ghost">
                      Cancel
                    </Button>
                  </DialogClose>
                  <SubmitButton variant="destructive" pendingText="Removing…">
                    Remove
                  </SubmitButton>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        </div>
      </td>
    </>
  );
}

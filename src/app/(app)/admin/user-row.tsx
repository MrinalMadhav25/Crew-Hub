"use client";

import { useActionState, useState } from "react";
import { Check } from "lucide-react";
import { toast } from "sonner";
import type { UserRole } from "@/db/schema";
import { updateUser } from "@/server/actions";
import type { ActionResult } from "@/lib/validation";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { SubmitButton } from "@/components/form-bits";

/**
 * Role/team cells for one person. The inputs live in table cells and point at a
 * per-row <form> via the `form` attribute (a <form> can't wrap a <tr>).
 */
export function RoleTeamFields({
  user,
  personLabel,
  isSelf,
}: {
  user: { id: string; role: UserRole; team: string | null };
  personLabel: string;
  isSelf: boolean;
}) {
  const formId = `person-${user.id}`;
  const [role, setRole] = useState<UserRole>(user.role);
  const [team, setTeam] = useState(user.team ?? "");
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const [, action] = useActionState(async (prev: ActionResult, fd: FormData) => {
    const r = await updateUser(prev, fd);
    if (r?.ok) setFeedback({ ok: true, text: "Saved" });
    else if (r) {
      setFeedback({ ok: false, text: r.error });
      toast.error(`Couldn't update ${personLabel}`, { description: r.error });
    }
    return r;
  }, null);

  const dirty = role !== user.role || team.trim() !== (user.team ?? "");

  return (
    <>
      <td className="md:px-2 md:py-3">
        <NativeSelect
          form={formId}
          name="role"
          value={role}
          onChange={(e) => {
            setRole(e.target.value as UserRole);
            setFeedback(null);
          }}
          aria-label={`Role for ${personLabel}`}
          disabled={isSelf}
          title={isSelf ? "You can't change your own role" : undefined}
        >
          <option value="intern">Intern</option>
          <option value="mentor">Mentor</option>
          <option value="admin">Admin</option>
        </NativeSelect>
      </td>
      <td className="md:px-2 md:py-3">
        <Input
          form={formId}
          name="team"
          value={team}
          onChange={(e) => {
            setTeam(e.target.value);
            setFeedback(null);
          }}
          placeholder="No team"
          aria-label={`Team for ${personLabel}`}
          list="team-options"
          maxLength={40}
        />
      </td>
      <td className="col-span-2 md:px-4 md:py-3">
        <form id={formId} action={action} className="flex items-center justify-end gap-3">
          <input type="hidden" name="userId" value={user.id} />
          {/* Disabled selects aren't submitted; keep own role as-is. */}
          {isSelf && <input type="hidden" name="role" value={user.role} />}
          <span aria-live="polite" className="text-xs">
            {feedback?.ok && !dirty ? (
              <span className="text-status-resolved-foreground inline-flex items-center gap-1 font-medium">
                <Check className="size-3.5" aria-hidden /> Saved
              </span>
            ) : feedback && !feedback.ok ? (
              <span className="text-destructive">{feedback.text}</span>
            ) : dirty ? (
              <span className="text-muted-foreground">Unsaved</span>
            ) : null}
          </span>
          <SubmitButton size="sm" variant={dirty ? "default" : "outline"} pendingText="Saving…" disabled={!dirty}>
            Save
          </SubmitButton>
        </form>
      </td>
    </>
  );
}

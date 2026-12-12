"use client";

import { useActionState } from "react";
import type { UserRole } from "@/db/schema";
import { updateUser } from "@/server/actions";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { FormMessage, SubmitButton } from "@/components/form-bits";

export function UserRow({ user, isSelf }: { user: { id: string; role: UserRole; team: string | null }; isSelf: boolean }) {
  const [state, action] = useActionState(updateUser, null);

  return (
    <form action={action} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="userId" value={user.id} />
      <div className="w-28">
        <NativeSelect name="role" defaultValue={user.role} aria-label="Role" disabled={isSelf}>
          <option value="intern">Intern</option>
          <option value="mentor">Mentor</option>
          <option value="admin">Admin</option>
        </NativeSelect>
        {/* Disabled selects aren't submitted; keep own role as-is. */}
        {isSelf && <input type="hidden" name="role" value={user.role} />}
      </div>
      <Input
        name="team"
        defaultValue={user.team ?? ""}
        placeholder="Team"
        aria-label="Team"
        list="team-options"
        maxLength={40}
        className="w-36"
      />
      <SubmitButton size="sm" variant="outline" pendingText="Saving…">
        Save
      </SubmitButton>
      <FormMessage state={state} className="w-full sm:w-auto" />
    </form>
  );
}

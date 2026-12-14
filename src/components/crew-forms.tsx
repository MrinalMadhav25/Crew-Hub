"use client";

import { useActionState, useState } from "react";
import { LogIn, Plus } from "lucide-react";
import { toast } from "sonner";
import { createCrew, joinCrew } from "@/server/crew-actions";
import { DEFAULT_TIME_ZONE } from "@/lib/dates";
import { TIME_ZONES } from "@/lib/timezones";
import type { ActionResult } from "@/lib/validation";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { SubmitButton } from "@/components/form-bits";
import { FormError } from "@/components/auth-frame";

/** Successful actions redirect; only failures come back here. */
function useFailureToast(action: (prev: ActionResult, fd: FormData) => Promise<ActionResult>, title: string) {
  return useActionState(async (prev: ActionResult, fd: FormData) => {
    const r = await action(prev, fd);
    if (r && !r.ok) toast.error(title, { description: r.error });
    return r;
  }, null);
}

export function TimeZoneSelect({ id, defaultValue }: { id: string; defaultValue?: string }) {
  return (
    <NativeSelect id={id} name="timezone" defaultValue={defaultValue ?? DEFAULT_TIME_ZONE} required>
      {TIME_ZONES.map((t) => (
        <option key={t.value} value={t.value}>
          {t.label}
        </option>
      ))}
    </NativeSelect>
  );
}

export function CreateCrewForm() {
  const [name, setName] = useState("");
  const [state, action] = useFailureToast(createCrew, "Couldn't create the crew");
  const error = state && !state.ok ? state.error : null;

  return (
    <form action={action} className="space-y-4">
      {error && <FormError>{error}</FormError>}
      <div className="space-y-2">
        <Label htmlFor="crew-name">Crew name</Label>
        <Input
          id="crew-name"
          name="name"
          required
          maxLength={60}
          placeholder="Summer Interns 2027"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor="crew-timezone">Timezone</Label>
        <TimeZoneSelect id="crew-timezone" />
        <p className="type-meta">&quot;Today&quot; and weekends follow this timezone for everyone in the crew.</p>
      </div>
      <SubmitButton className="w-full sm:w-auto" pendingText="Creating…">
        <Plus aria-hidden /> Create crew
      </SubmitButton>
    </form>
  );
}

export function JoinCrewForm({ defaultCode = "" }: { defaultCode?: string }) {
  const [code, setCode] = useState(defaultCode);
  const [state, action] = useFailureToast(joinCrew, "Couldn't join");
  const error = state && !state.ok ? state.error : null;

  return (
    <form action={action} className="space-y-4">
      {error && <FormError id="join-error">{error}</FormError>}
      <div className="space-y-2">
        <Label htmlFor="join-code">Join code</Label>
        <Input
          id="join-code"
          name="code"
          required
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          maxLength={12}
          placeholder="ABCD-EF23"
          className="font-mono tracking-wider uppercase"
          value={code}
          onChange={(e) => setCode(e.target.value)}
          aria-describedby={error ? "join-error" : "join-help"}
        />
        <p id="join-help" className="type-meta">
          8 letters and numbers. Ask a crew owner for it.
        </p>
      </div>
      <SubmitButton className="w-full sm:w-auto" pendingText="Joining…">
        <LogIn aria-hidden /> Join crew
      </SubmitButton>
    </form>
  );
}

/** The one-click button on /join/[code]: a POST, never a side effect of opening the link. */
export function JoinConfirmForm({ code, crewName }: { code: string; crewName: string }) {
  const [state, action] = useFailureToast(joinCrew, "Couldn't join");
  const error = state && !state.ok ? state.error : null;
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="code" value={code} />
      {error && <FormError>{error}</FormError>}
      <SubmitButton className="w-full" size="lg" pendingText="Joining…">
        <LogIn aria-hidden /> Join {crewName}
      </SubmitButton>
    </form>
  );
}

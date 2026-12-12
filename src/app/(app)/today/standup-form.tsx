"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import type { BlockerStatus } from "@/db/schema";
import { saveStandup } from "@/server/actions";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { FormMessage, SubmitButton } from "@/components/form-bits";
import { StatusBadge } from "@/components/status-badge";

type Values = {
  yesterday: string;
  today: string;
  blocked: boolean;
  blockerTitle: string;
  blockerDescription: string;
  blockerTags: string;
};

export function StandupForm({
  initial,
  isUpdate,
  linkedBlocker,
}: {
  initial: Values;
  isUpdate: boolean;
  linkedBlocker: { id: string; status: BlockerStatus } | null;
}) {
  // Controlled fields so values survive React's automatic form reset after an action.
  const [values, setValues] = useState(initial);
  const [state, formAction] = useActionState(saveStandup, null);
  const set = <K extends keyof Values>(key: K) => (value: Values[K]) => setValues((v) => ({ ...v, [key]: value }));

  const editingExisting = linkedBlocker && linkedBlocker.status !== "resolved";

  return (
    <form action={formAction} className="space-y-5">
      <div className="space-y-2">
        <Label htmlFor="yesterday">What did you do yesterday?</Label>
        <Textarea
          id="yesterday"
          name="yesterday"
          required
          maxLength={4000}
          rows={4}
          value={values.yesterday}
          onChange={(e) => set("yesterday")(e.target.value)}
        />
      </div>

      <div className="space-y-2">
        <Label htmlFor="today">What will you do today?</Label>
        <Textarea
          id="today"
          name="today"
          required
          maxLength={4000}
          rows={4}
          value={values.today}
          onChange={(e) => set("today")(e.target.value)}
        />
      </div>

      <Card className="gap-3 py-4">
        <CardContent className="space-y-4 px-4">
          <div className="flex items-center justify-between gap-4">
            <Label htmlFor="blocked" className="cursor-pointer">
              I&apos;m blocked
            </Label>
            <Switch id="blocked" checked={values.blocked} onCheckedChange={set("blocked")} />
            <input type="hidden" name="blocked" value={values.blocked ? "on" : ""} />
          </div>

          {linkedBlocker && (
            <p className="text-muted-foreground flex flex-wrap items-center gap-2 text-sm">
              Linked blocker: <StatusBadge status={linkedBlocker.status} />
              <Link href={`/blockers/${linkedBlocker.id}`} className="underline underline-offset-4">
                view
              </Link>
            </p>
          )}

          {values.blocked && (
            <div className="space-y-4">
              {editingExisting && (
                <p className="text-muted-foreground text-xs">Saving will update your linked blocker.</p>
              )}
              <div className="space-y-2">
                <Label htmlFor="blockerTitle">Blocker title</Label>
                <Input
                  id="blockerTitle"
                  name="blockerTitle"
                  required
                  maxLength={140}
                  placeholder="e.g. Can't get the staging DB to accept connections"
                  value={values.blockerTitle}
                  onChange={(e) => set("blockerTitle")(e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="blockerDescription">Description</Label>
                <Textarea
                  id="blockerDescription"
                  name="blockerDescription"
                  required
                  maxLength={4000}
                  rows={4}
                  placeholder="What have you tried? What error do you see?"
                  value={values.blockerDescription}
                  onChange={(e) => set("blockerDescription")(e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="blockerTags">Tags</Label>
                <Input
                  id="blockerTags"
                  name="blockerTags"
                  placeholder="comma separated, e.g. postgres, auth"
                  value={values.blockerTags}
                  onChange={(e) => set("blockerTags")(e.target.value)}
                />
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <div className="flex flex-wrap items-center gap-3">
        <SubmitButton pendingText="Saving…">{isUpdate ? "Update standup" : "Post standup"}</SubmitButton>
        <FormMessage state={state} />
      </div>
    </form>
  );
}

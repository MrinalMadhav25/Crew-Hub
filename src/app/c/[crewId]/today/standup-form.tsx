"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { ArrowUpRight, CheckCircle2, Info } from "lucide-react";
import { toast } from "sonner";
import type { BlockerStatus } from "@/db/schema";
import { saveStandup } from "@/server/actions";
import type { SaveStandupResult } from "@/lib/validation";
import { formatDayShort } from "@/lib/dates";
import { cn, crewPath } from "@/lib/utils";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { SubmitButton } from "@/components/form-bits";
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
  crewId,
  initial,
  isUpdate,
  linkedBlocker,
}: {
  crewId: string;
  initial: Values;
  isUpdate: boolean;
  linkedBlocker: { id: string; title: string; status: BlockerStatus } | null;
}) {
  // Controlled fields so values survive React's automatic form reset after an action.
  const [values, setValues] = useState(initial);
  // Label of the crew-timezone day the server actually saved under (not the day the page was rendered),
  // so a save that lands just after midnight there says the new day.
  const [savedFor, setSavedFor] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [, formAction] = useActionState(async (prev: SaveStandupResult, formData: FormData) => {
    const result = await saveStandup(prev, formData);
    if (result?.ok) {
      const label = formatDayShort(result.date);
      setSavedFor(label);
      setError(null);
      toast.success(`Saved for ${label}`, {
        description: result.message && result.message !== "Standup saved." ? result.message : undefined,
      });
    } else if (result) {
      setSavedFor(null);
      setError(result.error);
      toast.error("Couldn't save your standup", { description: result.error });
    }
    return result;
  }, null);

  const set =
    <K extends keyof Values>(key: K) =>
    (value: Values[K]) => {
      setValues((v) => ({ ...v, [key]: value }));
      setSavedFor(null);
    };

  const unresolvedLinked = linkedBlocker && linkedBlocker.status !== "resolved" ? linkedBlocker : null;

  return (
    <form
      action={formAction}
      onKeyDown={(e) => {
        if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
          e.preventDefault();
          e.currentTarget.requestSubmit();
        }
      }}
      className="bg-card space-y-6 rounded-xl border p-4 shadow-xs sm:p-6"
    >
      <input type="hidden" name="crewId" value={crewId} />
      <div className="space-y-2">
        <Label htmlFor="yesterday">What did you do yesterday?</Label>
        <Textarea
          id="yesterday"
          name="yesterday"
          required
          maxLength={4000}
          rows={3}
          placeholder="Finished the login form, reviewed Diya's PR, read the deploy docs…"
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
          rows={3}
          placeholder="Wire the form to the API, pair with my mentor at 3pm…"
          value={values.today}
          onChange={(e) => set("today")(e.target.value)}
        />
      </div>

      <div className={cn("rounded-lg border transition-colors", values.blocked && "border-status-open/40 bg-status-open-subtle/40")}>
        <div className="flex items-start justify-between gap-4 p-4">
          <div className="space-y-1">
            <Label htmlFor="blocked" className="cursor-pointer">
              I&apos;m blocked
            </Label>
            <p id="blocked-help" className="type-meta">
              Flag something you need help with. It goes on the blocker board.
            </p>
          </div>
          {/*
            `form` points at no form on purpose: Radix resets a switch to its mount-time
            value when its form fires "reset", and React resets the form after every
            action, which would flip this toggle back after each save. The value is
            submitted through the hidden input below instead.
          */}
          <Switch
            id="blocked"
            form="standup-blocked-switch-detached"
            checked={values.blocked}
            onCheckedChange={set("blocked")}
            aria-describedby="blocked-help"
            className="mt-0.5"
          />
          <input type="hidden" name="blocked" value={values.blocked ? "on" : ""} />
        </div>

        {/* Smooth reveal: grid row animates 0fr -> 1fr. Collapsed fields are disabled + inert. */}
        <div
          className={cn(
            "grid transition-[grid-template-rows,opacity] duration-300 ease-out motion-reduce:transition-none",
            values.blocked ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0",
          )}
        >
          <div className="overflow-hidden" inert={!values.blocked}>
            <fieldset disabled={!values.blocked} className="space-y-4 border-t px-4 pt-4 pb-4">
              <legend className="sr-only">Blocker details</legend>
              {unresolvedLinked && (
                <p className="type-meta">Saving updates your linked blocker.</p>
              )}
              <div className="space-y-2">
                <Label htmlFor="blockerTitle">Title</Label>
                <Input
                  id="blockerTitle"
                  name="blockerTitle"
                  required
                  maxLength={140}
                  placeholder="Can't connect to the staging database"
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
                  rows={3}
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
                  placeholder="postgres, auth"
                  aria-describedby="tags-help"
                  value={values.blockerTags}
                  onChange={(e) => set("blockerTags")(e.target.value)}
                />
                <p id="tags-help" className="type-meta">
                  Comma separated, up to 5.
                </p>
              </div>
            </fieldset>
          </div>
        </div>
      </div>

      {unresolvedLinked && !values.blocked && (
        <div className="bg-muted/60 flex gap-3 rounded-lg border p-3 text-sm" role="note">
          <Info className="text-muted-foreground mt-0.5 size-4 shrink-0" aria-hidden />
          <p className="min-w-0">
            Your blocker <span className="font-medium break-words">“{unresolvedLinked.title}”</span> stays on the board
            until it&apos;s resolved.{" "}
            <Link href={crewPath(crewId, `blockers/${unresolvedLinked.id}`)} className="text-foreground inline-flex items-center gap-0.5 font-medium underline-offset-4 hover:underline">
              View blocker <ArrowUpRight className="size-3.5" aria-hidden />
            </Link>
          </p>
        </div>
      )}

      {linkedBlocker?.status === "resolved" && (
        <p className="type-meta flex flex-wrap items-center gap-2">
          Today&apos;s blocker <StatusBadge status="resolved" />
          <Link href={crewPath(crewId, `blockers/${linkedBlocker.id}`)} className="text-foreground underline-offset-4 hover:underline">
            View
          </Link>
        </p>
      )}

      <div className="flex flex-col-reverse gap-3 border-t pt-5 sm:flex-row sm:items-center sm:justify-between">
        <div aria-live="polite" className="min-h-5 text-sm">
          {savedFor ? (
            <span className="text-status-resolved-foreground inline-flex items-center gap-1.5 font-medium">
              <CheckCircle2 className="size-4" aria-hidden /> Saved for {savedFor}
            </span>
          ) : error ? (
            <span className="text-destructive">{error}</span>
          ) : (
            <span className="type-meta hidden sm:inline">
              <kbd className="bg-muted rounded border px-1 font-mono text-[0.625rem]">Ctrl</kbd> +{" "}
              <kbd className="bg-muted rounded border px-1 font-mono text-[0.625rem]">Enter</kbd> to save
            </span>
          )}
        </div>
        <SubmitButton pendingText="Saving…" className="w-full sm:w-auto">
          {isUpdate ? "Update standup" : "Post standup"}
        </SubmitButton>
      </div>
    </form>
  );
}

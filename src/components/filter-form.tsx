"use client";

import Form from "next/form";
import type { ComponentProps } from "react";
import { usePendingNav } from "@/components/pending-nav";

/**
 * A GET form (client-side navigation via next/form) that re-submits itself
 * when a <select> or date input changes. Text inputs submit on Enter.
 * Inside a <PendingNavProvider> the navigation runs in a transition, so the
 * current results stay visible with a pending indicator.
 * Without JS it still works as a plain GET form.
 */
export function FilterForm({ children, ...props }: Omit<ComponentProps<typeof Form>, "onChange" | "onSubmit">) {
  const nav = usePendingNav();
  return (
    <Form
      {...props}
      onChange={(e) => {
        const target = e.target as HTMLElement;
        if (target instanceof HTMLSelectElement || (target instanceof HTMLInputElement && target.type === "date")) {
          e.currentTarget.requestSubmit();
        }
      }}
      onSubmit={(e) => {
        if (!nav || typeof props.action !== "string") return; // let next/form navigate
        e.preventDefault();
        const query = new URLSearchParams();
        for (const [key, value] of new FormData(e.currentTarget)) {
          // Empty fields mean "no filter"; leave them out of the URL.
          if (typeof value === "string" && value !== "") query.append(key, value);
        }
        const qs = query.toString();
        nav.navigate(qs ? `${props.action}?${qs}` : props.action, { scroll: false });
      }}
    >
      {children}
    </Form>
  );
}

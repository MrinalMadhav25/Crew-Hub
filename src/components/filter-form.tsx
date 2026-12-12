"use client";

import Form from "next/form";
import type { ComponentProps } from "react";

/**
 * A GET form (client-side navigation via next/form) that re-submits itself
 * when a <select> or date input changes. Text inputs submit on Enter.
 * Without JS it still works as a plain GET form.
 */
export function FilterForm({ children, ...props }: Omit<ComponentProps<typeof Form>, "onChange">) {
  return (
    <Form
      {...props}
      onChange={(e) => {
        const target = e.target as HTMLElement;
        if (target instanceof HTMLSelectElement || (target instanceof HTMLInputElement && target.type === "date")) {
          e.currentTarget.requestSubmit();
        }
      }}
    >
      {children}
    </Form>
  );
}

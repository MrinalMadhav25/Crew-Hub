"use client";

import { useRef, useState, type ReactElement, type ReactNode } from "react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

/**
 * A tooltip that opens on mouse hover, on keyboard focus, and on tap for touch
 * and pen (Radix tooltips ignore touch by default). Tapping again or tapping
 * elsewhere closes it. The child must be focusable (e.g. give it tabIndex={0})
 * and must not sit inside a link, since a tap is handled here instead of
 * following it.
 */
export function Hint({
  content,
  children,
  side = "top",
}: {
  content: ReactNode;
  children: ReactElement;
  side?: "top" | "bottom" | "left" | "right";
}) {
  const [open, setOpen] = useState(false);
  const tap = useRef<{ touch: boolean; wasOpen: boolean }>({ touch: false, wasOpen: false });

  return (
    <Tooltip open={open} onOpenChange={setOpen}>
      <TooltipTrigger
        asChild
        onPointerDown={(e) => {
          // Runs before Radix's own handler, which closes an open tooltip on pointer down.
          tap.current = { touch: e.pointerType !== "mouse", wasOpen: open };
        }}
        onClick={(e) => {
          if (!tap.current.touch) return;
          // Skip Radix's close-on-click and toggle instead.
          e.preventDefault();
          setOpen(!tap.current.wasOpen);
        }}
      >
        {children}
      </TooltipTrigger>
      <TooltipContent side={side}>{content}</TooltipContent>
    </Tooltip>
  );
}

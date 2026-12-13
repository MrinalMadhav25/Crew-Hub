import type { BlockerStatus } from "@/db/schema";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

export const STATUS_LABELS: Record<BlockerStatus, string> = { open: "Open", claimed: "Claimed", resolved: "Resolved" };

const DOT: Record<BlockerStatus, string> = {
  open: "bg-status-open",
  claimed: "bg-status-claimed",
  resolved: "bg-status-resolved",
};

/** Status is always shown as colour + text label, never colour alone. */
export function StatusBadge({ status, className }: { status: BlockerStatus; className?: string }) {
  return (
    <Badge variant={status} className={className}>
      <span aria-hidden className={cn("size-1.5 rounded-full", DOT[status])} />
      {STATUS_LABELS[status]}
    </Badge>
  );
}

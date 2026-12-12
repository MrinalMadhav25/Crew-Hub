import type { BlockerStatus } from "@/db/schema";
import { Badge } from "@/components/ui/badge";

const LABELS: Record<BlockerStatus, string> = { open: "Open", claimed: "Claimed", resolved: "Resolved" };

export function StatusBadge({ status, className }: { status: BlockerStatus; className?: string }) {
  return (
    <Badge variant={status} className={className}>
      {LABELS[status]}
    </Badge>
  );
}

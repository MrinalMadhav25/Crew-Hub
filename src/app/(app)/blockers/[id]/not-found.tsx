import Link from "next/link";
import { SearchX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/empty-state";

export default function BlockerNotFound() {
  return (
    <div className="mx-auto max-w-3xl">
      <EmptyState
        icon={SearchX}
        title="Blocker not found"
        description="It may have been removed, or the link is wrong."
        action={
          <Button asChild size="sm">
            <Link href="/blockers">Back to blockers</Link>
          </Button>
        }
      />
    </div>
  );
}

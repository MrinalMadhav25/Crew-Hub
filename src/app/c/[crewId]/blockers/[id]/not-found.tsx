"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { crewPath } from "@/lib/utils";
import { SearchX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/empty-state";

export default function BlockerNotFound() {
  const { crewId } = useParams<{ crewId: string }>();
  return (
    <div className="mx-auto max-w-3xl">
      <EmptyState
        icon={SearchX}
        title="Blocker not found"
        description="It may have been removed, the link is wrong, or it belongs to another crew."
        action={
          <Button asChild size="sm">
            <Link href={crewPath(crewId, "blockers")}>Back to blockers</Link>
          </Button>
        }
      />
    </div>
  );
}

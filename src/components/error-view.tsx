"use client";

import Link from "next/link";
import { useEffect } from "react";
import { RotateCw, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";

export function ErrorView({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  const digest = error instanceof Error && "digest" in error ? String((error as { digest?: unknown }).digest ?? "") : "";

  return (
    <div role="alert" className="mx-auto flex max-w-md flex-col items-center py-16 text-center">
      <div className="bg-destructive/10 text-destructive mb-4 flex size-11 items-center justify-center rounded-full">
        <TriangleAlert className="size-5" aria-hidden />
      </div>
      <h1 className="type-page-title">Something went wrong</h1>
      <p className="text-muted-foreground mt-2 text-sm">
        That didn&apos;t load. It&apos;s probably temporary. Try again, or head back to today.
      </p>
      {digest && <p className="type-meta mt-2 font-mono">Ref: {digest}</p>}
      <div className="mt-6 flex gap-2">
        <Button onClick={() => retry()}>
          <RotateCw aria-hidden /> Try again
        </Button>
        <Button asChild variant="outline">
          <Link href="/today">Go to Today</Link>
        </Button>
      </div>
    </div>
  );
}

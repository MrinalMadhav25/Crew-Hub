import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Wordmark } from "@/components/wordmark";

export default function NotFound() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-6 p-6 text-center">
      <Wordmark />
      <div className="space-y-2">
        <p className="text-primary font-mono text-sm font-medium">404</p>
        <h1 className="type-page-title">Page not found</h1>
        <p className="text-muted-foreground max-w-sm text-sm">
          The page you&apos;re looking for doesn&apos;t exist or has moved.
        </p>
      </div>
      <div className="flex gap-2">
        <Button asChild>
          <Link href="/today">Go to Today</Link>
        </Button>
        <Button asChild variant="outline">
          <Link href="/blockers">Blocker board</Link>
        </Button>
      </div>
    </main>
  );
}

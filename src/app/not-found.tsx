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
          This page doesn&apos;t exist, or it belongs to a crew you&apos;re not in.
        </p>
      </div>
      <Button asChild>
        <Link href="/">Go home</Link>
      </Button>
    </main>
  );
}

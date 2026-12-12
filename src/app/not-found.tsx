import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-4 p-4 text-center">
      <h1 className="text-2xl font-semibold">Not found</h1>
      <p className="text-muted-foreground text-sm">That page or blocker doesn&apos;t exist.</p>
      <Button asChild variant="outline">
        <Link href="/today">Back to Today</Link>
      </Button>
    </main>
  );
}

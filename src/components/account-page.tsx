import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import type { User } from "@/db/schema";
import { AppShell } from "@/components/app-shell";
import { PageHeader } from "@/components/page-header";

/** Signed-in page outside any crew (create / join): logo + menu, one card. */
export function AccountPage({
  user,
  title,
  description,
  back = true,
  children,
}: {
  user: Pick<User, "name" | "email" | "image">;
  title: string;
  description?: React.ReactNode;
  back?: boolean;
  children: React.ReactNode;
}) {
  return (
    <AppShell user={user}>
      <div className="mx-auto max-w-lg space-y-6">
        {back && (
          <Link
            href="/"
            className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1 text-sm transition-colors"
          >
            <ArrowLeft className="size-4" aria-hidden /> Back to your crew
          </Link>
        )}
        <PageHeader title={title} description={description} />
        <div className="bg-card rounded-xl border p-4 shadow-xs sm:p-6">{children}</div>
      </div>
    </AppShell>
  );
}

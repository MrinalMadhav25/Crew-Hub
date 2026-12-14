import Link from "next/link";
import { TriangleAlert } from "lucide-react";
import { Wordmark } from "@/components/wordmark";

/** Centered card used by sign-in, sign-up and signed-out invite pages. */
export function AuthFrame({
  title,
  description,
  children,
  footer,
}: {
  title: React.ReactNode;
  description?: React.ReactNode;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-8 p-4">
      <Link href="/" className="rounded-md" aria-label="Crew Hub home">
        <Wordmark className="text-lg" />
      </Link>
      <div className="bg-card w-full max-w-sm space-y-6 rounded-xl border p-6 shadow-sm">
        <div className="space-y-1.5 text-center">
          <h1 className="text-lg font-semibold tracking-tight">{title}</h1>
          {description && <p className="text-muted-foreground text-sm">{description}</p>}
        </div>
        {children}
      </div>
      {footer && <p className="text-muted-foreground text-sm">{footer}</p>}
    </main>
  );
}

/** Inline error message for forms. */
export function FormError({ id, children }: { id?: string; children: React.ReactNode }) {
  return (
    <p
      id={id}
      role="alert"
      className="border-destructive/30 bg-destructive/10 text-destructive flex gap-2 rounded-lg border p-3 text-sm"
    >
      <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
      <span className="min-w-0">{children}</span>
    </p>
  );
}

/** "or" separator between the password form and the Google button. */
export function OrDivider() {
  return (
    <div className="flex items-center gap-3" aria-hidden>
      <span className="bg-border h-px flex-1" />
      <span className="type-meta">or</span>
      <span className="bg-border h-px flex-1" />
    </div>
  );
}

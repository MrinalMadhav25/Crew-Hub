import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { buildQuery } from "@/lib/utils";
import { PendingLink } from "@/components/pending-nav";

type Params = Record<string, string | number | string[] | null | undefined>;

/** Prev / next links that preserve the current filters (pending-aware inside a <PendingNavProvider>). */
export function Pagination({
  path,
  params,
  page,
  hasNext,
  pageKey = "page",
}: {
  path: string;
  params: Params;
  page: number;
  hasNext: boolean;
  pageKey?: string;
}) {
  if (page <= 1 && !hasNext) return null;
  const href = (p: number) => `${path}${buildQuery({ ...params, [pageKey]: p > 1 ? p : undefined })}`;

  return (
    <nav aria-label="Pagination" className="flex items-center justify-between gap-2 pt-2">
      {page > 1 ? (
        <Button asChild variant="outline" size="sm">
          <PendingLink href={href(page - 1)} scroll={false}>
            <ChevronLeft /> Previous
          </PendingLink>
        </Button>
      ) : (
        <span />
      )}
      <span className="text-muted-foreground text-xs">Page {page}</span>
      {hasNext ? (
        <Button asChild variant="outline" size="sm">
          <PendingLink href={href(page + 1)} scroll={false}>
            Next <ChevronRight />
          </PendingLink>
        </Button>
      ) : (
        <span />
      )}
    </nav>
  );
}

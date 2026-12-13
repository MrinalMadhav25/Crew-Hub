"use client";

import { usePathname } from "next/navigation";
import {
  AdminSkeleton,
  BlockerDetailSkeleton,
  BlockersSkeleton,
  FeedSkeleton,
  TodaySkeleton,
} from "@/components/page-skeletons";

/**
 * One loading boundary for every section, picking the skeleton by path.
 *
 * It lives here rather than in feed/ or blockers/ on purpose: Next keys a page
 * segment by its search params, so a loading.tsx next to the page remounts (and
 * flashes its skeleton) on every filter, tab or date change. A boundary at this
 * level is keyed by the section ("feed", "blockers"), so it shows only when you
 * enter a section; filter changes keep the current page visible while the new one
 * loads, and the page shows its own pending indicator (see <PendingNavProvider>).
 */
export default function AppLoading() {
  const pathname = usePathname();
  if (pathname.startsWith("/blockers/")) return <BlockerDetailSkeleton />;
  if (pathname.startsWith("/blockers")) return <BlockersSkeleton />;
  if (pathname.startsWith("/feed")) return <FeedSkeleton />;
  if (pathname.startsWith("/admin")) return <AdminSkeleton />;
  return <TodaySkeleton />;
}

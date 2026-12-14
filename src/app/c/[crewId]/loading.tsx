"use client";

import { usePathname } from "next/navigation";
import {
  BlockerDetailSkeleton,
  BlockersSkeleton,
  FeedSkeleton,
  SettingsSkeleton,
  TodaySkeleton,
} from "@/components/page-skeletons";

/**
 * One loading boundary for every section of a crew, picking the skeleton by path.
 *
 * It lives here rather than in feed/ or blockers/ on purpose: Next keys a page
 * segment by its search params, so a loading.tsx next to the page remounts (and
 * flashes its skeleton) on every filter, tab or date change. A boundary at this
 * level is keyed by the section ("feed", "blockers"), so it shows only when you
 * enter a section; filter changes keep the current page visible while the new one
 * loads, and the page shows its own pending indicator (see <PendingNavProvider>).
 */
export default function CrewLoading() {
  // /c/<crewId>/<section>/<rest>
  const [, , , section, rest] = usePathname().split("/");
  if (section === "blockers" && rest) return <BlockerDetailSkeleton />;
  if (section === "blockers") return <BlockersSkeleton />;
  if (section === "feed") return <FeedSkeleton />;
  if (section === "settings") return <SettingsSkeleton />;
  return <TodaySkeleton />;
}

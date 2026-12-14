"use client";

import { createContext, useContext } from "react";
import { DEFAULT_TIME_ZONE } from "@/lib/dates";

type CrewContextValue = { crewId: string; timezone: string };

const CrewContext = createContext<CrewContextValue | null>(null);

/** Gives client components the current crew's id and timezone. */
export function CrewProvider({ crewId, timezone, children }: CrewContextValue & { children: React.ReactNode }) {
  return <CrewContext.Provider value={{ crewId, timezone }}>{children}</CrewContext.Provider>;
}

export function useCrew() {
  return useContext(CrewContext);
}

/** The current crew's timezone (falls back to the default outside a crew). */
export function useCrewTimeZone() {
  return useContext(CrewContext)?.timezone ?? DEFAULT_TIME_ZONE;
}

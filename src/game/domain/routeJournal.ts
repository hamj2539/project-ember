import {
  REGION_ROUTE,
  regionDisplayName,
  type RegionProgress,
} from "./regionProgression";

export interface RouteJournalEntry {
  regionId: string;
  name: string;
  status: "completed" | "current" | "upcoming";
  gathered: number;
  threatsDefeated: number;
}

export function projectRouteJournal(input: {
  currentRegionIndex: number;
  regionProgress: readonly RegionProgress[];
  keyEvents: readonly string[];
}): {
  entries: RouteJournalEntry[];
  travelHistory: string[];
} {
  const entries = REGION_ROUTE.map((region, index) => {
    const progress = input.regionProgress.find(
      (candidate) => candidate.regionId === region.id,
    );
    return {
      regionId: region.id,
      name: regionDisplayName(index),
      status:
        index < input.currentRegionIndex
          ? ("completed" as const)
          : index === input.currentRegionIndex
            ? ("current" as const)
            : ("upcoming" as const),
      gathered: progress?.gatheredResourceIds.length ?? 0,
      threatsDefeated: progress?.defeatedThreatIds.length ?? 0,
    };
  });
  const travelHistory = input.keyEvents
    .filter((event) => event.startsWith("travelled_"))
    .slice(-3)
    .map((event) =>
      event
        .replace("travelled_", "")
        .replaceAll("_", " ")
        .toUpperCase(),
    );
  return { entries, travelHistory };
}

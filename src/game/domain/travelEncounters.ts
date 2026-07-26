import type { ItemAmount } from "./inventory";
import type { TravelRouteId } from "./travel";

export interface TravelEncounter {
  id: "forager-cache" | "old-marker" | "rough-ground";
  title: string;
  message: string;
  extraMinutes: number;
  rewards: readonly ItemAmount[];
}

export function travelEncounter(input: {
  runSeed: string;
  fromRegionIndex: number;
  routeId: TravelRouteId;
}): TravelEncounter {
  const candidates: readonly TravelEncounter[] =
    input.routeId === "safe"
      ? [
          {
            id: "forager-cache",
            title: "FORAGER CACHE",
            message: "A marked cache holds Berry ×1.",
            extraMinutes: 0,
            rewards: [{ itemId: "item.berry", amount: 1 }],
          },
          {
            id: "old-marker",
            title: "OLD TRAIL MARKER",
            message: "Old Chronicle marks keep the trail steady.",
            extraMinutes: 0,
            rewards: [],
          },
        ]
      : [
          {
            id: "forager-cache",
            title: "FORAGER CACHE",
            message: "A hidden cache holds Berry ×1.",
            extraMinutes: 0,
            rewards: [{ itemId: "item.berry", amount: 1 }],
          },
          {
            id: "old-marker",
            title: "OLD TRAIL MARKER",
            message: "A faded marker reveals a short route.",
            extraMinutes: -10,
            rewards: [],
          },
          {
            id: "rough-ground",
            title: "ROUGH GROUND",
            message: "Collapsed ground delays the journey by 15 minutes.",
            extraMinutes: 15,
            rewards: [],
          },
        ];
  const key = `${input.runSeed}:${input.fromRegionIndex}:${input.routeId}`;
  let hash = 2166136261;
  for (const character of key) {
    hash ^= character.charCodeAt(0);
    hash = Math.imul(hash, 16777619);
  }
  return candidates[(hash >>> 0) % candidates.length]!;
}

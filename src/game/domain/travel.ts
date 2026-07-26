import { REGION_ROUTE, regionDisplayName } from "./regionProgression";

export interface TravelSupply {
  health: number;
  nourishment: number;
  berries: number;
  bandages: number;
  hazardSeverity?: 0 | 1 | 2;
  hazardLabel?: string;
}

export interface TravelRiskSummary {
  from: string;
  destination: string;
  minutes: number;
  risk: "low" | "high" | "extreme";
  warnings: string[];
  allowed: boolean;
}

export type TravelRouteId = "direct" | "safe";

export interface TravelRouteOption extends TravelRiskSummary {
  id: TravelRouteId;
  berryCost: number;
  description: string;
}

export function summarizeTravel(
  currentRegionIndex: number,
  supply: TravelSupply,
): TravelRiskSummary {
  const from = REGION_ROUTE[currentRegionIndex];
  const destination = REGION_ROUTE[currentRegionIndex + 1];
  if (from === undefined || destination === undefined) {
    throw new Error("No next region is available");
  }
  const warnings: string[] = [];
  if (supply.health < 50) warnings.push("HP ต่ำกว่า 50");
  if (supply.nourishment < 30) warnings.push("Nourishment ต่ำกว่า 30");
  if (supply.berries < 2) warnings.push("Berry น้อยกว่า 2");
  if (supply.bandages < 1) warnings.push("ไม่มี Bandage");
  if ((supply.hazardSeverity ?? 0) > 0) {
    warnings.push(supply.hazardLabel ?? "Biome hazard");
  }
  const risk =
    warnings.length >= 3 ? "extreme" : warnings.length >= 1 ? "high" : "low";
  return {
    from: regionDisplayName(currentRegionIndex),
    destination: regionDisplayName(currentRegionIndex + 1),
    minutes: 45 + currentRegionIndex * 15,
    risk,
    warnings,
    allowed: supply.health > 15 && supply.nourishment > 5,
  };
}

export function travelRouteOptions(
  currentRegionIndex: number,
  supply: TravelSupply,
): readonly TravelRouteOption[] {
  const direct = summarizeTravel(currentRegionIndex, supply);
  const safeRisk =
    direct.risk === "extreme"
      ? "high"
      : direct.risk === "high"
        ? "low"
        : "low";
  return [
    {
      ...direct,
      id: "direct",
      berryCost: 0,
      description: "เร็วกว่า แต่รับ Hazard และ Supply risk เต็ม",
    },
    {
      ...direct,
      id: "safe",
      minutes: direct.minutes + 30,
      risk: safeRisk,
      berryCost: 1,
      allowed: direct.allowed && supply.berries >= 1,
      warnings: direct.warnings.filter(
        (warning) => warning !== supply.hazardLabel,
      ),
      description: "ใช้ Berry ×1 และเวลาเพิ่ม 30 นาที เพื่อลดความเสี่ยง",
    },
  ];
}

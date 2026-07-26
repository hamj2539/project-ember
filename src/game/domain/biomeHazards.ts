import type { BiomeId } from "./forest";
import { weatherAt } from "./weather";

export interface BiomeHazard {
  id: "clear" | "rain" | "cold-night" | "ash-heat" | "mire-fog";
  label: string;
  warning: string | null;
  severity: 0 | 1 | 2;
  damageIntervalMinutes: number | null;
  damagePerInterval: number;
}

export function biomeHazardAt(
  biomeId: BiomeId,
  totalMinutes: number,
  sheltered: boolean,
): BiomeHazard {
  const minuteOfDay = Math.floor(totalMinutes) % (24 * 60);
  if (biomeId === "biome.ashen_grove") {
    const hot = minuteOfDay >= 11 * 60 && minuteOfDay < 18 * 60;
    return hot
      ? {
          id: "ash-heat",
          label: "ASH HEAT",
          warning: sheltered ? null : "HEAT STRESS",
          severity: sheltered ? 0 : 2,
          damageIntervalMinutes: sheltered ? null : 30,
          damagePerInterval: 2,
        }
      : {
          id: "clear",
          label: "COOL ASH",
          warning: null,
          severity: 0,
          damageIntervalMinutes: null,
          damagePerInterval: 0,
        };
  }
  if (biomeId === "biome.ruined_wetlands") {
    return {
      id: "mire-fog",
      label: "MIRE FOG",
      warning: sheltered ? null : "MIASMA",
      severity: sheltered ? 0 : 1,
      damageIntervalMinutes: sheltered ? null : 45,
      damagePerInterval: 1,
    };
  }
  const weather = weatherAt(totalMinutes, sheltered);
  return {
    id: weather.id,
    label: weather.label,
    warning: weather.exposureWarning,
    severity: weather.exposureWarning === null ? 0 : 1,
    damageIntervalMinutes: weather.exposureWarning === null ? null : 60,
    damagePerInterval: weather.exposureWarning === null ? 0 : 1,
  };
}

export function hazardDamage(hazard: BiomeHazard, minutes: number): number {
  if (hazard.damageIntervalMinutes === null) return 0;
  return (
    Math.floor(minutes / hazard.damageIntervalMinutes) *
    hazard.damagePerInterval
  );
}

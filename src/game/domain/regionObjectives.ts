import type { MiraEventStatus } from "./mira";
import { REGION_ROUTE, type RegionProgress } from "./regionProgression";

export interface RegionObjective {
  id: string;
  label: string;
  complete: boolean;
}

export interface RegionReadiness {
  regionId: string;
  objectives: RegionObjective[];
  ready: boolean;
}

export function regionReadiness(input: {
  regionIndex: number;
  progress: RegionProgress;
  keyEvents: readonly string[];
  miraStatus: MiraEventStatus;
}): RegionReadiness {
  const region = REGION_ROUTE[input.regionIndex];
  if (region === undefined) throw new Error("Unknown region index");
  const shared: RegionObjective[] = [
    {
      id: "gather",
      label: "เก็บทรัพยากรอย่างน้อย 3 จุด",
      complete: input.progress.gatheredResourceIds.length >= 3,
    },
    {
      id: "threat",
      label: "กำจัดภัยคุกคามอย่างน้อย 1 ตัว",
      complete: input.progress.defeatedThreatIds.length >= 1,
    },
  ];
  const regional: RegionObjective =
    region.id === "region.temperate_forest"
      ? {
          id: "mira",
          label: "ตัดสินใจเหตุการณ์ของ Mira",
          complete:
            input.miraStatus === "recruited" ||
            input.miraStatus === "declined",
        }
      : region.id === "region.ashen_grove"
        ? {
            id: "ash-shrine",
            label: "สำรวจ Ash Shrine",
            complete: input.keyEvents.includes("resolved_ash_shrine"),
          }
        : {
            id: "sunken-archive",
            label: "สำรวจ Sunken Archive",
            complete: input.keyEvents.includes("resolved_sunken_archive"),
          };
  const objectives = [...shared, regional];
  return {
    regionId: region.id,
    objectives,
    ready: objectives.every((objective) => objective.complete),
  };
}

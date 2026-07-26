import { describe, expect, it } from "vitest";
import {
  REGION_ROUTE,
  canAdvanceRegion,
  createRegionProgress,
  regionSeed,
} from "../src/game/domain/regionProgression";

describe("multi-region progression", () => {
  it("defines a fixed forest-to-grove route before the cave", () => {
    expect(REGION_ROUTE.map((region) => region.id)).toEqual([
      "region.temperate_forest",
      "region.ashen_grove",
      "region.ruined_wetlands",
    ]);
    expect(canAdvanceRegion(0)).toBe(true);
    expect(canAdvanceRegion(1)).toBe(true);
    expect(canAdvanceRegion(2)).toBe(false);
  });

  it("creates deterministic but isolated seeds for each region", () => {
    expect(regionSeed("run-seed", 0)).toBe(
      "run-seed:region.temperate_forest",
    );
    expect(regionSeed("run-seed", 1)).toBe("run-seed:region.ashen_grove");
    expect(regionSeed("run-seed", 2)).toBe(
      "run-seed:region.ruined_wetlands",
    );
    expect(regionSeed("run-seed", 0)).not.toBe(regionSeed("run-seed", 1));
  });

  it("round-trips progress independently", () => {
    expect(
      createRegionProgress("run-seed", 1, ["herb-01"], ["threat.boar.1"]),
    ).toMatchObject({
      regionId: "region.ashen_grove",
      gatheredResourceIds: ["herb-01"],
      defeatedThreatIds: ["threat.boar.1"],
    });
  });
});

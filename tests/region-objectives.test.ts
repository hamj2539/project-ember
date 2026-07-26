import { describe, expect, it } from "vitest";
import { regionReadiness } from "../src/game/domain/regionObjectives";
import { createRegionProgress } from "../src/game/domain/regionProgression";

describe("region exit objectives", () => {
  it("requires gathering, one threat and a Mira decision in the forest", () => {
    const progress = createRegionProgress(
      "objective-seed",
      0,
      ["tree-01", "stone-01", "berry-01"],
      ["threat.wolf.1"],
    );
    expect(
      regionReadiness({
        regionIndex: 0,
        progress,
        keyEvents: [],
        miraStatus: "recruited",
      }).ready,
    ).toBe(true);
    expect(
      regionReadiness({
        regionIndex: 0,
        progress,
        keyEvents: [],
        miraStatus: "awaiting-choice",
      }).ready,
    ).toBe(false);
  });

  it("requires each later region's unique POI", () => {
    const ashen = createRegionProgress(
      "objective-seed",
      1,
      ["tree-01", "stone-01", "berry-01"],
      ["threat.boar.1"],
    );
    expect(
      regionReadiness({
        regionIndex: 1,
        progress: ashen,
        keyEvents: [],
        miraStatus: "recruited",
      }).ready,
    ).toBe(false);
    expect(
      regionReadiness({
        regionIndex: 1,
        progress: ashen,
        keyEvents: ["resolved_ash_shrine"],
        miraStatus: "recruited",
      }).ready,
    ).toBe(true);
  });

  it("keeps incomplete shared objectives visible", () => {
    const readiness = regionReadiness({
      regionIndex: 2,
      progress: createRegionProgress("objective-seed", 2),
      keyEvents: ["resolved_sunken_archive"],
      miraStatus: "declined",
    });
    expect(readiness.ready).toBe(false);
    expect(
      readiness.objectives.filter((objective) => !objective.complete),
    ).toHaveLength(2);
  });
});

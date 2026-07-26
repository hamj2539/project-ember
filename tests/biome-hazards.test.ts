import { describe, expect, it } from "vitest";
import {
  biomeHazardAt,
  hazardDamage,
} from "../src/game/domain/biomeHazards";

describe("biome hazards", () => {
  it("uses the existing forest weather profile", () => {
    expect(
      biomeHazardAt("biome.temperate_forest", 13 * 60, false),
    ).toMatchObject({
      id: "rain",
      warning: "EXPOSURE",
      severity: 1,
    });
  });

  it("makes unsheltered Ashen midday severe", () => {
    const hazard = biomeHazardAt("biome.ashen_grove", 13 * 60, false);
    expect(hazard).toMatchObject({
      id: "ash-heat",
      warning: "HEAT STRESS",
      severity: 2,
    });
    expect(hazardDamage(hazard, 60)).toBe(4);
  });

  it("makes Wetlands fog persistent but shelter prevents damage", () => {
    expect(
      biomeHazardAt("biome.ruined_wetlands", 8 * 60, false),
    ).toMatchObject({
      id: "mire-fog",
      warning: "MIASMA",
      severity: 1,
    });
    expect(
      hazardDamage(
        biomeHazardAt("biome.ruined_wetlands", 8 * 60, true),
        90,
      ),
    ).toBe(0);
  });
});

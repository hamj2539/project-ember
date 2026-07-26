import { describe, expect, it } from "vitest";
import { weatherAt } from "../src/game/domain/weather";

describe("deterministic weather and exposure", () => {
  it("cycles through clear, rain, and cold night by game time", () => {
    expect(weatherAt(8 * 60, false).id).toBe("clear");
    expect(weatherAt(14 * 60, false)).toMatchObject({
      id: "rain",
      exposureWarning: "EXPOSURE",
    });
    expect(weatherAt(22 * 60, false)).toMatchObject({
      id: "cold-night",
      exposureWarning: "EXPOSURE",
    });
  });

  it("clears exposure warning when shelter is available", () => {
    expect(weatherAt(14 * 60, true).exposureWarning).toBeNull();
  });
});

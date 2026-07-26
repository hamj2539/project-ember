import { describe, expect, it } from "vitest";
import {
  summarizeTravel,
  travelRouteOptions,
} from "../src/game/domain/travel";

describe("region travel risk", () => {
  it("reports a prepared journey as low risk", () => {
    expect(
      summarizeTravel(0, {
        health: 90,
        nourishment: 80,
        berries: 3,
        bandages: 1,
      }),
    ).toEqual({
      from: "TEMPERATE FOREST",
      destination: "ASHEN GROVE",
      minutes: 45,
      risk: "low",
      warnings: [],
      allowed: true,
    });
  });

  it("reports accumulated supply warnings as extreme", () => {
    expect(
      summarizeTravel(1, {
        health: 40,
        nourishment: 20,
        berries: 0,
        bandages: 0,
      }),
    ).toMatchObject({
      destination: "RUINED WETLANDS",
      minutes: 60,
      risk: "extreme",
      allowed: true,
    });
  });

  it("blocks travel when survival state is immediately lethal", () => {
    expect(
      summarizeTravel(0, {
        health: 15,
        nourishment: 5,
        berries: 0,
        bandages: 0,
      }).allowed,
    ).toBe(false);
  });

  it("rejects travel beyond the final region", () => {
    expect(() =>
      summarizeTravel(2, {
        health: 100,
        nourishment: 100,
        berries: 10,
        bandages: 2,
      }),
    ).toThrow("No next region");
  });

  it("offers a slower Safe Trail that spends one Berry and lowers risk", () => {
    const options = travelRouteOptions(0, {
      health: 40,
      nourishment: 20,
      berries: 2,
      bandages: 0,
      hazardSeverity: 2,
      hazardLabel: "HEAT STRESS",
    });
    expect(options[0]).toMatchObject({
      id: "direct",
      risk: "extreme",
      minutes: 45,
      berryCost: 0,
    });
    expect(options[1]).toMatchObject({
      id: "safe",
      risk: "high",
      minutes: 75,
      berryCost: 1,
      allowed: true,
    });
  });

  it("disables Safe Trail without a Berry", () => {
    expect(
      travelRouteOptions(1, {
        health: 100,
        nourishment: 100,
        berries: 0,
        bandages: 1,
      })[1]?.allowed,
    ).toBe(false);
  });
});

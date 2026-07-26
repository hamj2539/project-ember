import { describe, expect, it } from "vitest";
import {
  canChooseRegionalEvent,
  regionalEventChoice,
  regionalEventForPoi,
} from "../src/game/domain/regionalEvents";

describe("regional POI events", () => {
  it("gives Ashen Grove a melee-build shrine reward", () => {
    const event = regionalEventForPoi("poi.ash_shrine");
    expect(event).toMatchObject({
      eventId: "resolved_ash_shrine",
    });
    expect(event.choices).toHaveLength(2);
    expect(regionalEventChoice(event, "ash_shrine_honor")?.rewards).toEqual([
        { itemId: "item.wolf_fang", amount: 1 },
        { itemId: "item.stone", amount: 2 },
    ]);
    expect(regionalEventChoice(event, "ash_shrine_claim")?.rewards).toEqual([
      { itemId: "item.sharpening_oil", amount: 1 },
    ]);
  });

  it("gives Ruined Wetlands an antidote preparation reward", () => {
    const event = regionalEventForPoi("poi.sunken_archive");
    expect(event).toMatchObject({
      eventId: "resolved_sunken_archive",
    });
    expect(event.choices).toHaveLength(2);
    expect(regionalEventChoice(event, "sunken_archive_cure")?.rewards).toEqual([
        { itemId: "item.blackwater_moss", amount: 2 },
        { itemId: "item.bandage", amount: 1 },
    ]);
    expect(regionalEventChoice(event, "sunken_archive_supply")?.rewards).toEqual([
      { itemId: "item.arrow", amount: 6 },
      { itemId: "item.bandage", amount: 2 },
    ]);
  });

  it("rejects an unknown event choice", () => {
    expect(
      regionalEventChoice(
        regionalEventForPoi("poi.ash_shrine"),
        "not-a-choice",
      ),
    ).toBeUndefined();
  });

  it("prevents a regional choice from spending lethal health", () => {
    const event = regionalEventForPoi("poi.ash_shrine");
    const claim = regionalEventChoice(event, "ash_shrine_claim")!;
    expect(claim).toMatchObject({
      healthCost: 8,
      minutesCost: 0,
    });
    expect(canChooseRegionalEvent(claim, 9)).toBe(true);
    expect(canChooseRegionalEvent(claim, 8)).toBe(false);
    expect(canChooseRegionalEvent(claim, 10, 2)).toBe(false);
  });

  it("makes salvage take longer than studying the cure", () => {
    const event = regionalEventForPoi("poi.sunken_archive");
    const cure = regionalEventChoice(event, "sunken_archive_cure")!;
    const supply = regionalEventChoice(
      event,
      "sunken_archive_supply",
    )!;
    expect(cure.minutesCost).toBe(15);
    expect(supply.minutesCost).toBe(30);
  });
});

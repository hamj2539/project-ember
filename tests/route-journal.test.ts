import { describe, expect, it } from "vitest";
import { projectRouteJournal } from "../src/game/domain/routeJournal";
import { createRegionProgress } from "../src/game/domain/regionProgression";

describe("route journal projection", () => {
  it("marks completed, current and upcoming regions", () => {
    const journal = projectRouteJournal({
      currentRegionIndex: 1,
      regionProgress: [
        createRegionProgress("journal-seed", 0, ["tree-01"], [
          "threat.wolf.1",
        ]),
        createRegionProgress("journal-seed", 1, ["stone-01"], []),
      ],
      keyEvents: [],
    });
    expect(journal.entries).toMatchObject([
      {
        status: "completed",
        gathered: 1,
        threatsDefeated: 1,
      },
      {
        status: "current",
        gathered: 1,
        threatsDefeated: 0,
      },
      {
        status: "upcoming",
        gathered: 0,
        threatsDefeated: 0,
      },
    ]);
  });

  it("formats travel history from persisted key events", () => {
    expect(
      projectRouteJournal({
        currentRegionIndex: 2,
        regionProgress: [],
        keyEvents: [
          "selected_memory.survivor",
          "travelled_temperate_forest_to_ashen_grove_low",
          "travelled_ashen_grove_to_ruined_wetlands_high",
        ],
      }).travelHistory,
    ).toEqual([
      "TEMPERATE FOREST TO ASHEN GROVE LOW",
      "ASHEN GROVE TO RUINED WETLANDS HIGH",
    ]);
  });
});

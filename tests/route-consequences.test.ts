import { describe, expect, it } from "vitest";
import { resolveRouteConsequence } from "../src/game/domain/routeConsequences";
import { createRegionProgress } from "../src/game/domain/regionProgression";

const progress = [
  createRegionProgress("route-seed", 0),
  createRegionProgress("route-seed", 1),
];

describe("route consequences", () => {
  it("follows a defeated Wraith into Ashen Hollow", () => {
    const route = resolveRouteConsequence({
      runSeed: "route-seed",
      regionProgress: [
        progress[0]!,
        createRegionProgress("route-seed", 1, [], [
          "threat.ember_wraith.3",
        ]),
      ],
      buildTags: [],
      keyEvents: [],
      miraRecruited: false,
    });
    expect(route).toMatchObject({
      caveVariantId: "cave.ashen_hollow",
      reason: "wraith-trail",
      entryReward: [{ itemId: "item.bandage", amount: 1 }],
    });
  });

  it("lets Mira and a Poison build reveal the Spider Nest trail", () => {
    expect(
      resolveRouteConsequence({
        runSeed: "route-seed",
        regionProgress: progress,
        buildTags: ["poison"],
        keyEvents: [],
        miraRecruited: true,
      }),
    ).toMatchObject({
      caveVariantId: "cave.spider_nest",
      reason: "mira-poison-trail",
    });
  });

  it("lets the Bleed build open the Ashen route", () => {
    expect(
      resolveRouteConsequence({
        runSeed: "route-seed",
        regionProgress: progress,
        buildTags: ["bleed"],
        keyEvents: [],
        miraRecruited: false,
      }),
    ).toMatchObject({
      caveVariantId: "cave.ashen_hollow",
      reason: "bleed-trail",
    });
  });

  it("turns a Blackwater bite into a Spider Nest trail", () => {
    expect(
      resolveRouteConsequence({
        runSeed: "route-seed",
        regionProgress: progress,
        buildTags: [],
        keyEvents: ["story_blackwater_bite"],
        miraRecruited: false,
      }),
    ).toMatchObject({
      caveVariantId: "cave.spider_nest",
      reason: "blackwater-trail",
      entryReward: [{ itemId: "item.poison_coating", amount: 1 }],
    });
  });

  it("turns recovered cure notes into an antidote route reward", () => {
    expect(
      resolveRouteConsequence({
        runSeed: "route-seed",
        regionProgress: progress,
        buildTags: [],
        keyEvents: [
          "chose_ash_shrine_claim",
          "chose_sunken_archive_cure",
        ],
        miraRecruited: false,
      }),
    ).toMatchObject({
      caveVariantId: "cave.drowned_vault",
      reason: "archive-cure-trail",
      entryReward: [{ itemId: "item.mire_antidote", amount: 1 }],
    });
  });

  it("turns salvaged archive supplies into extra cave ammunition", () => {
    expect(
      resolveRouteConsequence({
        runSeed: "route-seed",
        regionProgress: progress,
        buildTags: [],
        keyEvents: ["chose_sunken_archive_supply"],
        miraRecruited: false,
      }),
    ).toMatchObject({
      caveVariantId: "cave.drowned_vault",
      reason: "archive-supply-trail",
      entryReward: [{ itemId: "item.arrow", amount: 3 }],
    });
  });

  it("lets the shrine choice determine the Ashen Hollow preparation", () => {
    const base = {
      runSeed: "route-seed",
      regionProgress: progress,
      buildTags: [],
      miraRecruited: false,
    };
    expect(
      resolveRouteConsequence({
        ...base,
        keyEvents: ["chose_ash_shrine_claim"],
      }),
    ).toMatchObject({
      reason: "shrine-ember-trail",
      entryReward: [{ itemId: "item.sharpening_oil", amount: 1 }],
    });
    expect(
      resolveRouteConsequence({
        ...base,
        keyEvents: ["chose_ash_shrine_honor"],
      }),
    ).toMatchObject({
      reason: "shrine-honor-trail",
      entryReward: [{ itemId: "item.bandage", amount: 1 }],
    });
  });
});

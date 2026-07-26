import type { CaveVariantId } from "./dungeon";
import { caveVariantForSeed } from "./dungeon";
import type { ItemAmount } from "./inventory";
import type { RegionProgress } from "./regionProgression";

export interface RouteConsequence {
  caveVariantId: CaveVariantId;
  reason:
    | "archive-cure-trail"
    | "archive-supply-trail"
    | "shrine-honor-trail"
    | "shrine-ember-trail"
    | "wraith-trail"
    | "blackwater-trail"
    | "sunken-road"
    | "mira-poison-trail"
    | "bleed-trail"
    | "seeded-trail";
  entryReward: readonly ItemAmount[];
}

export function resolveRouteConsequence(input: {
  runSeed: string;
  regionProgress: readonly RegionProgress[];
  buildTags: readonly string[];
  keyEvents: readonly string[];
  miraRecruited: boolean;
}): RouteConsequence {
  if (input.keyEvents.includes("chose_sunken_archive_cure")) {
    return {
      caveVariantId: "cave.drowned_vault",
      reason: "archive-cure-trail",
      entryReward: [{ itemId: "item.mire_antidote", amount: 1 }],
    };
  }
  if (input.keyEvents.includes("chose_sunken_archive_supply")) {
    return {
      caveVariantId: "cave.drowned_vault",
      reason: "archive-supply-trail",
      entryReward: [{ itemId: "item.arrow", amount: 3 }],
    };
  }
  if (input.keyEvents.includes("chose_ash_shrine_claim")) {
    return {
      caveVariantId: "cave.ashen_hollow",
      reason: "shrine-ember-trail",
      entryReward: [{ itemId: "item.sharpening_oil", amount: 1 }],
    };
  }
  if (input.keyEvents.includes("chose_ash_shrine_honor")) {
    return {
      caveVariantId: "cave.ashen_hollow",
      reason: "shrine-honor-trail",
      entryReward: [{ itemId: "item.bandage", amount: 1 }],
    };
  }
  const ashen = input.regionProgress.find(
    (region) => region.regionId === "region.ashen_grove",
  );
  const followedWraith =
    input.keyEvents.includes("story_wraith_whisper") ||
    ashen?.defeatedThreatIds.some((id) => id.includes("ember_wraith")) === true;
  if (input.keyEvents.includes("story_blackwater_bite")) {
    return {
      caveVariantId: "cave.spider_nest",
      reason: "blackwater-trail",
      entryReward: [{ itemId: "item.poison_coating", amount: 1 }],
    };
  }
  if (input.keyEvents.includes("story_sunken_road")) {
    return {
      caveVariantId: "cave.ashen_hollow",
      reason: "sunken-road",
      entryReward: [{ itemId: "item.bandage", amount: 1 }],
    };
  }
  if (followedWraith) {
    return {
      caveVariantId: "cave.ashen_hollow",
      reason: "wraith-trail",
      entryReward: [{ itemId: "item.bandage", amount: 1 }],
    };
  }
  if (input.miraRecruited && input.buildTags.includes("poison")) {
    return {
      caveVariantId: "cave.spider_nest",
      reason: "mira-poison-trail",
      entryReward: [{ itemId: "item.arrow", amount: 3 }],
    };
  }
  if (input.buildTags.includes("bleed")) {
    return {
      caveVariantId: "cave.ashen_hollow",
      reason: "bleed-trail",
      entryReward: [{ itemId: "item.herb", amount: 1 }],
    };
  }
  return {
    caveVariantId: caveVariantForSeed(input.runSeed),
    reason: "seeded-trail",
    entryReward: [],
  };
}

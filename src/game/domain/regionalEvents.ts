import type { ForestPoiId } from "./forest";
import type { ItemAmount } from "./inventory";

export type RegionalPoiId = Extract<
  ForestPoiId,
  "poi.ash_shrine" | "poi.sunken_archive"
>;

export interface RegionalEventChoice {
  id: string;
  label: string;
  description: string;
  message: string;
  rewards: readonly ItemAmount[];
  healthCost: number;
  minutesCost: number;
}

export interface RegionalEventOutcome {
  eventId: string;
  title: string;
  prompt: string;
  choices: readonly RegionalEventChoice[];
  /** Backward-compatible default reward used by older callers. */
  message: string;
  rewards: readonly ItemAmount[];
}

export function regionalEventForPoi(
  poiId: RegionalPoiId,
): RegionalEventOutcome {
  if (poiId === "poi.ash_shrine") {
    const choices: readonly RegionalEventChoice[] = [
      {
        id: "ash_shrine_honor",
        label: "HONOR THE FALLEN",
        description: "Prepare a steady melee route.",
        message:
          "The flame accepts your vow • Wolf Fang ×1 and Stone ×2",
        rewards: [
          { itemId: "item.wolf_fang", amount: 1 },
          { itemId: "item.stone", amount: 2 },
        ],
        healthCost: 0,
        minutesCost: 10,
      },
      {
        id: "ash_shrine_claim",
        label: "CLAIM THE EMBER",
        description: "Take a rarer weapon coating.",
        message: "You carry the shrine's last ember • Sharpening Oil ×1",
        rewards: [{ itemId: "item.sharpening_oil", amount: 1 }],
        healthCost: 8,
        minutesCost: 0,
      },
    ];
    return {
      eventId: "resolved_ash_shrine",
      title: "ASH SHRINE",
      prompt:
        "An old flame guards the names of fallen hunters. Choose what the Chronicle remembers.",
      choices,
      message: choices[0]!.message,
      rewards: choices[0]!.rewards,
    };
  }
  const choices: readonly RegionalEventChoice[] = [
    {
      id: "sunken_archive_cure",
      label: "RECOVER CURE NOTES",
      description: "Prepare the Mire Antidote build.",
      message:
        "The drowned formula is still readable • Blackwater Moss ×2 and Bandage ×1",
      rewards: [
        { itemId: "item.blackwater_moss", amount: 2 },
        { itemId: "item.bandage", amount: 1 },
      ],
      healthCost: 0,
      minutesCost: 15,
    },
    {
      id: "sunken_archive_supply",
      label: "SALVAGE SUPPLIES",
      description: "Trade alchemy progress for combat supply.",
      message: "The supply case breaks the surface • Arrow ×6 and Bandage ×2",
      rewards: [
        { itemId: "item.arrow", amount: 6 },
        { itemId: "item.bandage", amount: 2 },
      ],
      healthCost: 0,
      minutesCost: 30,
    },
  ];
  return {
    eventId: "resolved_sunken_archive",
    title: "SUNKEN ARCHIVE",
    prompt:
      "Only one sealed cache can be raised before the archive sinks again.",
    choices,
    message: choices[0]!.message,
    rewards: choices[0]!.rewards,
  };
}

export function regionalEventChoice(
  event: RegionalEventOutcome,
  choiceId: string,
): RegionalEventChoice | undefined {
  return event.choices.find((choice) => choice.id === choiceId);
}

export function canChooseRegionalEvent(
  choice: RegionalEventChoice,
  currentHealth: number,
  projectedAdditionalDamage = 0,
): boolean {
  return (
    Number.isFinite(currentHealth) &&
    Number.isFinite(projectedAdditionalDamage) &&
    projectedAdditionalDamage >= 0 &&
    currentHealth > choice.healthCost + projectedAdditionalDamage
  );
}

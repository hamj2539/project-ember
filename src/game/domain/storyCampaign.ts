import type { BiomeId } from "./forest";

export type StoryEventType =
  | "discovery"
  | "companion"
  | "consequence"
  | "omen"
  | "finale";

export interface StoryEvent {
  id: string;
  chapter: 1 | 2 | 3;
  type: StoryEventType;
  title: string;
  text: string;
}

export interface CampaignEnding {
  id:
    | "mire-healer"
    | "vault-scavenger"
    | "ember-bearer"
    | "ashen-oath"
    | "loopbreaker";
  title: string;
  text: string;
}

const EVENTS: readonly StoryEvent[] = [
  {
    id: "story.echo_mire_healer",
    chapter: 1,
    type: "consequence",
    title: "Clear Water",
    text: "A clean spring marks where your cure changed the previous loop.",
  },
  {
    id: "story.echo_vault_scavenger",
    chapter: 1,
    type: "consequence",
    title: "Names from the Vault",
    text: "The names you carried out now appear beside your own Chronicle.",
  },
  {
    id: "story.echo_ember_bearer",
    chapter: 1,
    type: "omen",
    title: "The Ember Returns",
    text: "Your stolen flame is gone, but its warmth remains in your palm.",
  },
  {
    id: "story.echo_ashen_oath",
    chapter: 1,
    type: "omen",
    title: "An Oath Remembered",
    text: "Ash gathers into footprints that walk beside you, then fade.",
  },
  {
    id: "story.echo_loopbreaker",
    chapter: 1,
    type: "discovery",
    title: "The Root Still Waits",
    text: "Victory changed the forest, but did not kill the root below it.",
  },
  {
    id: "story.first_ember",
    chapter: 1,
    type: "discovery",
    title: "The First Ember",
    text: "A dying ember repeats your name. The forest remembers earlier loops.",
  },
  {
    id: "story.ashen_footprints",
    chapter: 1,
    type: "omen",
    title: "Footprints in Ash",
    text: "The Ashen Grove carries tracks that begin at your own camp.",
  },
  {
    id: "story.miras_theory",
    chapter: 2,
    type: "companion",
    title: "Mira's Theory",
    text: "Mira believes the caves are roots feeding one creature below every loop.",
  },
  {
    id: "story.blood_on_the_ash",
    chapter: 2,
    type: "consequence",
    title: "Blood on the Ash",
    text: "The beast's blood wakes old runes. Something beneath the grove turns.",
  },
  {
    id: "story.wraith_whisper",
    chapter: 2,
    type: "omen",
    title: "A Wraith's Whisper",
    text: "The wraith speaks with a voice preserved from a failed Chronicle.",
  },
  {
    id: "story.sunken_road",
    chapter: 2,
    type: "discovery",
    title: "The Sunken Road",
    text: "A drowned road points toward ruins older than the looping forest.",
  },
  {
    id: "story.blackwater_bite",
    chapter: 2,
    type: "consequence",
    title: "Blackwater Bite",
    text: "The leech venom carries the same signature as the Matriarch's nest.",
  },
  {
    id: "story.ashen_oath",
    chapter: 2,
    type: "consequence",
    title: "The Hunter's Oath",
    text: "The shrine carries your promise toward the guardian below.",
  },
  {
    id: "story.stolen_ember",
    chapter: 2,
    type: "consequence",
    title: "The Stolen Ember",
    text: "The flame in your pack burns whenever the Ashen Hollow draws near.",
  },
  {
    id: "story.drowned_formula",
    chapter: 2,
    type: "discovery",
    title: "The Drowned Formula",
    text: "The cure notes name the poison beneath the vault: memory made stagnant.",
  },
  {
    id: "story.last_supply_cache",
    chapter: 2,
    type: "consequence",
    title: "The Last Supply Cache",
    text: "Names scratched inside the case belong to explorers from earlier loops.",
  },
  {
    id: "story.root_of_the_loop",
    chapter: 3,
    type: "finale",
    title: "Root of the Loop",
    text: "The cave gate reveals two guardians—and a path beyond this victory.",
  },
];

export function storyEvents(): readonly StoryEvent[] {
  return EVENTS.map((event) => ({ ...event }));
}

export function nextStoryEvent(input: {
  loopNumber: number;
  biomeId: BiomeId;
  keyEvents: readonly string[];
  miraRecruited: boolean;
  enteredCave: boolean;
  previousEndingId?: CampaignEnding["id"] | null;
}): StoryEvent | null {
  const seen = new Set(input.keyEvents);
  const candidates = [
    ...(input.previousEndingId === undefined ||
    input.previousEndingId === null
      ? []
      : [`story.echo_${input.previousEndingId.replaceAll("-", "_")}`]),
    "story.first_ember",
    ...(input.biomeId === "biome.ashen_grove"
      ? ["story.ashen_footprints"]
      : []),
    ...(input.miraRecruited ? ["story.miras_theory"] : []),
    ...(seen.has("story_blood_on_the_ash")
      ? ["story.blood_on_the_ash"]
      : []),
    ...(seen.has("story_wraith_whisper")
      ? ["story.wraith_whisper"]
      : []),
    ...(seen.has("story_sunken_road") ? ["story.sunken_road"] : []),
    ...(seen.has("story_blackwater_bite")
      ? ["story.blackwater_bite"]
      : []),
    ...(seen.has("chose_ash_shrine_honor") ? ["story.ashen_oath"] : []),
    ...(seen.has("chose_ash_shrine_claim") ? ["story.stolen_ember"] : []),
    ...(seen.has("chose_sunken_archive_cure")
      ? ["story.drowned_formula"]
      : []),
    ...(seen.has("chose_sunken_archive_supply")
      ? ["story.last_supply_cache"]
      : []),
    ...(input.enteredCave && input.loopNumber >= 2
      ? ["story.root_of_the_loop"]
      : []),
  ];
  const id = candidates.find(
    (candidate) => !seen.has(`viewed_${candidate.replace(".", "_")}`),
  );
  return EVENTS.find((event) => event.id === id) ?? null;
}

export function campaignEndingIdFromEvents(
  keyEvents: readonly string[],
): CampaignEnding["id"] | null {
  const event = [...keyEvents]
    .reverse()
    .find((candidate) => candidate.startsWith("campaign_ending_"));
  if (event === undefined) return null;
  const id = event.replace("campaign_ending_", "") as CampaignEnding["id"];
  return [
    "mire-healer",
    "vault-scavenger",
    "ember-bearer",
    "ashen-oath",
    "loopbreaker",
  ].includes(id)
    ? id
    : null;
}

export function resolveCampaignEnding(input: {
  keyEvents: readonly string[];
  bossEnemyId?:
    | "enemy.spider_matriarch"
    | "enemy.ash_wyrm"
    | "enemy.bog_colossus";
}): CampaignEnding {
  const seen = new Set(input.keyEvents);
  if (
    input.bossEnemyId === "enemy.bog_colossus" &&
    seen.has("chose_sunken_archive_cure")
  ) {
    return {
      id: "mire-healer",
      title: "HEALER OF THE MIRE",
      text: "The formula begins to cleanse memories trapped beneath the wetlands.",
    };
  }
  if (
    input.bossEnemyId === "enemy.bog_colossus" &&
    seen.has("chose_sunken_archive_supply")
  ) {
    return {
      id: "vault-scavenger",
      title: "LAST OF THE VAULT",
      text: "You leave with the tools and names of those who could not.",
    };
  }
  if (seen.has("chose_ash_shrine_claim")) {
    return {
      id: "ember-bearer",
      title: "EMBER BEARER",
      text: "The stolen flame survives the guardian and follows you into the next loop.",
    };
  }
  if (seen.has("chose_ash_shrine_honor")) {
    return {
      id: "ashen-oath",
      title: "THE OATH KEPT",
      text: "The fallen hunters answer once, then finally fade from the ash.",
    };
  }
  return {
    id: "loopbreaker",
    title: "ROOT OF THE LOOP",
    text: "One guardian falls, but the root beneath every region still waits.",
  };
}

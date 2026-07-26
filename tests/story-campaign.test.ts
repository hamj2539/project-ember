import { describe, expect, it } from "vitest";
import {
  campaignEndingIdFromEvents,
  nextStoryEvent,
  resolveCampaignEnding,
  storyEvents,
} from "../src/game/domain/storyCampaign";

describe("story campaign", () => {
  it("contains multiple chapters and event types", () => {
    expect(new Set(storyEvents().map((event) => event.chapter))).toEqual(
      new Set([1, 2, 3]),
    );
    expect(new Set(storyEvents().map((event) => event.type)).size).toBeGreaterThan(3);
  });

  it("advances deterministically without replaying viewed events", () => {
    const input = {
      loopNumber: 2,
      biomeId: "biome.ashen_grove" as const,
      keyEvents: [] as string[],
      miraRecruited: true,
      enteredCave: true,
    };
    expect(nextStoryEvent(input)?.id).toBe("story.first_ember");
    input.keyEvents.push("viewed_story_first_ember");
    expect(nextStoryEvent(input)?.id).toBe("story.ashen_footprints");
  });

  it("branches chapter two from persistent regional choices", () => {
    const event = nextStoryEvent({
      loopNumber: 1,
      biomeId: "biome.ruined_wetlands",
      keyEvents: [
        "viewed_story_first_ember",
        "chose_sunken_archive_cure",
      ],
      miraRecruited: false,
      enteredCave: false,
    });
    expect(event?.id).toBe("story.drowned_formula");
  });

  it("resolves a Wetlands finale from choice and defeated boss", () => {
    expect(
      resolveCampaignEnding({
        keyEvents: ["chose_sunken_archive_cure"],
        bossEnemyId: "enemy.bog_colossus",
      }),
    ).toMatchObject({
      id: "mire-healer",
      title: "HEALER OF THE MIRE",
    });
    expect(
      resolveCampaignEnding({
        keyEvents: ["chose_sunken_archive_supply"],
        bossEnemyId: "enemy.bog_colossus",
      }).id,
    ).toBe("vault-scavenger");
  });

  it("opens the next loop with an echo of the previous ending", () => {
    expect(
      campaignEndingIdFromEvents([
        "entered_cave",
        "campaign_ending_mire-healer",
      ]),
    ).toBe("mire-healer");
    expect(
      nextStoryEvent({
        loopNumber: 3,
        biomeId: "biome.temperate_forest",
        keyEvents: [],
        miraRecruited: false,
        enteredCave: false,
        previousEndingId: "mire-healer",
      })?.id,
    ).toBe("story.echo_mire_healer");
  });
});

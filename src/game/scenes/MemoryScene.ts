import Phaser from "phaser";
import { GAME_HEIGHT, GAME_WIDTH } from "../constants";
import {
  LegacyController,
  STARTING_MEMORIES,
  createLoopSeed,
  legacyBoonForState,
  type StartingMemoryId,
} from "../domain/legacy";
import {
  IndexedDbSaveStorage,
  SaveRepository,
  type GameSaveData,
} from "../infrastructure/saveRepository";

export class MemoryScene extends Phaser.Scene {
  private readonly repository = new SaveRepository(new IndexedDbSaveStorage());
  private readonly legacy = new LegacyController();
  private state?: GameSaveData;
  private statusLabel?: Phaser.GameObjects.Text;

  constructor() {
    super("memory");
  }

  create(): void {
    this.add.rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2, GAME_WIDTH, GAME_HEIGHT, 0x111816);
    this.add
      .text(GAME_WIDTH / 2, 80, "เลือก STARTING MEMORY", {
        color: "#ead6a4",
        fontFamily: "system-ui, sans-serif",
        fontSize: "29px",
        fontStyle: "bold",
      })
      .setOrigin(0.5);
    this.add
      .text(GAME_WIDTH / 2, 124, "เลือกได้หนึ่งอย่างเพื่อกำหนดเจตนาของลูปนี้", {
        color: "#a8bbb0",
        fontFamily: "system-ui, sans-serif",
        fontSize: "17px",
      })
      .setOrigin(0.5);
    this.statusLabel = this.add
      .text(GAME_WIDTH / 2, 882, "กำลังอ่าน Chronicle และ Ember...", {
        color: "#c5d0ca",
        fontFamily: "system-ui, sans-serif",
        fontSize: "18px",
      })
      .setOrigin(0.5);
    void this.prepare();
  }

  private async prepare(): Promise<void> {
    const loaded = await this.repository.load();
    if (loaded.state?.run?.status === "active") {
      this.scene.start("world", { restoredState: loaded.state });
      return;
    }
    const candidate = loaded.state ?? this.freshMetaState();
    this.state = this.legacy.ensureMemoryChoiceAvailable(candidate);
    if (this.state !== candidate) {
      await this.repository.save(this.state);
    }
    this.renderChoices();
  }

  private renderChoices(): void {
    const state = this.state!;
    const boon = legacyBoonForState(state);
    this.statusLabel?.setText(
      `EMBER ${state.meta.ember} • ${
        boon === null ? "เลือกได้หนึ่ง Memory" : `ENDING BOON: ${boon.name}`
      }`,
    );
    STARTING_MEMORIES.forEach((memory, index) => {
      const centerY = 300 + index * 270;
      const unlocked = state.meta.unlockedMemoryIds?.includes(memory.id) ?? false;
      this.add
        .rectangle(GAME_WIDTH / 2, centerY, 470, 220, 0x21302b)
        .setStrokeStyle(3, unlocked ? 0xc8a45f : 0x66796f);
      this.add.text(56, centerY - 78, memory.name, {
        color: "#f0d8a2",
        fontFamily: "system-ui, sans-serif",
        fontSize: "25px",
        fontStyle: "bold",
      });
      this.add.text(56, centerY - 34, memory.intent, {
        color: "#c6d2cb",
        fontFamily: "system-ui, sans-serif",
        fontSize: "17px",
        wordWrap: { width: 420 },
      });
      const items = memory.startingItems
        .map((item) => `${item.itemId.replace("item.", "")} ×${item.amount}`)
        .join(" • ");
      this.add.text(56, centerY + 28, items, {
        color: "#8fb7a2",
        fontFamily: "system-ui, sans-serif",
        fontSize: "15px",
      });
      const button = this.add
        .rectangle(390, centerY + 75, 250, 58, 0x76552f)
        .setInteractive({ useHandCursor: true });
      this.add
        .text(
          390,
          centerY + 75,
          unlocked ? "CHOOSE" : `UNLOCK ${memory.unlockCost} EMBER`,
          {
            color: "#fff0cc",
            fontFamily: "system-ui, sans-serif",
            fontSize: "16px",
            fontStyle: "bold",
          },
        )
        .setOrigin(0.5);
      button.on("pointerdown", () => {
        void this.choose(memory.id);
      });
    });
  }

  private async choose(memoryId: StartingMemoryId): Promise<void> {
    if (this.state === undefined) return;
    try {
      const result = this.legacy.selectMemoryAndStartRun(
        this.state,
        memoryId,
        createLoopSeed(
          this.state.meta.loopNumber,
          this.state.meta.campaignSeed ?? "legacy",
        ),
      );
      await this.repository.save(result.state);
      this.scene.start("world", {
        restoredState: result.state,
      });
    } catch (error) {
      this.statusLabel?.setText(
        error instanceof Error ? error.message : "เลือก Memory ไม่สำเร็จ",
      );
    }
  }

  private freshMetaState(): GameSaveData {
    return {
      schemaVersion: 1,
      savedAt: new Date().toISOString(),
      meta: {
        loopNumber: 1,
        ember: 2,
        chronicles: [],
        knownBlueprintIds: [],
        unlockedMemoryIds: [],
        selectedMemoryId: null,
        campaignSeed: crypto.randomUUID(),
      },
      run: null,
    };
  }
}

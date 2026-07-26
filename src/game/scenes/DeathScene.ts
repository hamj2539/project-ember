import Phaser from "phaser";
import { GAME_HEIGHT, GAME_WIDTH } from "../constants";
import {
  createDeathContextFromRun,
  DeathCoordinator,
  type DeathSummary,
} from "../application/DeathCoordinator";
import {
  IndexedDbSaveStorage,
  SaveRepository,
  type GameSaveData,
} from "../infrastructure/saveRepository";
import type { CombatResult } from "../domain/tacticalCombat";

interface DeathSceneData {
  combatResult?: CombatResult;
  encounter?: "forest" | "cave-boss";
  recover?: boolean;
}

export class DeathScene extends Phaser.Scene {
  private readonly repository = new SaveRepository(new IndexedDbSaveStorage());
  private readonly death = new DeathCoordinator(this.repository);
  private sceneData: DeathSceneData = {};
  private titleLabel?: Phaser.GameObjects.Text;
  private bodyLabel?: Phaser.GameObjects.Text;
  private restartButton?: Phaser.GameObjects.Rectangle;
  private restartLabel?: Phaser.GameObjects.Text;

  constructor() {
    super("death");
  }

  init(data: DeathSceneData): void {
    this.sceneData = data;
  }

  create(): void {
    this.add.rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2, GAME_WIDTH, GAME_HEIGHT, 0x100e0f);
    this.titleLabel = this.add
      .text(GAME_WIDTH / 2, 92, "บันทึกชะตากรรม...", {
        color: "#e3b0a5",
        fontFamily: "system-ui, sans-serif",
        fontSize: "32px",
        fontStyle: "bold",
      })
      .setOrigin(0.5);
    this.bodyLabel = this.add.text(36, 160, "กำลังเขียน death-lock ก่อนแสดงผล", {
      color: "#c9d1cc",
      fontFamily: "system-ui, sans-serif",
      fontSize: "19px",
      wordWrap: { width: 468 },
      lineSpacing: 8,
    });
    this.restartButton = this.add
      .rectangle(GAME_WIDTH / 2, 820, 430, 78, 0x713c35)
      .setStrokeStyle(3, 0xb96e5f)
      .setVisible(false);
    this.restartLabel = this.add
      .text(GAME_WIDTH / 2, 820, "SKIP SUMMARY • NEW LOOP", {
        color: "#ffe1d7",
        fontFamily: "system-ui, sans-serif",
        fontSize: "20px",
        fontStyle: "bold",
      })
      .setOrigin(0.5)
      .setVisible(false);
    void this.prepareSummary();
  }

  private async prepareSummary(): Promise<void> {
    try {
      const summary = this.sceneData.recover
        ? await this.death.recoverPendingSummary()
        : await this.beginNewDeath();
      if (summary === null) {
        this.scene.start("world");
        return;
      }
      this.renderSummary(summary);
    } catch {
      this.titleLabel?.setText("ไม่สามารถปิด Run ได้");
      this.bodyLabel?.setText("Death-lock หรือ save state ไม่สมบูรณ์ กรุณาโหลดเกมใหม่");
    }
  }

  private async beginNewDeath(): Promise<DeathSummary> {
    const loaded = await this.repository.load();
    const state =
      loaded.state?.run?.status === "active"
        ? loaded.state
        : this.fallbackActiveSave();
    const causeOfDeathId =
      this.sceneData.combatResult?.causeOfDefeatId ??
      "cause.spider_matriarch_venom_cone";
    const bossEvent = causeOfDeathId.includes("bog_colossus")
      ? "fought_bog_colossus"
      : causeOfDeathId.includes("ash_wyrm")
        ? "fought_ash_wyrm"
        : "fought_spider_matriarch";
    return this.death.beginDeath(
      state,
      createDeathContextFromRun(
        state,
        causeOfDeathId,
        this.sceneData.encounter === "cave-boss"
          ? bossEvent
          : "fought_forest_enemy",
      ),
    );
  }

  private renderSummary(summary: DeathSummary): void {
    this.titleLabel?.setText(`LOOP ${summary.loopNumber} สิ้นสุด`);
    this.bodyLabel?.setText(
      `สาเหตุ: ${summary.causeOfDeathId}\nBuild: ${
        summary.buildTags.join(" + ") || "ไม่ระบุ"
      }\nMira: ${summary.miraRecruited ? "ร่วมเดินทาง" : "ไม่ได้รับเข้าร่วม"}\n\nสูญหาย\n• ${summary.lost.join(
        "\n• ",
      )}\n\nจดจำไว้\n• ${summary.remembered.join("\n• ")}`,
    );
    this.restartButton
      ?.setVisible(true)
      .setInteractive({ useHandCursor: true })
      .once("pointerdown", () => {
        void this.restartLoop();
      });
    this.restartLabel?.setVisible(true);
  }

  private async restartLoop(): Promise<void> {
    this.restartButton?.disableInteractive().setAlpha(0.5);
    this.restartLabel?.setText("กำลังเริ่มลูปใหม่...");
    try {
      await this.death.closeDeadRunAndPrepareNextLoop();
      window.location.reload();
    } catch {
      this.bodyLabel?.setText("ยังปิด dead run ไม่สำเร็จ • โปรดลองอีกครั้ง");
      this.restartButton?.setInteractive({ useHandCursor: true }).setAlpha(1);
    }
  }

  private fallbackActiveSave(): GameSaveData {
    return {
      schemaVersion: 1,
      savedAt: new Date().toISOString(),
      meta: {
        loopNumber: 1,
        ember: 0,
        chronicles: [],
        knownBlueprintIds: [],
        unlockedMemoryIds: [],
      },
      run: {
        runId: "run-ember-demo-001",
        seed: "ember-demo-001",
        status: "active",
        gameMinutes: 0,
        player: {
          coordinate: { x: 3, y: 3 },
          health: 0,
          nourishment: 0,
          inventory: [],
        },
        world: {
          currentRegionId: "poi.mini_cave",
          random: {
            schemaVersion: 1,
            seed: "ember-demo-001",
            state: 0,
            cursor: 0,
          },
        },
        mira: null,
        buildTags: ["bow", "poison"],
        keyEvents: ["fought_spider_matriarch"],
      },
    };
  }
}

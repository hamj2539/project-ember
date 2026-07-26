import Phaser from "phaser";
import { VictoryCoordinator } from "../application/VictoryCoordinator";
import { GAME_HEIGHT, GAME_WIDTH } from "../constants";
import type { ItemAmount } from "../domain/inventory";
import type { CombatResult } from "../domain/tacticalCombat";
import {
  IndexedDbSaveStorage,
  SaveRepository,
} from "../infrastructure/saveRepository";

interface VictorySceneData {
  bossEnemyId?:
    | "enemy.spider_matriarch"
    | "enemy.ash_wyrm"
    | "enemy.bog_colossus";
  combatResult: CombatResult;
  dungeonLoot: readonly ItemAmount[];
  relicIds: readonly string[];
  combatInventorySpent: {
    arrows: number;
    bandages: number;
    poisonCoatings: number;
    sharpeningOils: number;
    antidotes: number;
  };
}

export class VictoryScene extends Phaser.Scene {
  private readonly repository = new SaveRepository(
    new IndexedDbSaveStorage(),
  );
  private readonly victory = new VictoryCoordinator(this.repository);
  private dataForVictory?: VictorySceneData;
  private body?: Phaser.GameObjects.Text;
  private button?: Phaser.GameObjects.Rectangle;
  private buttonLabel?: Phaser.GameObjects.Text;

  constructor() {
    super("victory");
  }

  init(data: VictorySceneData): void {
    this.dataForVictory = data;
  }

  create(): void {
    this.add.rectangle(
      GAME_WIDTH / 2,
      GAME_HEIGHT / 2,
      GAME_WIDTH,
      GAME_HEIGHT,
      0x101712,
    );
    this.add
      .text(GAME_WIDTH / 2, 98, "เปลวไฟยังไม่ดับ", {
        color: "#f0d28f",
        fontFamily: "system-ui, sans-serif",
        fontSize: "34px",
        fontStyle: "bold",
      })
      .setOrigin(0.5);
    this.body = this.add.text(
      42,
      178,
      "กำลังบันทึกชัยชนะและ Chronicle...",
      {
        color: "#cad8d0",
        fontFamily: "system-ui, sans-serif",
        fontSize: "20px",
        lineSpacing: 9,
        wordWrap: { width: 456 },
      },
    );
    this.button = this.add
      .rectangle(GAME_WIDTH / 2, 820, 438, 78, 0x76552f)
      .setStrokeStyle(3, 0xc69855)
      .setVisible(false);
    this.buttonLabel = this.add
      .text(GAME_WIDTH / 2, 820, "CLAIM 5 EMBER • NEW LOOP", {
        color: "#fff0cc",
        fontFamily: "system-ui, sans-serif",
        fontSize: "19px",
        fontStyle: "bold",
      })
      .setOrigin(0.5)
      .setVisible(false);
    void this.complete();
  }

  private async complete(): Promise<void> {
    try {
      if (this.dataForVictory === undefined) {
        throw new Error("Victory result is missing");
      }
      const loaded = await this.repository.load();
      if (loaded.state === null) throw new Error("Run save is missing");
      const summary = await this.victory.completeVictory(loaded.state, {
        bossEnemyId: this.dataForVictory.bossEnemyId,
        remainingHealth: this.dataForVictory.combatResult.remainingHealth,
        loot: this.dataForVictory.dungeonLoot,
        relicIds: this.dataForVictory.relicIds,
        spent: this.dataForVictory.combatInventorySpent,
      });
      const defeatedBoss =
        this.dataForVictory.bossEnemyId === "enemy.ash_wyrm"
          ? "Ash Wyrm"
          : this.dataForVictory.bossEnemyId === "enemy.bog_colossus"
            ? "Bog Colossus"
            : "Spider Matriarch";
      this.body?.setText(
        [
          `LOOP ${summary.loopNumber} • ${defeatedBoss} ถูกโค่น`,
          `BUILD: ${summary.buildTags.join(" + ") || "ไม่ระบุ"}`,
          `MIRA: ${summary.miraRecruited ? "ร่วมเดินทาง" : "ไม่ได้รับเข้าร่วม"}`,
          `เวลาในลูป: ${summary.gameMinutes} นาที`,
          "",
          summary.campaignEnding.title,
          summary.campaignEnding.text,
          "",
          "LOOT ที่นำกลับ",
          ...(summary.loot.length > 0
            ? summary.loot.map(
                (item) =>
                  `• ${item.itemId.replace("item.", "")} ×${item.amount}`,
              )
            : ["• ไม่มี"]),
          "",
          "ชัยชนะถูกบันทึกใน Chronicle แล้ว",
        ].join("\n"),
      );
      this.button
        ?.setVisible(true)
        .setInteractive({ useHandCursor: true })
        .once("pointerdown", () => void this.startNextLoop());
      this.buttonLabel?.setVisible(true);
    } catch {
      this.body?.setText(
        "บันทึกชัยชนะไม่สำเร็จ • กรุณารีโหลดเพื่อกู้จาก save ล่าสุด",
      );
    }
  }

  private async startNextLoop(): Promise<void> {
    this.button?.disableInteractive().setAlpha(0.5);
    this.buttonLabel?.setText("กำลังเตรียมลูปใหม่...");
    try {
      await this.victory.prepareNextLoop();
      window.location.reload();
    } catch {
      this.body?.setText("ยังเริ่มลูปใหม่ไม่ได้ • โปรดลองอีกครั้ง");
      this.button?.setInteractive({ useHandCursor: true }).setAlpha(1);
    }
  }
}

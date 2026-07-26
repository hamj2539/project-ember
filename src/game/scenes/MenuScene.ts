import Phaser from "phaser";
import { GAME_HEIGHT, GAME_WIDTH } from "../constants";
import {
  IndexedDbSaveStorage,
  SaveRepository,
  type GameSaveData,
} from "../infrastructure/saveRepository";
import {
  applyPreferencesToDocument,
  loadPreferences,
  savePreferences,
  scaledFontSize,
  type GamePreferences,
} from "../infrastructure/preferences";

export class MenuScene extends Phaser.Scene {
  private readonly repository = new SaveRepository(new IndexedDbSaveStorage());
  private state: GameSaveData | null = null;
  private confirmReset = false;
  private resetLabel?: Phaser.GameObjects.Text;
  private statusLabel?: Phaser.GameObjects.Text;
  private preferences: GamePreferences = loadPreferences();

  constructor() {
    super("menu");
  }

  create(): void {
    this.state = null;
    this.confirmReset = false;
    this.resetLabel = undefined;
    this.add.rectangle(
      GAME_WIDTH / 2,
      GAME_HEIGHT / 2,
      GAME_WIDTH,
      GAME_HEIGHT,
      0x0d1714,
    );
    this.add
      .text(GAME_WIDTH / 2, 150, "PROJECT EMBER", {
        color: "#ead7a4",
        fontFamily: "system-ui, sans-serif",
        fontSize: "34px",
        fontStyle: "bold",
      })
      .setOrigin(0.5);
    this.statusLabel = this.add
      .text(GAME_WIDTH / 2, 225, "กำลังอ่านสถานะเซฟ…", {
        color: "#9fb1a8",
        fontFamily: "system-ui, sans-serif",
        fontSize: "18px",
        align: "center",
      })
      .setOrigin(0.5);
    this.createButton(480, "CONTINUE", 0x315947, () => {
      void this.continueGame();
    });
    const reset = this.createButton(600, "NEW GAME", 0x623d35, () => {
      void this.requestReset();
    });
    this.resetLabel = reset.label;
    this.add
      .text(
        GAME_WIDTH / 2,
        690,
        "NEW GAME จะลบ current, backup และ death recovery",
        {
          color: "#8f9c95",
          fontFamily: "system-ui, sans-serif",
          fontSize: "14px",
        },
      )
      .setOrigin(0.5);
    this.preferences = loadPreferences();
    const audio = this.createPreferenceButton(
      140,
      760,
      this.audioPreferenceLabel(),
      () => {
        this.preferences.audioEnabled = !this.preferences.audioEnabled;
        savePreferences(this.preferences);
        applyPreferencesToDocument(this.preferences);
        audio.label.setText(this.audioPreferenceLabel());
      },
    );
    const motion = this.createPreferenceButton(
      400,
      760,
      this.motionPreferenceLabel(),
      () => {
        this.preferences.reducedMotion = !this.preferences.reducedMotion;
        savePreferences(this.preferences);
        applyPreferencesToDocument(this.preferences);
        motion.label.setText(this.motionPreferenceLabel());
      },
    );
    const contrast = this.createPreferenceButton(
      140,
      840,
      this.contrastPreferenceLabel(),
      () => {
        this.preferences.highContrast = !this.preferences.highContrast;
        savePreferences(this.preferences);
        applyPreferencesToDocument(this.preferences);
        contrast.label.setText(this.contrastPreferenceLabel());
      },
    );
    const textSize = this.createPreferenceButton(
      400,
      840,
      this.textPreferenceLabel(),
      () => {
        this.preferences.largeText = !this.preferences.largeText;
        savePreferences(this.preferences);
        textSize.label.setText(this.textPreferenceLabel());
        this.statusLabel?.setText("Large Text จะใช้เต็มรูปแบบเมื่อเปิด Scene ถัดไป");
      },
    );
    void this.loadSummary();
  }

  private audioPreferenceLabel(): string {
    return `AUDIO: ${this.preferences.audioEnabled ? "ON" : "OFF"}`;
  }

  private motionPreferenceLabel(): string {
    return `REDUCED MOTION: ${this.preferences.reducedMotion ? "ON" : "OFF"}`;
  }

  private contrastPreferenceLabel(): string {
    return `HIGH CONTRAST: ${this.preferences.highContrast ? "ON" : "OFF"}`;
  }

  private textPreferenceLabel(): string {
    return `LARGE TEXT: ${this.preferences.largeText ? "ON" : "OFF"}`;
  }

  private createPreferenceButton(
    x: number,
    y: number,
    label: string,
    action: () => void,
  ): { button: Phaser.GameObjects.Rectangle; label: Phaser.GameObjects.Text } {
    const button = this.add
      .rectangle(x, y, 238, 62, 0x304b45)
      .setStrokeStyle(2, 0xb59c6d)
      .setInteractive({ useHandCursor: true });
    const text = this.add
      .text(x, y, label, {
        color: "#fff0cd",
        fontFamily: "system-ui, sans-serif",
        fontSize: scaledFontSize(14),
        fontStyle: "bold",
      })
      .setOrigin(0.5);
    button.on("pointerdown", action);
    return { button, label: text };
  }

  private createButton(
    y: number,
    label: string,
    color: number,
    action: () => void,
  ): { button: Phaser.GameObjects.Rectangle; label: Phaser.GameObjects.Text } {
    const button = this.add
      .rectangle(GAME_WIDTH / 2, y, 340, 76, color)
      .setStrokeStyle(3, 0xb59c6d)
      .setInteractive({ useHandCursor: true });
    const text = this.add
      .text(GAME_WIDTH / 2, y, label, {
        color: "#fff0cd",
        fontFamily: "system-ui, sans-serif",
        fontSize: scaledFontSize(20),
        fontStyle: "bold",
      })
      .setOrigin(0.5);
    button.on("pointerdown", action);
    return { button, label: text };
  }

  private async loadSummary(): Promise<void> {
    const loaded = await this.repository.load();
    this.state = loaded.state;
    this.statusLabel?.setText(
      this.state === null
        ? "ยังไม่มีเซฟ • เริ่มลูปใหม่ได้"
        : `LOOP ${this.state.meta.loopNumber} • EMBER ${this.state.meta.ember}\n${
            this.state.run?.status === "active"
              ? `DAY ${Math.floor(this.state.run.gameMinutes / 1440) + 1}`
              : "อยู่ระหว่างลูป"
          }`,
    );
  }

  private async continueGame(): Promise<void> {
    if (this.state?.run?.status === "active") {
      this.scene.start("world", { restoredState: this.state });
    } else {
      this.scene.start("memory");
    }
  }

  private async requestReset(): Promise<void> {
    if (!this.confirmReset) {
      this.confirmReset = true;
      this.resetLabel?.setText("CONFIRM RESET");
      this.statusLabel?.setText(
        "กด CONFIRM RESET อีกครั้งเพื่อลบความคืบหน้าทั้งหมด",
      );
      return;
    }
    this.statusLabel?.setText("กำลังล้างเซฟ…");
    try {
      await this.repository.reset();
      this.scene.start("memory");
    } catch {
      this.confirmReset = false;
      this.resetLabel?.setText("NEW GAME");
      this.statusLabel?.setText(
        "ล้างเซฟไม่สำเร็จ • ความคืบหน้าเดิมยังไม่ถูกลบ",
      );
    }
  }
}

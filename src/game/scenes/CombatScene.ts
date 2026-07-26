import Phaser from "phaser";
import { GAME_HEIGHT, GAME_WIDTH } from "../constants";
import {
  COMBAT_COLUMNS,
  COMBAT_ROWS,
  COMBAT_TILE_SIZE,
  TacticalCombat,
  type TacticalActionResult,
  type CombatResult,
  type EnemyId,
} from "../domain/tacticalCombat";
import type { GridCoordinate } from "../domain/grid";
import type { InventoryStack, ItemAmount } from "../domain/inventory";
import {
  calculateCombatConsumption,
  createTacticalLoadout,
  type TacticalLoadout,
} from "../domain/combatBridge";
import {
  loadPreferences,
  scaledFontSize,
  type GamePreferences,
} from "../infrastructure/preferences";

const GRID_X = (GAME_WIDTH - COMBAT_COLUMNS * COMBAT_TILE_SIZE) / 2;
const GRID_Y = 92;

export class CombatScene extends Phaser.Scene {
  private combat!: TacticalCombat;
  private playerMarker?: Phaser.GameObjects.Image;
  private enemyMarker?: Phaser.GameObjects.Image;
  private telegraphGraphics?: Phaser.GameObjects.Graphics;
  private summonMarkers: Phaser.GameObjects.Arc[] = [];
  private dungeonLoot: readonly ItemAmount[] = [];
  private fromDungeon = false;
  private venomousHeartActive = false;
  private relicIds: readonly string[] = [];
  private enemyId: EnemyId = "enemy.spider_matriarch";
  private forestThreatId?: string;
  private loadout: TacticalLoadout = {
    health: 100,
    weaponId: "item.sword",
    arrows: 0,
    bandages: 0,
    coatingCharges: 0,
    poisonCoatings: 0,
    sharpeningCharges: 0,
    sharpeningOils: 0,
    antidotes: 0,
  };
  private statusLabel?: Phaser.GameObjects.Text;
  private hudLabel?: Phaser.GameObjects.Text;
  private preferences: GamePreferences = loadPreferences();
  private displayedPlayerHealth = 100;
  private displayedEnemyHealth = 0;

  constructor() {
    super("combat");
  }

  init(data: {
    dungeonLoot?: readonly ItemAmount[];
    inventory?: readonly InventoryStack[];
    health?: number;
    equippedWeaponId?: TacticalLoadout["weaponId"];
    relicIds?: readonly string[];
    enemyId?: EnemyId;
    forestThreatId?: string;
    bossEnemyId?: EnemyId;
  }): void {
    this.fromDungeon = data.dungeonLoot !== undefined;
    this.relicIds = [...(data.relicIds ?? [])];
    this.venomousHeartActive =
      data.relicIds?.includes("relic.venomous_heart") ?? false;
    this.enemyId = this.fromDungeon
      ? (data.bossEnemyId ?? "enemy.spider_matriarch")
      : (data.enemyId ?? "enemy.wolf");
    this.forestThreatId = data.forestThreatId;
    this.dungeonLoot = data.dungeonLoot?.map((item) => ({ ...item })) ?? [];
    this.loadout = createTacticalLoadout(
      data.inventory ?? [],
      data.health ?? 100,
      data.equippedWeaponId,
    );
  }

  create(): void {
    this.preferences = loadPreferences();
    this.combat = this.createEncounter();
    this.displayedPlayerHealth = this.combat.snapshot.player.health;
    this.displayedEnemyHealth = this.combat.snapshot.enemy.health;
    this.add.rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2, GAME_WIDTH, GAME_HEIGHT, 0x101715);
    this.drawHud();
    this.drawGrid();
    this.drawActionBar();
    this.refresh();
  }

  private drawHud(): void {
    this.add.rectangle(GAME_WIDTH / 2, 44, GAME_WIDTH, 88, 0x0b1210);
    this.add.text(
      20,
      14,
      `TACTICAL • ${this.enemyId.replace("enemy.", "").toUpperCase()}`,
      {
      color: "#e8d9ac",
      fontFamily: "system-ui, sans-serif",
      fontSize: scaledFontSize(21),
      fontStyle: "bold",
      },
    );
    this.hudLabel = this.add.text(20, 49, "", {
      color: "#b7c8be",
      fontFamily: "system-ui, sans-serif",
      fontSize: scaledFontSize(14),
      lineSpacing: 2,
    });
  }

  private drawGrid(): void {
    const graphics = this.add.graphics();
    const state = this.combat.snapshot;
    for (let y = 0; y < COMBAT_ROWS; y += 1) {
      for (let x = 0; x < COMBAT_COLUMNS; x += 1) {
        const blocked = state.blocked.some(
          (coordinate) => coordinate.x === x && coordinate.y === y,
        );
        graphics
          .fillStyle(blocked ? 0x26302d : (x + y) % 2 === 0 ? 0x30443a : 0x293d34)
          .fillRect(
            GRID_X + x * COMBAT_TILE_SIZE,
            GRID_Y + y * COMBAT_TILE_SIZE,
            COMBAT_TILE_SIZE,
            COMBAT_TILE_SIZE,
          );
        graphics
          .lineStyle(2, 0x73857b, 0.45)
          .strokeRect(
            GRID_X + x * COMBAT_TILE_SIZE,
            GRID_Y + y * COMBAT_TILE_SIZE,
            COMBAT_TILE_SIZE,
            COMBAT_TILE_SIZE,
          );
        if (blocked) {
          graphics.fillStyle(0x6e7772).fillCircle(
            GRID_X + x * COMBAT_TILE_SIZE + COMBAT_TILE_SIZE / 2,
            GRID_Y + y * COMBAT_TILE_SIZE + COMBAT_TILE_SIZE / 2,
            15,
          );
        }
      }
    }

    const player = this.gridCenter(state.player.coordinate);
    this.playerMarker = this.add
      .image(player.x, player.y, "survivor")
      .setDisplaySize(62, 62);
    const enemy = this.gridCenter(state.enemy.coordinate);
    this.enemyMarker = this.add
      .image(
        enemy.x,
        enemy.y,
        this.enemyId === "enemy.wolf" ||
        this.enemyId === "enemy.boar" ||
        this.enemyId === "enemy.mire_stalker"
          ? "wolf"
          : this.enemyId === "enemy.spider" ||
              this.enemyId === "enemy.ember_wraith" ||
              this.enemyId === "enemy.bog_leech"
            ? "spider"
            : "matriarch",
      )
      .setDisplaySize(
        this.enemyId === "enemy.spider_matriarch" ||
          this.enemyId === "enemy.ash_wyrm" ||
          this.enemyId === "enemy.bog_colossus"
          ? 76
          : 64,
        this.enemyId === "enemy.spider_matriarch" ||
          this.enemyId === "enemy.ash_wyrm" ||
          this.enemyId === "enemy.bog_colossus"
          ? 76
          : 64,
      );
    this.telegraphGraphics = this.add.graphics();
    this.playerMarker.setDepth(2);
    this.enemyMarker.setDepth(2);

    this.input.on("pointerdown", (pointer: Phaser.Input.Pointer) => {
      if (
        pointer.x < GRID_X ||
        pointer.x >= GRID_X + COMBAT_COLUMNS * COMBAT_TILE_SIZE ||
        pointer.y < GRID_Y ||
        pointer.y >= GRID_Y + COMBAT_ROWS * COMBAT_TILE_SIZE
      ) {
        return;
      }
      const target = {
        x: Math.floor((pointer.x - GRID_X) / COMBAT_TILE_SIZE),
        y: Math.floor((pointer.y - GRID_Y) / COMBAT_TILE_SIZE),
      };
      this.handleResult(this.combat.move(target));
    });
  }

  private drawActionBar(): void {
    this.statusLabel = this.add.text(24, 650, "แตะช่องข้างเคียงเพื่อเดิน", {
      color: "#d5dfd8",
      fontFamily: "system-ui, sans-serif",
      fontSize: scaledFontSize(19),
    });
    const defenseAction =
      this.loadout.weaponId === "item.sword"
        ? { label: "GUARD", action: () => this.combat.guard() }
        : { label: "BANDAGE", action: () => this.combat.useBandage() };
    if (this.loadout.antidotes > 0) {
      const antidoteButton = this.add
        .rectangle(GAME_WIDTH / 2, 728, 220, 52, 0x315b52)
        .setStrokeStyle(2, 0x70a99a)
        .setInteractive({ useHandCursor: true });
      this.add
        .text(GAME_WIDTH / 2, 728, "MIRE ANTIDOTE", {
          color: "#d9fff3",
          fontFamily: "system-ui, sans-serif",
          fontSize: scaledFontSize(15),
          fontStyle: "bold",
        })
        .setOrigin(0.5);
      antidoteButton.on("pointerdown", () =>
        this.handleResult(this.combat.useAntidote(), "ANTIDOTE"),
      );
    }
    const actions = [
      { label: "ATTACK", x: 94, action: () => this.combat.attack() },
      { ...defenseAction, x: 270 },
      { label: "END TURN", x: 446, action: () => this.combat.endTurn() },
    ];
    for (const action of actions) {
      const button = this.add
        .rectangle(action.x, 820, 152, 76, 0x72572d)
        .setStrokeStyle(2, 0xb89455)
        .setInteractive({ useHandCursor: true });
      this.add
        .text(action.x, 820, action.label, {
          color: "#fff1cc",
          fontFamily: "system-ui, sans-serif",
          fontSize: scaledFontSize(17),
          fontStyle: "bold",
        })
        .setOrigin(0.5);
      button.on("pointerdown", () =>
        this.handleResult(action.action(), action.label),
      );
    }
    this.add
      .text(GAME_WIDTH / 2, 900, "MOVE: TAP GRID  •  2 AP PER TURN", {
        color: "#80958a",
        fontFamily: "system-ui, sans-serif",
        fontSize: scaledFontSize(15),
      })
      .setOrigin(0.5);
  }

  private handleResult(
    result: TacticalActionResult,
    actionLabel?: string,
  ): void {
    const state = this.combat.snapshot;
    const playerWasHit = state.player.health < this.displayedPlayerHealth;
    const enemyWasHit = state.enemy.health < this.displayedEnemyHealth;
    const turnHint =
      result.ok &&
      result.result === undefined &&
      state.phase === "player" &&
      state.player.ap === 0
        ? " • AP หมด กด END TURN"
        : "";
    this.statusLabel?.setText(`${result.message}${turnHint}`);
    this.refresh();
    if (playerWasHit) {
      this.flashDamage(this.playerMarker);
    }
    if (enemyWasHit) {
      if (actionLabel === "END TURN") {
        this.playEffectAt("poison-fx", state.enemy.coordinate, 82);
      }
      this.flashDamage(this.enemyMarker);
    }
    this.displayedPlayerHealth = state.player.health;
    this.displayedEnemyHealth = state.enemy.health;
    if (result.ok && actionLabel === "ATTACK") {
      this.playAttackEffect();
    }
    if (result.ok && result.result !== undefined) {
      if (result.result.outcome === "defeat") {
        this.scene.start("death", {
          combatResult: result.result,
          encounter: this.fromDungeon ? "cave-boss" : "forest",
        });
      } else if (this.fromDungeon) {
        this.scene.start("victory", {
          bossEnemyId:
            this.enemyId === "enemy.ash_wyrm"
              ? "enemy.ash_wyrm"
              : this.enemyId === "enemy.bog_colossus"
                ? "enemy.bog_colossus"
                : "enemy.spider_matriarch",
          combatResult: result.result,
          dungeonLoot: this.dungeonLoot,
          relicIds: this.relicIds,
          combatInventorySpent: calculateCombatConsumption(
            this.loadout,
            this.combat.snapshot.player,
          ),
        });
      } else {
        this.showVictorySummary(result.result);
      }
    }
  }

  private playAttackEffect(): void {
    this.playEffectAt(
      this.loadout.weaponId === "item.bow"
        ? "arrow-impact-fx"
        : "slash-fx",
      this.combat.snapshot.enemy.coordinate,
      86,
    );
  }

  private playEffectAt(
    texture: string,
    coordinate: GridCoordinate,
    size: number,
  ): void {
    const enemy = this.gridCenter(coordinate);
    const effect = this.add
      .image(enemy.x, enemy.y, texture)
      .setDisplaySize(size, size)
      .setDepth(8);
    if (this.preferences.reducedMotion) {
      effect.setAlpha(0.85);
      this.time.delayedCall(40, () => effect.destroy());
      return;
    }
    this.tweens.add({
      targets: effect,
      alpha: 0,
      scale: 1.35,
      duration: 180,
      onComplete: () => effect.destroy(),
    });
  }

  private flashDamage(marker?: Phaser.GameObjects.Image): void {
    if (marker === undefined || this.preferences.reducedMotion) {
      return;
    }
    marker.setAlpha(0.35);
    this.time.delayedCall(90, () => marker.setAlpha(1));
  }

  private showVictorySummary(combatResult: CombatResult): void {
    const spent = calculateCombatConsumption(
      this.loadout,
      this.combat.snapshot.player,
    );
    const overlay = this.add
      .rectangle(
        GAME_WIDTH / 2,
        GAME_HEIGHT / 2,
        GAME_WIDTH,
        GAME_HEIGHT,
        0x07100d,
        0.96,
      )
      .setDepth(20)
      .setInteractive();
    this.add
      .text(GAME_WIDTH / 2, 280, "ชนะการต่อสู้", {
        color: "#f0d7a0",
        fontFamily: "system-ui, sans-serif",
        fontSize: "38px",
        fontStyle: "bold",
      })
      .setOrigin(0.5)
      .setDepth(21);
    this.add
      .text(
        GAME_WIDTH / 2,
        390,
        `${this.enemyId.replace("enemy.", "").toUpperCase()} ถูกกำจัด\nเหลือ HP ${combatResult.remainingHealth}\nใช้เวลา ${combatResult.rounds} รอบ`,
        {
          align: "center",
          color: "#ced8d2",
          fontFamily: "system-ui, sans-serif",
          fontSize: "22px",
          lineSpacing: 12,
        },
      )
      .setOrigin(0.5)
      .setDepth(21);
    const returnButton = this.add
      .rectangle(GAME_WIDTH / 2, 650, 320, 82, 0x79552f)
      .setStrokeStyle(3, 0xc08d53)
      .setInteractive({ useHandCursor: true })
      .setDepth(21);
    this.add
      .text(GAME_WIDTH / 2, 650, "กลับไปแผนที่", {
        color: "#fff0cc",
        fontFamily: "system-ui, sans-serif",
        fontSize: "24px",
        fontStyle: "bold",
      })
      .setOrigin(0.5)
      .setDepth(22);
    returnButton.once("pointerup", () => {
      overlay.disableInteractive();
      returnButton.disableInteractive();
      this.scene.start("world", {
        combatResult,
        forestThreatId: this.forestThreatId,
        combatInventorySpent: spent,
      });
    });
  }

  private refresh(): void {
    const state = this.combat.snapshot;
    const player = this.gridCenter(state.player.coordinate);
    const enemy = this.gridCenter(state.enemy.coordinate);
    this.playerMarker?.setPosition(player.x, player.y);
    this.enemyMarker?.setPosition(enemy.x, enemy.y).setVisible(state.enemy.health > 0);
    this.telegraphGraphics?.clear();
    if (state.telegraph !== null) {
      const telegraphColor =
        state.telegraph.actionId === "flame-cone"
          ? 0xf06a32
          : state.telegraph.actionId === "miasma-slam"
            ? 0x7a9b54
            : 0xd45a72;
      this.telegraphGraphics?.fillStyle(telegraphColor, 0.48);
      for (const tile of state.telegraph.tiles) {
        this.telegraphGraphics?.fillRect(
          GRID_X + tile.x * COMBAT_TILE_SIZE + 3,
          GRID_Y + tile.y * COMBAT_TILE_SIZE + 3,
          COMBAT_TILE_SIZE - 6,
          COMBAT_TILE_SIZE - 6,
        );
      }
    }
    for (const marker of this.summonMarkers) {
      marker.destroy();
    }
    this.summonMarkers = state.summons.map((summon) => {
      const center = this.gridCenter(summon.coordinate);
      return this.add
        .circle(center.x, center.y, 12, 0x9b647f)
        .setStrokeStyle(2, 0xe1acc5)
        .setDepth(2);
    });
    this.hudLabel?.setText(
      `HP ${state.player.health} • AP ${state.player.ap}/2 • ${state.player.weaponId.replace("item.", "").toUpperCase()} • AMMO ${state.player.arrows} • ANT ${state.player.antidotes} • COAT ${state.player.coatingCharges} • SHARP ${state.player.sharpeningCharges}\n${state.enemy.id.replace("enemy.", "").toUpperCase()} ${state.enemy.health} • POISON ${state.enemy.poisonStacks} • BLEED ${state.enemy.bleedStacks}`,
    );
  }

  private gridCenter(coordinate: GridCoordinate): { x: number; y: number } {
    return {
      x: GRID_X + coordinate.x * COMBAT_TILE_SIZE + COMBAT_TILE_SIZE / 2,
      y: GRID_Y + coordinate.y * COMBAT_TILE_SIZE + COMBAT_TILE_SIZE / 2,
    };
  }

  private createEncounter(): TacticalCombat {
    const enemyHealth =
      this.enemyId === "enemy.spider_matriarch"
        ? 80
        : this.enemyId === "enemy.ash_wyrm"
          ? 92
        : this.enemyId === "enemy.bog_colossus"
          ? 88
        : this.enemyId === "enemy.boar"
          ? 42
        : this.enemyId === "enemy.ember_wraith"
          ? 34
        : this.enemyId === "enemy.mire_stalker"
          ? 46
        : this.enemyId === "enemy.bog_leech"
          ? 38
        : this.enemyId === "enemy.spider"
          ? 36
          : 30;
    return new TacticalCombat({
      player: {
        coordinate: { x: 3, y: 4 },
        health: this.loadout.health,
        maxHealth: 100,
        weaponId: this.loadout.weaponId,
        arrows: this.loadout.arrows,
        bandages: this.loadout.bandages,
        antidotes: this.loadout.antidotes,
        coatingCharges: this.loadout.coatingCharges,
        sharpeningCharges: this.loadout.sharpeningCharges,
      },
      enemy: {
        id: this.enemyId,
        coordinate: { x: 3, y: 1 },
        health: enemyHealth,
        maxHealth: enemyHealth,
        poisonStacks: 0,
        bleedStacks: 0,
      },
      maxEnemyPoisonStacks: this.venomousHeartActive ? 5 : 3,
      healingReceivedMultiplier: this.venomousHeartActive ? 0.75 : 1,
    });
  }
}

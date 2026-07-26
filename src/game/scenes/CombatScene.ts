import Phaser from "phaser";
import { GAME_HEIGHT, GAME_WIDTH } from "../constants";
import {
  COMBAT_COLUMNS,
  COMBAT_ROWS,
  COMBAT_TILE_SIZE,
  TacticalCombat,
  type TacticalActionResult,
  type EnemyId,
} from "../domain/tacticalCombat";
import type { GridCoordinate } from "../domain/grid";
import type { InventoryStack, ItemAmount } from "../domain/inventory";
import {
  calculateCombatConsumption,
  createTacticalLoadout,
  type TacticalLoadout,
} from "../domain/combatBridge";

const GRID_X = (GAME_WIDTH - COMBAT_COLUMNS * COMBAT_TILE_SIZE) / 2;
const GRID_Y = 92;

export class CombatScene extends Phaser.Scene {
  private combat!: TacticalCombat;
  private playerMarker?: Phaser.GameObjects.Arc;
  private enemyMarker?: Phaser.GameObjects.Arc;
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
  };
  private statusLabel?: Phaser.GameObjects.Text;
  private hudLabel?: Phaser.GameObjects.Text;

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
  }): void {
    this.fromDungeon = data.dungeonLoot !== undefined;
    this.relicIds = [...(data.relicIds ?? [])];
    this.venomousHeartActive =
      data.relicIds?.includes("relic.venomous_heart") ?? false;
    this.enemyId = this.fromDungeon
      ? "enemy.spider_matriarch"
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
    this.combat = this.createEncounter();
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
      fontSize: "21px",
      fontStyle: "bold",
      },
    );
    this.hudLabel = this.add.text(20, 49, "", {
      color: "#b7c8be",
      fontFamily: "system-ui, sans-serif",
      fontSize: "14px",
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
      .circle(player.x, player.y, 20, 0xe8b85e)
      .setStrokeStyle(4, 0xffe1a1);
    const enemy = this.gridCenter(state.enemy.coordinate);
    this.enemyMarker = this.add
      .circle(enemy.x, enemy.y, 24, 0x783a70)
      .setStrokeStyle(4, 0xe09bd7);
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
      fontSize: "19px",
    });
    const defenseAction =
      this.loadout.weaponId === "item.sword"
        ? { label: "GUARD", action: () => this.combat.guard() }
        : { label: "BANDAGE", action: () => this.combat.useBandage() };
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
          fontSize: "17px",
          fontStyle: "bold",
        })
        .setOrigin(0.5);
      button.on("pointerdown", () => this.handleResult(action.action()));
    }
    this.add
      .text(GAME_WIDTH / 2, 900, "MOVE: TAP GRID  •  2 AP PER TURN", {
        color: "#80958a",
        fontFamily: "system-ui, sans-serif",
        fontSize: "15px",
      })
      .setOrigin(0.5);
  }

  private handleResult(result: TacticalActionResult): void {
    this.statusLabel?.setText(result.message);
    this.refresh();
    if (result.ok && result.result !== undefined) {
      this.time.delayedCall(550, () => {
        if (result.result?.outcome === "defeat") {
          this.scene.start("death", {
            combatResult: result.result,
            encounter: this.fromDungeon ? "cave-boss" : "forest",
          });
        } else if (this.fromDungeon) {
          this.scene.start("victory", {
            combatResult: result.result,
            dungeonLoot: this.dungeonLoot,
            relicIds: this.relicIds,
            combatInventorySpent: calculateCombatConsumption(
              this.loadout,
              this.combat.snapshot.player,
            ),
          });
        } else {
          this.scene.start("world", {
            combatResult: result.result,
            forestThreatId: this.forestThreatId,
            combatInventorySpent: calculateCombatConsumption(
              this.loadout,
              this.combat.snapshot.player,
            ),
          });
        }
      });
    }
  }

  private refresh(): void {
    const state = this.combat.snapshot;
    const player = this.gridCenter(state.player.coordinate);
    const enemy = this.gridCenter(state.enemy.coordinate);
    this.playerMarker?.setPosition(player.x, player.y);
    this.enemyMarker?.setPosition(enemy.x, enemy.y).setVisible(state.enemy.health > 0);
    this.telegraphGraphics?.clear();
    if (state.telegraph !== null) {
      this.telegraphGraphics?.fillStyle(0xd45a32, 0.48);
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
      `HP ${state.player.health} • AP ${state.player.ap}/2 • ${state.player.weaponId.replace("item.", "").toUpperCase()} • AMMO ${state.player.arrows} • COAT ${state.player.coatingCharges}\n${state.enemy.id.replace("enemy.", "").toUpperCase()} ${state.enemy.health} • POISON ${state.enemy.poisonStacks}`,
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
        coatingCharges: this.loadout.coatingCharges,
      },
      enemy: {
        id: this.enemyId,
        coordinate: { x: 3, y: 1 },
        health: enemyHealth,
        maxHealth: enemyHealth,
        poisonStacks: 0,
      },
      maxEnemyPoisonStacks: this.venomousHeartActive ? 5 : 3,
      healingReceivedMultiplier: this.venomousHeartActive ? 0.75 : 1,
    });
  }
}

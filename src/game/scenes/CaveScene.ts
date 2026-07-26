import Phaser from "phaser";
import { GAME_HEIGHT, GAME_WIDTH } from "../constants";
import { itemRegistry } from "../data/itemRegistry";
import {
  MiniCaveController,
  caveVariantForSeed,
  relicForCaveVariant,
  type CaveVariantId,
  type DungeonActionResult,
  type DungeonSupply,
} from "../domain/dungeon";
import { Inventory, type InventoryStack } from "../domain/inventory";
import type { WeaponId } from "../domain/combat";
import { relicById } from "../domain/relics";

interface CaveSceneData {
  inventory?: readonly InventoryStack[];
  supply?: DungeonSupply;
  equippedWeaponId?: WeaponId;
  relicIds?: readonly string[];
  caveSeed?: string;
  caveVariantId?: CaveVariantId;
  routeEntryReward?: readonly import("../domain/inventory").ItemAmount[];
  routeReason?: string;
}

export class CaveScene extends Phaser.Scene {
  private inventory = new Inventory(itemRegistry);
  private cave = new MiniCaveController(this.inventory);
  private supply: DungeonSupply = {
    health: 100,
    nourishment: 100,
    arrows: 0,
    bandages: 0,
    antidotes: 0,
  };
  private equippedWeaponId: WeaponId = "item.sword";
  private relicIds: string[] = [];
  private routeReason = "seeded-trail";
  private titleLabel?: Phaser.GameObjects.Text;
  private descriptionLabel?: Phaser.GameObjects.Text;
  private summaryLabel?: Phaser.GameObjects.Text;
  private primaryLabel?: Phaser.GameObjects.Text;
  private secondaryLabel?: Phaser.GameObjects.Text;
  private primaryAction: () => void = () => undefined;
  private secondaryAction: () => void = () => undefined;

  constructor() {
    super("cave");
  }

  init(data: CaveSceneData): void {
    this.inventory = new Inventory(itemRegistry);
    for (const stack of data.inventory ?? []) {
      this.inventory.add(stack.itemId, stack.amount);
    }
    this.cave = new MiniCaveController(
      this.inventory,
      data.caveVariantId ?? caveVariantForSeed(data.caveSeed ?? "default-cave"),
      data.routeEntryReward ?? [],
    );
    this.supply = data.supply ?? this.supply;
    this.equippedWeaponId = data.equippedWeaponId ?? "item.sword";
    this.relicIds = [...(data.relicIds ?? [])];
    this.routeReason = data.routeReason ?? "seeded-trail";
  }

  create(): void {
    this.add.rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2, GAME_WIDTH, GAME_HEIGHT, 0x121414);
    this.add.text(
      24,
      28,
      this.cave.variantId === "cave.ashen_hollow"
        ? "ASHEN HOLLOW"
        : this.cave.variantId === "cave.drowned_vault"
          ? "DROWNED VAULT"
          : "SPIDER NEST",
      {
      color: "#e8d9ac",
      fontFamily: "system-ui, sans-serif",
      fontSize: "28px",
      fontStyle: "bold",
      },
    );
    this.add.text(
      24,
      68,
      `PATH: ${this.routeReason.replaceAll("-", " ").toUpperCase()} • เสี่ยงไปต่อ หรือกลับ`,
      {
      color: "#98aaa1",
      fontFamily: "system-ui, sans-serif",
      fontSize: "17px",
      },
    );

    for (let index = 0; index < 5; index += 1) {
      this.add
        .circle(70 + index * 100, 130, 17, 0x35463f)
        .setStrokeStyle(3, 0x789086);
      if (index < 4) {
        this.add.rectangle(120 + index * 100, 130, 66, 4, 0x52665d);
      }
    }
    this.titleLabel = this.add.text(32, 196, "", {
      color: "#f0d7a0",
      fontFamily: "system-ui, sans-serif",
      fontSize: "30px",
      fontStyle: "bold",
    });
    this.descriptionLabel = this.add.text(32, 246, "", {
      color: "#ced8d2",
      fontFamily: "system-ui, sans-serif",
      fontSize: "20px",
      wordWrap: { width: 476 },
      lineSpacing: 8,
    });
    this.summaryLabel = this.add.text(32, 360, "", {
      color: "#e8b58c",
      fontFamily: "system-ui, sans-serif",
      fontSize: "18px",
      wordWrap: { width: 476 },
      lineSpacing: 7,
    });

    const primary = this.add
      .rectangle(390, 760, 244, 76, 0x79552f)
      .setStrokeStyle(2, 0xc08d53)
      .setInteractive({ useHandCursor: true });
    this.primaryLabel = this.add
      .text(390, 760, "", {
        color: "#fff0cc",
        fontFamily: "system-ui, sans-serif",
        fontSize: "19px",
        fontStyle: "bold",
      })
      .setOrigin(0.5);
    primary.on("pointerdown", () => this.primaryAction());

    const secondary = this.add
      .rectangle(126, 760, 212, 76, 0x26342f)
      .setStrokeStyle(2, 0x667b71)
      .setInteractive({ useHandCursor: true });
    this.secondaryLabel = this.add
      .text(126, 760, "", {
        color: "#ced8d2",
        fontFamily: "system-ui, sans-serif",
        fontSize: "18px",
      })
      .setOrigin(0.5);
    secondary.on("pointerdown", () => this.secondaryAction());
    this.renderRoom();
  }

  private renderRoom(message?: string): void {
    const room = this.cave.currentRoom;
    this.titleLabel?.setText(room.title);
    this.descriptionLabel?.setText(room.description);
    this.summaryLabel?.setText(message ?? "");
    this.secondaryLabel?.setText("");
    this.secondaryAction = () => undefined;

    if (room.type === "entrance") {
      this.primaryLabel?.setText("เข้าไปในถ้ำ");
      this.primaryAction = () => this.handle(this.cave.advance());
    } else if (room.type === "spider") {
      this.primaryLabel?.setText(`ฝ่า ${this.cave.encounterName.toUpperCase()}`);
      this.primaryAction = () => this.handle(this.cave.advance());
    } else if (room.type === "optional-reward") {
      this.primaryLabel?.setText("เสี่ยงเอาของ");
      this.primaryAction = () => this.takeOptionalReward();
      this.secondaryLabel?.setText("ข้ามไป");
      this.secondaryAction = () => this.handle(this.cave.advance());
    } else if (room.type === "threshold") {
      const risk = this.cave.riskSummary({
        ...this.supply,
        arrows: this.inventory.quantity("item.arrow"),
        bandages: this.inventory.quantity("item.bandage"),
        antidotes: this.inventory.quantity("item.mire_antidote"),
      });
      this.summaryLabel?.setText(
        `RISK: ${risk.risk.toUpperCase()}\n${risk.headline}\nCOUNTER: ${risk.countermeasure}\n${
          risk.warnings.join(" • ") || "Supply พร้อม"
        }\nLoot: ${risk.currentLoot.map((item) => `${item.itemId.replace("item.", "")} ×${item.amount}`).join(", ")}`,
      );
      this.primaryLabel?.setText("เสี่ยงสู้บอส");
      this.primaryAction = () => {
        const result = this.cave.choosePush();
        if (result.ok) {
          this.scene.start("combat", {
            dungeonLoot: this.cave.lootGained,
            inventory: this.inventory.snapshot(),
            health: this.supply.health,
            equippedWeaponId: this.equippedWeaponId,
            relicIds: this.relicIds,
            bossEnemyId: risk.bossEnemyId,
          });
        }
      };
      this.secondaryLabel?.setText("กลับพร้อมของ");
      this.secondaryAction = () => {
        const result = this.cave.chooseReturn();
        if (result.ok && result.result !== undefined) {
          this.scene.start("world", {
            dungeonResult: result.result,
            dungeonRelicIds: this.relicIds,
          });
        }
      };
    }
  }

  private handle(result: DungeonActionResult): void {
    this.renderRoom(result.message);
  }

  private takeOptionalReward(): void {
    const result = this.cave.takeOptionalReward();
    const caveRelicId = relicForCaveVariant(this.cave.variantId);
    if (
      result.ok &&
      !this.relicIds.includes(caveRelicId)
    ) {
      this.relicIds.push(caveRelicId);
      const relic = relicById(caveRelicId);
      this.renderRoom(
        `${result.message}\nพบ ${relic.name} • ${relic.description}`,
      );
      return;
    }
    this.handle(result);
  }
}

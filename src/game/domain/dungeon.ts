import type { Inventory, ItemAmount } from "./inventory";
import type { EnemyId } from "./tacticalCombat";
import type { RelicId } from "./relics";

export type CaveVariantId =
  | "cave.spider_nest"
  | "cave.ashen_hollow"
  | "cave.drowned_vault";

export type DungeonRoomType =
  | "entrance"
  | "spider"
  | "optional-reward"
  | "threshold"
  | "boss";

export interface DungeonRoom {
  id: string;
  type: DungeonRoomType;
  title: string;
  description: string;
}

export interface DungeonSupply {
  health: number;
  nourishment: number;
  arrows: number;
  bandages: number;
  antidotes?: number;
}

export interface DungeonRiskSummary {
  risk: "low" | "high" | "extreme";
  headline: string;
  warnings: string[];
  bossName: "Spider Matriarch" | "Ash Wyrm" | "Bog Colossus";
  bossEnemyId: Extract<
    EnemyId,
    "enemy.spider_matriarch" | "enemy.ash_wyrm" | "enemy.bog_colossus"
  >;
  countermeasure: string;
  currentLoot: readonly ItemAmount[];
}

export interface DungeonResult {
  outcome: "returned" | "boss-ready" | "victory" | "defeat";
  lootKept: readonly ItemAmount[];
  roomCount: number;
}

export type DungeonActionResult =
  | { ok: true; message: string; result?: DungeonResult }
  | {
      ok: false;
      reason: "wrong-room" | "capacity" | "already-resolved";
      message: string;
    };

export const MINI_CAVE_ROOMS: readonly DungeonRoom[] = [
  {
    id: "cave.entrance",
    type: "entrance",
    title: "ปากถ้ำ",
    description: "อากาศเย็นและมีรอยใยแมงมุมสดใหม่",
  },
  {
    id: "cave.spider_room",
    type: "spider",
    title: "รังแมงมุม",
    description: "Spider เฝ้าต่อมพิษที่ยังใช้ได้",
  },
  {
    id: "cave.venom_cache",
    type: "optional-reward",
    title: "ห้องเก็บสมุนไพร",
    description: "ของมีค่าอยู่หลังใยหนา จะเอาหรือข้ามไป",
  },
  {
    id: "cave.threshold",
    type: "threshold",
    title: "ประตูรังราชินี",
    description: "เสียงขนาดใหญ่ขยับอยู่หลังผนังใย",
  },
  {
    id: "cave.matriarch",
    type: "boss",
    title: "Spider Matriarch",
    description: "ไม่มีทางกลับเมื่อเริ่มการต่อสู้",
  },
];

export const ASHEN_CAVE_ROOMS: readonly DungeonRoom[] = [
  {
    id: "cave.ashen_entrance",
    type: "entrance",
    title: "Ashen Hollow",
    description: "ลมหายใจร้อนลอดออกมาจากรอยแยกใต้รากไม้ไหม้",
  },
  {
    id: "cave.wraith_gallery",
    type: "spider",
    title: "Wraith Gallery",
    description: "เงาไฟวนเฝ้าเศษเสบียงของผู้สำรวจรุ่นก่อน",
  },
  {
    id: "cave.ember_cache",
    type: "optional-reward",
    title: "Ember Cache",
    description: "หีบที่ร้อนจัดอาจมีของดี หรือทำให้เสบียงเสียหาย",
  },
  {
    id: "cave.wyrm_threshold",
    type: "threshold",
    title: "Scorched Gate",
    description: "เสียงเกล็ดขนาดใหญ่ครูดหินอยู่หลังประตู",
  },
  {
    id: "cave.ash_wyrm",
    type: "boss",
    title: "Ash Wyrm",
    description: "เปลวไฟกวาดพื้นที่แรงกว่า Venom Cone และไม่มีลูกสมุน",
  },
];

export const DROWNED_VAULT_ROOMS: readonly DungeonRoom[] = [
  {
    id: "cave.drowned_entrance",
    type: "entrance",
    title: "Drowned Vault",
    description: "Black water rises around a staircase cut into the mire.",
  },
  {
    id: "cave.leech_channel",
    type: "spider",
    title: "Leech Channel",
    description: "Bog leeches guard the only dry path through the vault.",
  },
  {
    id: "cave.apothecary_cache",
    type: "optional-reward",
    title: "Drowned Apothecary",
    description: "A sealed medicine case rests beneath the poisoned water.",
  },
  {
    id: "cave.floodgate",
    type: "threshold",
    title: "Ancient Floodgate",
    description: "Something enormous moves beyond the rusted gate.",
  },
  {
    id: "cave.drowned_lair",
    type: "boss",
    title: "Drowned Lair",
    description: "There is no return after the floodgate opens.",
  },
];

export function caveVariantForSeed(seed: string): CaveVariantId {
  let hash = 0;
  for (let index = 0; index < seed.length; index += 1) {
    hash = (Math.imul(hash, 33) ^ seed.charCodeAt(index)) | 0;
  }
  return Math.abs(hash) % 2 === 0
    ? "cave.spider_nest"
    : "cave.ashen_hollow";
}

export function relicForCaveVariant(
  variantId: CaveVariantId,
): RelicId {
  return variantId === "cave.ashen_hollow"
    ? "relic.ember_keeper"
    : variantId === "cave.drowned_vault"
      ? "relic.ancient_compass"
      : "relic.venomous_heart";
}

export class MiniCaveController {
  private roomIndex = 0;
  private resolved = false;
  private readonly loot = new Map<string, number>();

  private readonly rooms: readonly DungeonRoom[];
  readonly variantId: CaveVariantId;
  private entryRewardClaimed = false;

  constructor(
    private readonly inventory: Inventory,
    variantId: CaveVariantId = "cave.spider_nest",
    private readonly entryReward: readonly ItemAmount[] = [],
  ) {
    this.variantId = variantId;
    this.rooms =
      variantId === "cave.ashen_hollow"
        ? ASHEN_CAVE_ROOMS
        : variantId === "cave.drowned_vault"
          ? DROWNED_VAULT_ROOMS
          : MINI_CAVE_ROOMS;
  }

  get bossEnemyId(): DungeonRiskSummary["bossEnemyId"] {
    return this.variantId === "cave.ashen_hollow"
      ? "enemy.ash_wyrm"
      : this.variantId === "cave.drowned_vault"
        ? "enemy.bog_colossus"
        : "enemy.spider_matriarch";
  }

  get bossName(): DungeonRiskSummary["bossName"] {
    return this.variantId === "cave.ashen_hollow"
      ? "Ash Wyrm"
      : this.variantId === "cave.drowned_vault"
        ? "Bog Colossus"
        : "Spider Matriarch";
  }

  get encounterName(): string {
    return this.variantId === "cave.ashen_hollow"
      ? "Wraith Gallery"
      : this.variantId === "cave.drowned_vault"
        ? "Leech Channel"
        : "Spider Brood";
  }

  get currentRoom(): Readonly<DungeonRoom> {
    return this.rooms[this.roomIndex]!;
  }

  get lootGained(): readonly ItemAmount[] {
    return [...this.loot.entries()].map(([itemId, amount]) => ({ itemId, amount }));
  }

  advance(): DungeonActionResult {
    if (this.resolved) {
      return this.alreadyResolved();
    }
    if (this.currentRoom.type === "entrance") {
      if (!this.entryRewardClaimed && this.entryReward.length > 0) {
        const reward = this.award(this.entryReward);
        if (!reward.ok) return reward;
        this.entryRewardClaimed = true;
      }
      this.roomIndex = 1;
      return { ok: true, message: `เข้าสู่ ${this.encounterName}` };
    }
    if (this.currentRoom.type === "spider") {
      const reward = this.award(
        this.variantId === "cave.ashen_hollow"
          ? [{ itemId: "item.herb", amount: 2 }]
          : this.variantId === "cave.drowned_vault"
            ? [{ itemId: "item.blackwater_moss", amount: 2 }]
            : [{ itemId: "item.venom_gland", amount: 1 }],
      );
      if (!reward.ok) {
        return reward;
      }
      this.roomIndex = 2;
      return {
        ok: true,
        message:
          this.variantId === "cave.ashen_hollow"
            ? "ฝ่า Wraith Gallery • ได้ Herb ×2"
            : this.variantId === "cave.drowned_vault"
              ? "ฝ่า Leech Channel • ได้ Blackwater Moss ×2"
              : "กำจัด Spider Brood • ได้ Venom Gland ×1",
      };
    }
    if (this.currentRoom.type === "optional-reward") {
      this.roomIndex = 3;
      return { ok: true, message: "ข้ามของรางวัลและไปยังประตูบอส" };
    }
    return { ok: false, reason: "wrong-room", message: "ต้องตัดสินใจก่อน" };
  }

  takeOptionalReward(): DungeonActionResult {
    if (this.currentRoom.type !== "optional-reward" || this.resolved) {
      return { ok: false, reason: "wrong-room", message: "ไม่มีของรางวัลในห้องนี้" };
    }
    const reward = this.award(
      this.variantId === "cave.ashen_hollow"
        ? [
            { itemId: "item.bandage", amount: 1 },
            { itemId: "item.stone", amount: 3 },
          ]
        : this.variantId === "cave.drowned_vault"
          ? [
              { itemId: "item.mire_antidote", amount: 1 },
              { itemId: "item.bandage", amount: 1 },
            ]
        : [
            { itemId: "item.herb", amount: 2 },
            { itemId: "item.arrow", amount: 5 },
          ],
    );
    if (!reward.ok) {
      return reward;
    }
    this.roomIndex = 3;
    return {
      ok: true,
      message:
        this.variantId === "cave.ashen_hollow"
          ? "เปิด Ember Cache • ได้ Bandage ×1 และ Stone ×3"
          : this.variantId === "cave.drowned_vault"
            ? "กู้ Drowned Apothecary • ได้ Mire Antidote ×1 และ Bandage ×1"
            : "ค้น Venom Cache • ได้ Herb ×2 และ Arrow ×5",
    };
  }

  riskSummary(supply: DungeonSupply): DungeonRiskSummary {
    if (this.currentRoom.type !== "threshold") {
      throw new Error("Risk summary is only available before the boss");
    }
    const warnings: string[] = [];
    if (supply.health < 50) warnings.push("HP ต่ำกว่า 50");
    if (supply.nourishment < 25) warnings.push("อาหารอยู่ระดับ Weak หรือต่ำกว่า");
    if (supply.arrows < 5) warnings.push("Arrow เหลือน้อย");
    if (this.variantId === "cave.ashen_hollow") {
      if (supply.bandages < 2) {
        warnings.push("Flame Cone รุนแรง • แนะนำ Bandage ×2");
      }
    } else if ((supply.antidotes ?? 0) < 1) {
      warnings.push(
        this.variantId === "cave.drowned_vault"
          ? "Miasma Slam • แนะนำ Mire Antidote"
          : "Venom Cone • แนะนำ Mire Antidote",
      );
    }
    if (supply.bandages < 1) warnings.push("ไม่มี Bandage");
    const risk =
      warnings.length >= 3 ? "extreme" : warnings.length >= 1 ? "high" : "low";
    return {
      risk,
      headline:
        risk === "low"
          ? "พร้อมเสี่ยง แต่ชัยชนะยังไม่แน่นอน"
          : risk === "high"
            ? "Supply เริ่มตึง การกลับตอนนี้รักษาของทั้งหมด"
            : "เสี่ยงตายสูงมาก ควรกลับพร้อมของที่มี",
      warnings,
      bossName: this.bossName,
      bossEnemyId: this.bossEnemyId,
      countermeasure:
        this.variantId === "cave.ashen_hollow"
          ? "Guard Flame Cone • Bandage ×2"
          : this.variantId === "cave.drowned_vault"
            ? "หลบ Miasma Slam • Mire Antidote ×1"
            : "หลบ Venom Cone • Mire Antidote ×1",
      currentLoot: this.lootGained,
    };
  }

  chooseReturn(): DungeonActionResult {
    if (this.currentRoom.type !== "threshold" || this.resolved) {
      return { ok: false, reason: "wrong-room", message: "ยังกลับจากจุดนี้ไม่ได้" };
    }
    this.resolved = true;
    return {
      ok: true,
      message: "กลับจากถ้ำพร้อมของที่เก็บได้",
      result: this.result("returned"),
    };
  }

  choosePush(): DungeonActionResult {
    if (this.currentRoom.type !== "threshold" || this.resolved) {
      return { ok: false, reason: "wrong-room", message: "ยังไปต่อไม่ได้" };
    }
    this.roomIndex = 4;
    return {
      ok: true,
      message: `เปิดทางสู่ ${this.bossName}`,
      result: this.result("boss-ready"),
    };
  }

  resolveBoss(victory: boolean): DungeonActionResult {
    if (this.currentRoom.type !== "boss" || this.resolved) {
      return { ok: false, reason: "wrong-room", message: "ยังไม่ถึงห้องบอส" };
    }
    this.resolved = true;
    return {
      ok: true,
      message: victory
        ? `พิชิต ${this.bossName}`
        : `พ่ายแพ้ต่อ ${this.bossName}`,
      result: this.result(victory ? "victory" : "defeat"),
    };
  }

  private award(items: readonly ItemAmount[]): DungeonActionResult {
    const transaction = this.inventory.transact([], items);
    if (!transaction.ok) {
      return { ok: false, reason: "capacity", message: "กระเป๋าไม่มีพื้นที่รับของ" };
    }
    for (const item of items) {
      this.loot.set(item.itemId, (this.loot.get(item.itemId) ?? 0) + item.amount);
    }
    return { ok: true, message: "รับของรางวัล" };
  }

  private result(outcome: DungeonResult["outcome"]): DungeonResult {
    return {
      outcome,
      lootKept: this.lootGained,
      roomCount: this.rooms.length,
    };
  }

  private alreadyResolved(): DungeonActionResult {
    return {
      ok: false,
      reason: "already-resolved",
      message: "การสำรวจถ้ำจบแล้ว",
    };
  }
}

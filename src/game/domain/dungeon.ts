import type { Inventory, ItemAmount } from "./inventory";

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
}

export interface DungeonRiskSummary {
  risk: "low" | "high" | "extreme";
  headline: string;
  warnings: string[];
  bossName: "Spider Matriarch";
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

export class MiniCaveController {
  private roomIndex = 0;
  private resolved = false;
  private readonly loot = new Map<string, number>();

  constructor(private readonly inventory: Inventory) {}

  get currentRoom(): Readonly<DungeonRoom> {
    return MINI_CAVE_ROOMS[this.roomIndex]!;
  }

  get lootGained(): readonly ItemAmount[] {
    return [...this.loot.entries()].map(([itemId, amount]) => ({ itemId, amount }));
  }

  advance(): DungeonActionResult {
    if (this.resolved) {
      return this.alreadyResolved();
    }
    if (this.currentRoom.type === "entrance") {
      this.roomIndex = 1;
      return { ok: true, message: "เข้าสู่รังแมงมุม" };
    }
    if (this.currentRoom.type === "spider") {
      const reward = this.award([{ itemId: "item.venom_gland", amount: 1 }]);
      if (!reward.ok) {
        return reward;
      }
      this.roomIndex = 2;
      return { ok: true, message: "กำจัด Spider • ได้ Venom Gland ×1" };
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
    const reward = this.award([
      { itemId: "item.herb", amount: 2 },
      { itemId: "item.arrow", amount: 5 },
    ]);
    if (!reward.ok) {
      return reward;
    }
    this.roomIndex = 3;
    return { ok: true, message: "ได้ Herb ×2 และ Arrow ×5" };
  }

  riskSummary(supply: DungeonSupply): DungeonRiskSummary {
    if (this.currentRoom.type !== "threshold") {
      throw new Error("Risk summary is only available before the boss");
    }
    const warnings: string[] = [];
    if (supply.health < 50) warnings.push("HP ต่ำกว่า 50");
    if (supply.nourishment < 25) warnings.push("อาหารอยู่ระดับ Weak หรือต่ำกว่า");
    if (supply.arrows < 5) warnings.push("Arrow เหลือน้อย");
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
      bossName: "Spider Matriarch",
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
      message: "เปิดประตูรัง Spider Matriarch",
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
      message: victory ? "พิชิต Spider Matriarch" : "พ่ายแพ้ในรังราชินี",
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
      roomCount: MINI_CAVE_ROOMS.length,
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

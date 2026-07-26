import {
  BASIC_ATTACK_COST_AP,
  ITEM_COST_AP,
  MOVE_COST_AP,
  PLAYER_ACTIONS_PER_TURN,
} from "../constants";
import type { WeaponId } from "./combat";
import type { GridCoordinate } from "./grid";
import { isSameCoordinate, manhattanDistance } from "./resources";

export const COMBAT_COLUMNS = 7;
export const COMBAT_ROWS = 8;
export const COMBAT_TILE_SIZE = 67;

export type CombatPhase = "player" | "enemy" | "resolved";
export type EnemyId =
  | "enemy.wolf"
  | "enemy.spider"
  | "enemy.boar"
  | "enemy.ember_wraith"
  | "enemy.mire_stalker"
  | "enemy.bog_leech"
  | "enemy.bog_colossus"
  | "enemy.ash_wyrm"
  | "enemy.spider_matriarch";

export interface TelegraphState {
  actionId: "venom-cone" | "flame-cone" | "miasma-slam";
  tiles: GridCoordinate[];
  createdRound: number;
}

export interface SummonedEnemy {
  id: string;
  coordinate: GridCoordinate;
  health: number;
}

export interface TacticalCombatState {
  player: {
    coordinate: GridCoordinate;
    health: number;
    maxHealth: number;
    ap: number;
    weaponId: WeaponId;
    arrows: number;
    bandages: number;
    antidotes: number;
    coatingCharges: number;
    sharpeningCharges: number;
    poisonStacks: number;
    guarding: boolean;
  };
  enemy: {
    id: EnemyId;
    coordinate: GridCoordinate;
    health: number;
    maxHealth: number;
    poisonStacks: number;
    bleedStacks: number;
  };
  blocked: GridCoordinate[];
  telegraph: TelegraphState | null;
  summons: SummonedEnemy[];
  phase: CombatPhase;
  round: number;
}

export interface TacticalCombatInitialState {
  player?: Partial<TacticalCombatState["player"]>;
  enemy?: Partial<TacticalCombatState["enemy"]>;
  blocked?: GridCoordinate[];
  telegraph?: TelegraphState | null;
  summons?: SummonedEnemy[];
  phase?: CombatPhase;
  round?: number;
  maxEnemyPoisonStacks?: 3 | 5;
  healingReceivedMultiplier?: number;
}

export interface CombatResult {
  outcome: "victory" | "defeat";
  remainingHealth: number;
  rounds: number;
  causeOfDefeatId?: string;
}

export type TacticalActionResult =
  | { ok: true; message: string; result?: CombatResult }
  | {
      ok: false;
      reason:
        | "wrong-phase"
        | "no-ap"
        | "invalid-tile"
        | "occupied"
        | "out-of-range"
        | "blocked-line-of-sight"
        | "no-ammo"
        | "no-item"
        | "wrong-weapon";
      message: string;
    };

export class TacticalCombat {
  private state: TacticalCombatState;
  private result: CombatResult | null = null;
  private readonly maxEnemyPoisonStacks: 3 | 5;
  private readonly healingReceivedMultiplier: number;

  constructor(initialState?: TacticalCombatInitialState) {
    this.maxEnemyPoisonStacks = initialState?.maxEnemyPoisonStacks ?? 3;
    this.healingReceivedMultiplier =
      initialState?.healingReceivedMultiplier ?? 1;
    this.state = {
      player: {
        coordinate: { x: 3, y: 6 },
        health: 100,
        maxHealth: 100,
        ap: PLAYER_ACTIONS_PER_TURN,
        weaponId: "item.sword",
        arrows: 5,
        bandages: 1,
        antidotes: 0,
        coatingCharges: 0,
        sharpeningCharges: 0,
        poisonStacks: 0,
        guarding: false,
        ...initialState?.player,
      },
      enemy: {
        id: "enemy.wolf",
        coordinate: { x: 3, y: 1 },
        health: 30,
        maxHealth: 30,
        poisonStacks: 0,
        bleedStacks: 0,
        ...initialState?.enemy,
      },
      blocked: initialState?.blocked?.map((coordinate) => ({ ...coordinate })) ?? [
        { x: 1, y: 3 },
        { x: 5, y: 4 },
      ],
      telegraph:
        initialState?.telegraph === undefined
          ? null
          : initialState.telegraph === null
            ? null
            : structuredClone(initialState.telegraph),
      summons: initialState?.summons?.map((summon) => ({
        ...summon,
        coordinate: { ...summon.coordinate },
      })) ?? [],
      phase: initialState?.phase ?? "player",
      round: initialState?.round ?? 1,
    };
  }

  get snapshot(): Readonly<TacticalCombatState> {
    return structuredClone(this.state);
  }

  get combatResult(): Readonly<CombatResult> | null {
    return this.result === null ? null : { ...this.result };
  }

  move(target: GridCoordinate): TacticalActionResult {
    const unavailable = this.requirePlayerAction(MOVE_COST_AP);
    if (unavailable !== null) {
      return unavailable;
    }
    if (!isInsideCombatGrid(target) || this.isBlocked(target)) {
      return { ok: false, reason: "invalid-tile", message: "ช่องนี้เดินไม่ได้" };
    }
    if (isSameCoordinate(target, this.state.enemy.coordinate)) {
      return { ok: false, reason: "occupied", message: "มีศัตรูอยู่ในช่องนี้" };
    }
    if (manhattanDistance(this.state.player.coordinate, target) !== 1) {
      return { ok: false, reason: "invalid-tile", message: "เดินได้ครั้งละหนึ่งช่อง" };
    }
    this.state.player.coordinate = { ...target };
    this.spendPlayerAp(MOVE_COST_AP);
    return { ok: true, message: "เคลื่อนที่" };
  }

  attack(): TacticalActionResult {
    const unavailable = this.requirePlayerAction(BASIC_ATTACK_COST_AP);
    if (unavailable !== null) {
      return unavailable;
    }
    const distance = manhattanDistance(
      this.state.player.coordinate,
      this.state.enemy.coordinate,
    );
    if (this.state.player.weaponId === "item.sword") {
      if (distance !== 1) {
        return { ok: false, reason: "out-of-range", message: "Sword ต้องอยู่ระยะ 1" };
      }
      const sharpened = this.state.player.sharpeningCharges > 0;
      this.state.enemy.health = Math.max(
        0,
        this.state.enemy.health - (sharpened ? 8 : 10),
      );
      if (sharpened) {
        this.state.player.sharpeningCharges -= 1;
        this.state.enemy.bleedStacks = Math.min(
          3,
          this.state.enemy.bleedStacks + 1,
        );
      }
    } else {
      if (distance < 2 || distance > 5) {
        return { ok: false, reason: "out-of-range", message: "Bow ต้องอยู่ระยะ 2–5" };
      }
      if (
        !hasLineOfSight(
          this.state.player.coordinate,
          this.state.enemy.coordinate,
          this.state.blocked,
        )
      ) {
        return {
          ok: false,
          reason: "blocked-line-of-sight",
          message: "มีสิ่งกีดขวางแนวยิง",
        };
      }
      if (this.state.player.arrows < 1) {
        return { ok: false, reason: "no-ammo", message: "ไม่มี Arrow" };
      }
      this.state.player.arrows -= 1;
      this.state.enemy.health = Math.max(0, this.state.enemy.health - 8);
      if (this.state.player.coatingCharges > 0) {
        this.state.player.coatingCharges -= 1;
        this.state.enemy.poisonStacks = Math.min(
          this.maxEnemyPoisonStacks,
          this.state.enemy.poisonStacks + 1,
        );
      }
    }
    this.spendPlayerAp(BASIC_ATTACK_COST_AP);
    if (this.state.enemy.health === 0) {
      return this.resolve("victory");
    }
    return { ok: true, message: "โจมตีสำเร็จ" };
  }

  useBandage(): TacticalActionResult {
    const unavailable = this.requirePlayerAction(ITEM_COST_AP);
    if (unavailable !== null) {
      return unavailable;
    }
    if (this.state.player.bandages < 1) {
      return { ok: false, reason: "no-item", message: "ไม่มี Bandage" };
    }
    this.state.player.bandages -= 1;
    this.state.player.health = Math.min(
      this.state.player.maxHealth,
      this.state.player.health +
        Math.floor(20 * this.healingReceivedMultiplier),
    );
    this.spendPlayerAp(ITEM_COST_AP);
    return { ok: true, message: "ใช้ Bandage" };
  }

  useAntidote(): TacticalActionResult {
    const unavailable = this.requirePlayerAction(ITEM_COST_AP);
    if (unavailable !== null) return unavailable;
    if (this.state.player.antidotes < 1) {
      return { ok: false, reason: "no-item", message: "ไม่มี Mire Antidote" };
    }
    this.state.player.antidotes -= 1;
    const removedStacks = this.state.player.poisonStacks;
    this.state.player.poisonStacks = 0;
    this.state.player.health = Math.min(
      this.state.player.maxHealth,
      this.state.player.health + 5,
    );
    this.spendPlayerAp(ITEM_COST_AP);
    return {
      ok: true,
      message: `ใช้ Mire Antidote • ล้าง Poison ${removedStacks} ชั้น`,
    };
  }

  guard(): TacticalActionResult {
    const unavailable = this.requirePlayerAction(1);
    if (unavailable !== null) return unavailable;
    if (this.state.player.weaponId !== "item.sword") {
      return {
        ok: false,
        reason: "wrong-weapon",
        message: "Guard ใช้ได้เมื่อถือ Sword",
      };
    }
    this.state.player.guarding = true;
    this.spendPlayerAp(1);
    return {
      ok: true,
      message: "ตั้ง Guard • ลดความเสียหายและสวนกลับเมื่อถูกประชิด",
    };
  }

  endTurn(): TacticalActionResult {
    if (this.state.phase !== "player") {
      return { ok: false, reason: "wrong-phase", message: "ยังไม่ใช่ Player Phase" };
    }
    if (this.state.player.poisonStacks > 0) {
      this.state.player.health = Math.max(
        0,
        this.state.player.health - this.state.player.poisonStacks * 2,
      );
      this.state.player.poisonStacks = Math.max(0, this.state.player.poisonStacks - 1);
      if (this.state.player.health === 0) {
        return this.resolve("defeat", "cause.poison");
      }
    }
    if (this.state.enemy.poisonStacks > 0) {
      this.state.enemy.health = Math.max(
        0,
        this.state.enemy.health - this.state.enemy.poisonStacks * 2,
      );
      this.state.enemy.poisonStacks = Math.max(
        0,
        this.state.enemy.poisonStacks - 1,
      );
      if (this.state.enemy.health === 0) {
        return this.resolve("victory");
      }
    }
    if (this.state.enemy.bleedStacks > 0) {
      this.state.enemy.health = Math.max(
        0,
        this.state.enemy.health - this.state.enemy.bleedStacks * 3,
      );
      this.state.enemy.bleedStacks = Math.max(
        0,
        this.state.enemy.bleedStacks - 1,
      );
      if (this.state.enemy.health === 0) {
        return this.resolve("victory");
      }
    }
    this.state.phase = "enemy";
    return this.resolveEnemyPhase();
  }

  private resolveEnemyPhase(): TacticalActionResult {
    if (
      this.state.enemy.id === "enemy.spider_matriarch" ||
      this.state.enemy.id === "enemy.ash_wyrm" ||
      this.state.enemy.id === "enemy.bog_colossus"
    ) {
      return this.resolveMatriarchPhase();
    }
    const distance = manhattanDistance(
      this.state.enemy.coordinate,
      this.state.player.coordinate,
    );
    if (distance === 1) {
      const isSpider = this.state.enemy.id === "enemy.spider";
      const isBoar = this.state.enemy.id === "enemy.boar";
      const isWraith = this.state.enemy.id === "enemy.ember_wraith";
      const isMireStalker = this.state.enemy.id === "enemy.mire_stalker";
      const isBogLeech = this.state.enemy.id === "enemy.bog_leech";
      const baseDamage = isSpider
        ? 5
        : isBoar
          ? 11
          : isMireStalker
            ? 9
            : isWraith || isBogLeech
              ? 7
              : 8;
      const damage = this.state.player.guarding
        ? Math.ceil(baseDamage / 2)
        : baseDamage;
      this.state.player.health = Math.max(
        0,
        this.state.player.health - damage,
      );
      if (
        this.state.player.guarding &&
        this.state.player.weaponId === "item.sword"
      ) {
        this.state.enemy.health = Math.max(
          0,
          this.state.enemy.health - 4,
        );
      }
      this.state.player.guarding = false;
      if (isSpider || isWraith || isBogLeech) {
        this.state.player.poisonStacks = Math.min(
          3,
          this.state.player.poisonStacks + 1,
        );
      }
    } else {
      const candidates = orthogonalNeighbors(this.state.enemy.coordinate)
        .filter(
          (coordinate) =>
            isInsideCombatGrid(coordinate) &&
            !this.isBlocked(coordinate) &&
            !isSameCoordinate(coordinate, this.state.player.coordinate),
        )
        .sort(
          (a, b) =>
            manhattanDistance(a, this.state.player.coordinate) -
              manhattanDistance(b, this.state.player.coordinate) ||
            a.y - b.y ||
            a.x - b.x,
        );
      const next = candidates[0];
      if (next !== undefined) {
        this.state.enemy.coordinate = { ...next };
      }
      this.state.player.guarding = false;
    }
    if (this.state.enemy.health === 0) {
      return this.resolve("victory");
    }
    if (this.state.player.health === 0) {
      return this.resolve(
        "defeat",
        this.state.enemy.id === "enemy.spider"
          ? "cause.enemy_spider_bite"
          : this.state.enemy.id === "enemy.boar"
            ? "cause.enemy_boar_charge"
            : this.state.enemy.id === "enemy.ember_wraith"
              ? "cause.enemy_ember_wraith"
              : this.state.enemy.id === "enemy.mire_stalker"
                ? "cause.enemy_mire_stalker"
                : this.state.enemy.id === "enemy.bog_leech"
                  ? "cause.enemy_bog_leech"
              : "cause.enemy_wolf_bite",
      );
    }
    this.state.round += 1;
    this.state.player.ap = PLAYER_ACTIONS_PER_TURN;
    this.state.phase = "player";
    return { ok: true, message: "เริ่ม Player Phase" };
  }

  private spendPlayerAp(cost: number): void {
    this.state.player.ap = Math.max(0, this.state.player.ap - cost);
  }

  private requirePlayerAction(cost: number): TacticalActionResult | null {
    if (this.state.phase !== "player") {
      return { ok: false, reason: "wrong-phase", message: "ยังไม่ใช่ Player Phase" };
    }
    if (this.state.player.ap < cost) {
      return { ok: false, reason: "no-ap", message: "Action Point ไม่พอ" };
    }
    return null;
  }

  private isBlocked(coordinate: GridCoordinate): boolean {
    return this.state.blocked.some((blocked) => isSameCoordinate(blocked, coordinate));
  }

  private resolveMatriarchPhase(): TacticalActionResult {
    const ashWyrm = this.state.enemy.id === "enemy.ash_wyrm";
    const bogColossus = this.state.enemy.id === "enemy.bog_colossus";
    const telegraphAction: TelegraphState["actionId"] = ashWyrm
      ? "flame-cone"
      : bogColossus
        ? "miasma-slam"
        : "venom-cone";
    const telegraphLabel = ashWyrm
      ? "Flame Cone"
      : bogColossus
        ? "Miasma Slam"
        : "Venom Cone";
    let message = "";
    if (this.state.telegraph !== null) {
      const hit = this.state.telegraph.tiles.some((tile) =>
        isSameCoordinate(tile, this.state.player.coordinate),
      );
      this.state.telegraph = null;
      if (hit) {
        this.state.player.health = Math.max(
          0,
          this.state.player.health -
            (this.state.player.guarding
              ? ashWyrm ? 24 : bogColossus ? 22 : 20
              : ashWyrm ? 48 : bogColossus ? 44 : 40),
        );
        if (!ashWyrm && this.state.player.health > 0) {
          this.state.player.poisonStacks = Math.min(
            3,
            this.state.player.poisonStacks + 2,
          );
        }
        message = `${telegraphLabel} hits • `;
      } else {
        message = `${telegraphLabel} avoided • `;
      }
      if (this.state.player.health === 0) {
        return this.resolve(
          "defeat",
          ashWyrm
            ? "cause.ash_wyrm_flame_cone"
            : bogColossus
              ? "cause.bog_colossus_miasma_slam"
            : "cause.spider_matriarch_venom_cone",
        );
      }
      this.state.player.guarding = false;
    }

    if (!ashWyrm && !bogColossus && this.state.summons.length < 2) {
      const spawn = orthogonalNeighbors(this.state.enemy.coordinate).find(
        (coordinate) =>
          isInsideCombatGrid(coordinate) &&
          !this.isBlocked(coordinate) &&
          !isSameCoordinate(coordinate, this.state.player.coordinate) &&
          !this.state.summons.some((summon) =>
            isSameCoordinate(summon.coordinate, coordinate),
          ),
      );
      if (spawn !== undefined) {
        this.state.summons.push({
          id: `enemy.spider_hatchling.${this.state.round}`,
          coordinate: { ...spawn },
          health: 8,
        });
        message += "Matriarch เรียกลูกแมงมุม • ";
      }
    }

    this.state.telegraph = {
      actionId: telegraphAction,
      tiles: createVenomCone(
        this.state.enemy.coordinate,
        this.state.player.coordinate,
      ),
      createdRound: this.state.round,
    };
    this.state.round += 1;
    this.state.player.ap = PLAYER_ACTIONS_PER_TURN;
    this.state.phase = "player";
    return {
      ok: true,
      message: `${message}WARNING: ${telegraphLabel} next turn`,
    };
  }

  private resolve(
    outcome: CombatResult["outcome"],
    causeOfDefeatId?: string,
  ): TacticalActionResult {
    this.state.phase = "resolved";
    this.result = {
      outcome,
      remainingHealth: this.state.player.health,
      rounds: this.state.round,
      ...(causeOfDefeatId === undefined ? {} : { causeOfDefeatId }),
    };
    return { ok: true, message: outcome === "victory" ? "ชนะ" : "พ่ายแพ้", result: this.result };
  }
}

export function createVenomCone(
  origin: GridCoordinate,
  target: GridCoordinate,
): GridCoordinate[] {
  const horizontal = Math.abs(target.x - origin.x) >= Math.abs(target.y - origin.y);
  const forward = horizontal
    ? { x: target.x >= origin.x ? 1 : -1, y: 0 }
    : { x: 0, y: target.y >= origin.y ? 1 : -1 };
  const perpendicular = { x: -forward.y, y: forward.x };
  const tiles: GridCoordinate[] = [];
  for (let depth = 1; depth <= 3; depth += 1) {
    for (let spread = -(depth - 1); spread <= depth - 1; spread += 1) {
      const coordinate = {
        x: origin.x + forward.x * depth + perpendicular.x * spread,
        y: origin.y + forward.y * depth + perpendicular.y * spread,
      };
      if (isInsideCombatGrid(coordinate)) {
        tiles.push(coordinate);
      }
    }
  }
  return tiles;
}

export function isInsideCombatGrid(coordinate: GridCoordinate): boolean {
  return (
    Number.isInteger(coordinate.x) &&
    Number.isInteger(coordinate.y) &&
    coordinate.x >= 0 &&
    coordinate.y >= 0 &&
    coordinate.x < COMBAT_COLUMNS &&
    coordinate.y < COMBAT_ROWS
  );
}

export function hasLineOfSight(
  start: GridCoordinate,
  end: GridCoordinate,
  blocked: readonly GridCoordinate[],
): boolean {
  let x = start.x;
  let y = start.y;
  const deltaX = Math.abs(end.x - start.x);
  const deltaY = Math.abs(end.y - start.y);
  const stepX = start.x < end.x ? 1 : -1;
  const stepY = start.y < end.y ? 1 : -1;
  let error = deltaX - deltaY;

  while (x !== end.x || y !== end.y) {
    const doubledError = error * 2;
    if (doubledError > -deltaY) {
      error -= deltaY;
      x += stepX;
    }
    if (doubledError < deltaX) {
      error += deltaX;
      y += stepY;
    }
    if (
      (x !== end.x || y !== end.y) &&
      blocked.some((coordinate) => coordinate.x === x && coordinate.y === y)
    ) {
      return false;
    }
  }
  return true;
}

function orthogonalNeighbors(coordinate: GridCoordinate): GridCoordinate[] {
  return [
    { x: coordinate.x, y: coordinate.y - 1 },
    { x: coordinate.x - 1, y: coordinate.y },
    { x: coordinate.x + 1, y: coordinate.y },
    { x: coordinate.x, y: coordinate.y + 1 },
  ];
}

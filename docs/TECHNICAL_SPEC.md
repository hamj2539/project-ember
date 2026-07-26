# Project Ember — Technical Specification v1.0

## 1. Runtime

- Phaser `4.2.x`
- TypeScript strict mode
- Vite
- Vitest
- IndexedDB via a thin repository owned by Infrastructure
- Static deployment; no backend for Vertical Slice

## 2. Portrait display contract

| Constant | Value |
|---|---:|
| Logical width | 540 |
| Logical height | 960 |
| Aspect | 9:16 |
| Tile size | 60 logical px |
| Exploration viewport | 9 × 10 visible tiles target |
| Combat grid | 7 × 8 default, max 8 × 9 |
| Minimum touch target | 48 CSS px |
| Bottom action zone | max 192 logical px |
| HUD height | 88 logical px |
| Context tray | 112 logical px |

Phaser scale:

- `FIT`
- `CENTER_BOTH`
- logical canvas `540 × 960`
- CSS canvas width `min(100vw, 540px)`
- height constrained by `100dvh`
- no cropping of logical playfield

Responsive rules:

1. `360×640` คือ minimum supported viewport.
2. Canvas รักษา 9:16; บนจอสูงผิดสัดส่วนให้ใช้ safe gutters.
3. Desktop แสดง portrait frame กึ่งกลางและใช้พื้นหลังนอกเกม.
4. Safe-area padding ใช้กับ HTML shell และ Phaser UI anchors.
5. Landscape mobile แสดง rotate overlay; state ไม่เปลี่ยนและเกม pause.
6. Keyboard shortcuts เป็น optional enhancement; touch path ต้องทำทุก flow ได้.
7. Bottom sheets scroll ภายใน; ห้ามเลื่อนทั้งหน้าเว็บระหว่างเล่น.

## 3. Portrait UI layout

### Exploration

- `y 0–88`: compact HUD
- `y 88–656`: world viewport
- `y 656–768`: context/risk tray
- `y 768–960`: primary actions and navigation

### Combat

- `y 0–88`: HP/status + turn indicator
- `y 88–628`: grid
- `y 628–720`: selected unit/telegraph
- `y 720–960`: 3 skills, item, end turn

Camera constraints:

- player anchor at `(0.5, 0.62)` during northward exploration
- map content may extend behind HUD only visually; touch hit tests exclude overlays
- zoom uses integer-friendly scale where possible, but readability wins over pixel perfection

## 4. Architecture

```text
Presentation (Phaser scenes, input, HUD)
    ↓ commands / view models
Application (use cases, orchestration)
    ↓ pure calls
Domain (rules and state transitions)
    ↓ ports
Infrastructure (IndexedDB, seeded RNG, validation)
```

Rules:

- Scene ห้ามเป็นเจ้าของ inventory, survival หรือ combat rules.
- Domain functions รับ plain data และคืน state/events.
- UI ส่ง command; ห้าม mutate `GameState` โดยตรง.
- Save ห้ามมี Phaser object, function, DOM node หรือ class instance.
- IDs มาจาก data registry; ห้าม string literal กระจายทั่ว scene.
- ห้าม `Math.random()`.

## 5. Core state

```ts
export interface GameState {
  schemaVersion: 1;
  meta: MetaState;
  run: RunState | null;
}

export interface MetaState {
  loopNumber: number;
  ember: number;
  unlockedMemoryIds: string[];
  knownBlueprintIds: string[];
  discoveredRelicIds: string[];
  chronicles: ChronicleEntry[];
  pendingEchoes: EchoRecord[];
}

export interface RunState {
  runId: string;
  seed: string;
  status: "active" | "dead" | "victory";
  gameMinutes: number;
  currentRegionId: string;
  player: PlayerState;
  world: WorldState;
  camp: CampState | null;
  mira: MiraState | null;
  keyEvents: KeyEvent[];
}
```

## 6. Minimum technical constants

```ts
export const GAME_WIDTH = 540;
export const GAME_HEIGHT = 960;
export const TILE_SIZE = 60;
export const INVENTORY_SLOTS = 18;
export const PLAYER_MAX_HEALTH = 100;
export const PLAYER_MAX_NOURISHMENT = 100;
export const PLAYER_ACTIONS_PER_TURN = 2;
export const MOVE_COST_AP = 1;
export const BASIC_ATTACK_COST_AP = 1;
export const ITEM_COST_AP = 1;
export const ORTHOGONAL_MOVE_MINUTES = 2;
export const GATHER_MINUTES = 10;
export const FIELD_CRAFT_MINUTES = 10;
export const DAY_MINUTES = 1_440;
export const AUTOSAVE_DEBOUNCE_MS = 500;
```

Prototype balance:

- Nourishment consumption: base `1 / 30 game minutes`
- Gather activity multiplier: `1.5`
- Combat encounter cost: `5 game minutes` after resolution
- Hungry `< 50`, Weak `< 25`, Starving `< 10`, Critical `0`
- No direct HP loss until Critical; Critical drains `2 HP / 10 game minutes`

## 7. Grid and path contract

- Square orthogonal movement only in Vertical Slice.
- No diagonal movement.
- Exploration and combat share coordinate type `{x, y}` but not path policy.
- Exploration pathfinding: A* over known walkability.
- Unknown tile may be targeted only at its revealed frontier.
- Interaction range: Manhattan distance 1 unless content overrides it.
- Tap on occupied target resolves to nearest valid interaction tile.
- Path is recalculated if obstruction changes; failure emits explainable feedback.

## 8. Combat contract

- Player starts a round with 2 AP.
- Move 1 tile = 1 AP; basic attack = 1 AP; item = 1 AP.
- Enemy phase starts when AP = 0 or player presses End Turn.
- Sword range 1; Bow range 2–5 with line of sight.
- Sword Guard costs 1 AP, halves the next melee hit and counters the attacker.
- Bow cannot fire when hostile is adjacent unless a skill explicitly permits.
- Cover/elevation/facing are out of scope.
- Telegraph attacks mark affected cells during the previous enemy phase.
- Status effects: Poison only for first slice; damage triggers at end of affected unit turn.
- Mini-boss: Spider Matriarch uses Summon Hatchling and telegraphed Venom Cone.

## 9. Game time and pause

- Time advances only through resolved actions/commands.
- Opening Inventory/Crafting pauses world presentation.
- Browser tab hidden: pause and autosave.
- App closed: no offline progression.
- Critical interrupt sets run mode to `decision_required` and blocks simulation.

## 10. Persistence

Database: `project-ember`, version `1`.

Object stores:

- `slots`: keys `current`, `backup`, `death-lock`
- `settings`: key/value

Transaction sequence on important mutation:

1. Validate current state.
2. Copy `current` to `backup`.
3. Apply domain transition.
4. Validate new state.
5. Write `current`.

Death:

1. Set `run.status = "dead"`.
2. Write `death-lock`.
3. Create Chronicle and Echo.
4. Update meta.
5. Clear active run only after death summary is committed.

Save triggers: region change, craft, recruitment, combat end, camp build, important loot, death/victory, visibility change. Do not save every frame.

## 11. Randomness

One injected seeded RNG service:

```ts
interface RandomSource {
  next(): number;
  integer(min: number, max: number): number;
  pick<T>(values: readonly T[]): T;
  weightedPick<T>(values: readonly WeightedValue<T>[]): T;
}
```

Seed and RNG cursor/state must be serializable so a bug can be replayed.

Forest threat placement and weather are derived deterministically from the run seed/time. Defeated threat IDs are persisted so encounters cannot respawn after reload. Ancient Compass reveals all POIs for the active forest region.

## 12. Validation and tests

- Compile: `tsc --noEmit`
- Unit tests: inventory transactions, crafting rollback, nourishment thresholds, seeded repeatability, combat AP/status, save round-trip
- Browser smoke: 360×640, 390×844, 430×932, desktop 1440×900
- Orientation test: rotate overlay pauses and resumes without state loss
- Accessibility: touch sizes, contrast, non-color status indicators

## 13. Technical non-goals

Backend, cloud sync, service worker/offline install, ECS framework, UI framework, physics engine, websocket, anti-cheat, replay video, complex migrations and analytics.

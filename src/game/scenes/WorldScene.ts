import Phaser from "phaser";
import {
  ACTION_ZONE_HEIGHT,
  CONTEXT_TRAY_HEIGHT,
  GAME_HEIGHT,
  GAME_WIDTH,
  HUD_HEIGHT,
  TILE_SIZE,
  WORLD_COLUMNS,
  WORLD_ROWS,
  WORLD_VIEWPORT_HEIGHT,
} from "../constants";
import {
  EXPLORATION_VIEWPORT,
  gridToWorldCenter,
  isGridCoordinateInBounds,
  screenToGrid,
  type GridCoordinate,
} from "../domain/grid";
import { WorldController } from "../application/WorldController";
import {
  ContextInteractionController,
  type ContextView,
} from "../application/ContextInteractionController";
import {
  isSameCoordinate,
  manhattanDistance,
  type ResourceKind,
} from "../domain/resources";
import { Inventory } from "../domain/inventory";
import { itemRegistry } from "../data/itemRegistry";
import { GameClock, formatCalendarTime } from "../domain/gameClock";
import {
  SurvivalController,
  nourishmentStatusLabel,
} from "../domain/survival";
import type { CombatResult } from "../domain/tacticalCombat";
import type { EnemyId } from "../domain/tacticalCombat";
import {
  SeededForestGenerator,
  isForestWalkable,
  type ForestPoiId,
} from "../domain/forest";
import { SeededRandom } from "../infrastructure/seededRandom";
import { MiraController } from "../domain/mira";
import { EchoController } from "../domain/echo";
import { CraftingController } from "../application/CraftingController";
import { recipeRegistry } from "../data/recipeRegistry";
import type { CraftingStation } from "../domain/recipes";
import type { WeaponId } from "../domain/combat";
import type { DungeonResult } from "../domain/dungeon";
import type { ItemAmount } from "../domain/inventory";
import { CampStorage } from "../domain/campStorage";
import {
  campfireWoodCost,
  relicById,
  type RelicId,
} from "../domain/relics";
import { AudioFeedback } from "../infrastructure/audioFeedback";
import { weatherAt } from "../domain/weather";
import { SaveCoordinator } from "../application/SaveCoordinator";
import {
  IndexedDbSaveStorage,
  SaveRepository,
  type GameSaveData,
} from "../infrastructure/saveRepository";

const PLAYER_START: Readonly<GridCoordinate> = { x: 7, y: 12 };
const FOREST_SEED = "ember-demo-001";
const FOREST_RANDOM = new SeededRandom(FOREST_SEED);
const FOREST = new SeededForestGenerator(
  FOREST_RANDOM,
).generate(FOREST_SEED);
const MIRA_POI = FOREST.pois.find((poi) => poi.id === "poi.mira_event")!;
const CAVE_POI = FOREST.pois.find((poi) => poi.id === "poi.mini_cave")!;
const ECHO_POI = FOREST.pois.find((poi) => poi.id === "poi.echo_site")!;
const CAMP_POI = FOREST.pois.find((poi) => poi.id === "poi.abandoned_camp")!;

export class WorldScene extends Phaser.Scene {
  private selection?: Phaser.GameObjects.Rectangle;
  private contextLabel?: Phaser.GameObjects.Text;
  private hudStatus?: Phaser.GameObjects.Text;
  private bagLabel?: Phaser.GameObjects.Text;
  private saveStatusLabel?: Phaser.GameObjects.Text;
  private overlayOpen = false;
  private suppressWorldPointerUntil = 0;
  private overlayObjects: Phaser.GameObjects.GameObject[] = [];
  private playerMarker?: Phaser.GameObjects.Arc;
  private worldCamera?: Phaser.Cameras.Scene2D.Camera;
  private uiLayer?: Phaser.GameObjects.Layer;
  private activeTween?: Phaser.Tweens.Tween;
  private actionButton?: Phaser.GameObjects.Rectangle;
  private actionLabel?: Phaser.GameObjects.Text;
  private cancelButton?: Phaser.GameObjects.Rectangle;
  private cancelLabel?: Phaser.GameObjects.Text;
  private readonly resourceMarkers = new Map<string, Phaser.GameObjects.Arc>();
  private readonly threatMarkers = new Map<string, Phaser.GameObjects.Arc>();
  private readonly poiMarkers = new Map<
    ForestPoiId,
    Array<Phaser.GameObjects.Rectangle | Phaser.GameObjects.Text>
  >();
  private gatherRequestSequence = 0;
  private contextMode:
    | "none"
    | "gather"
    | "mira"
    | "cave"
    | "echo"
    | "camp"
    | "threat" = "none";
  private miraSelected = false;
  private caveSelected = false;
  private echoSelected = false;
  private campSelected = false;
  private selectedThreatId?: string;
  private activeEcho?: NonNullable<GameSaveData["meta"]["echoes"]>[number];
  private echoMarker?: Array<
    Phaser.GameObjects.Rectangle | Phaser.GameObjects.Text
  >;
  private readonly mira = new MiraController();
  private readonly echoes = new EchoController();
  private readonly saves = new SaveCoordinator(
    new SaveRepository(new IndexedDbSaveStorage()),
  );
  private readonly clock = new GameClock(8 * 60);
  private readonly survival = new SurvivalController(this.clock);
  private readonly inventory = new Inventory(itemRegistry);
  private readonly campStorage = new CampStorage(
    new Inventory(itemRegistry, 36),
  );
  private readonly audio = new AudioFeedback();
  private readonly interactionController = new ContextInteractionController(
    FOREST.resources,
    this.inventory,
    this.clock,
  );
  private readonly crafting = new CraftingController(
    recipeRegistry,
    this.inventory,
    this.clock,
  );
  private readonly worldController = new WorldController(
    PLAYER_START,
    (coordinate) =>
      isForestWalkable(FOREST, coordinate) &&
      !this.interactionController.isOccupied(coordinate),
    { columns: WORLD_COLUMNS, rows: WORLD_ROWS },
    this.clock,
  );
  private persistedMeta: GameSaveData["meta"] = {
    loopNumber: 1,
    ember: 0,
    chronicles: [],
    knownBlueprintIds: [],
    unlockedMemoryIds: [],
    selectedMemoryId: null,
  };
  private persistedRun?: NonNullable<GameSaveData["run"]>;
  private buildTags: string[] = [];
  private keyEvents: string[] = [];
  private relicIds: RelicId[] = [];
  private defeatedThreatIds: string[] = [];
  private equippedWeaponId: WeaponId = "item.sword";
  private subscriptionsBound = false;
  private combatReturnMessage: string | null = null;

  constructor() {
    super("world");
  }

  init(data: {
    combatResult?: CombatResult;
    combatInventorySpent?: {
      arrows: number;
      bandages: number;
      poisonCoatings: number;
    };
    dungeonResult?: DungeonResult;
    dungeonLoot?: readonly ItemAmount[];
    dungeonRelicIds?: readonly string[];
    forestThreatId?: string;
    startingInventory?: readonly ItemAmount[];
    persistedMeta?: GameSaveData["meta"];
    restoredState?: GameSaveData;
  }): void {
    const incomingInventory =
      data.startingInventory ?? data.restoredState?.run?.player.inventory;
    if (incomingInventory !== undefined) {
      this.inventory.restore(incomingInventory);
    }
    const incomingMeta = data.persistedMeta ?? data.restoredState?.meta;
    if (incomingMeta !== undefined) {
      this.persistedMeta = structuredClone(incomingMeta);
    }
    if (data.restoredState !== undefined) {
      this.activeEcho =
        this.echoes.findSpawnable(data.restoredState) ?? undefined;
      if (data.restoredState.run !== null) {
        const run = data.restoredState.run;
        const isDifferentRun = this.persistedRun?.runId !== run.runId;
        if (isDifferentRun) {
          this.interactionController.reset();
          this.gatherRequestSequence = 0;
        }
        this.interactionController.restoreGathered(
          run.world.gatheredResourceIds ?? [],
        );
        this.persistedRun = structuredClone(run);
        this.buildTags = [...(run.buildTags ?? [])];
        this.keyEvents = [...(run.keyEvents ?? [])];
        this.campStorage.restore(run.campStorage ?? []);
        this.relicIds = (run.relicIds ?? []).filter(
          (id): id is RelicId =>
            id === "relic.venomous_heart" ||
            id === "relic.ancient_compass" ||
            id === "relic.ember_keeper",
        );
        this.defeatedThreatIds = [
          ...(run.world.defeatedThreatIds ?? []),
        ];
        this.equippedWeaponId =
          run.player.equippedWeaponId ??
          (this.inventory.quantity("item.bow") > 0 &&
          this.inventory.quantity("item.arrow") > 0
            ? "item.bow"
            : "item.sword");
        this.clock.restore(run.gameMinutes);
        this.survival.restore({
          health: run.player.health,
          nourishment: run.player.nourishment,
        });
        this.worldController.restorePosition(run.player.coordinate);
        this.mira.restore(
          run.mira ?? {
            schemaVersion: 1,
            status: "unencountered",
            trust: 0,
            capabilityTags: [],
          },
        );
      }
    }
    if (data.dungeonResult !== undefined) {
      this.inventory.transact([], data.dungeonResult.lootKept);
      for (const id of data.dungeonRelicIds ?? []) {
        if (
          id === "relic.venomous_heart" ||
          id === "relic.ancient_compass" ||
          id === "relic.ember_keeper"
        ) {
          this.unlockRelic(id);
        }
      }
      this.queueSave("important-loot");
    }
    if (data.dungeonLoot !== undefined && data.dungeonLoot.length > 0) {
      this.inventory.transact([], data.dungeonLoot);
      this.queueSave("important-loot");
    }
    if (data.combatResult !== undefined) {
      const spent = data.combatInventorySpent;
      if (spent !== undefined) {
        if (spent.arrows > 0) {
          this.inventory.remove("item.arrow", spent.arrows);
        }
        if (spent.bandages > 0) {
          this.inventory.remove("item.bandage", spent.bandages);
        }
        if (spent.poisonCoatings > 0) {
          this.inventory.remove("item.poison_coating", spent.poisonCoatings);
        }
      }
      this.survival.restore({
        ...this.survival.snapshot,
        health: data.combatResult.remainingHealth,
      });
      if (
        data.combatResult.outcome === "victory" &&
        data.dungeonLoot !== undefined
      ) {
        this.unlockRelic("relic.venomous_heart");
      }
      if (
        data.combatResult.outcome === "victory" &&
        data.forestThreatId !== undefined &&
        !this.defeatedThreatIds.includes(data.forestThreatId)
      ) {
        this.defeatedThreatIds.push(data.forestThreatId);
        this.threatMarkers.get(data.forestThreatId)?.setVisible(false);
        this.keyEvents.push(`defeated_${data.forestThreatId}`);
      }
      this.queueSave("combat-end");
    }
    this.combatReturnMessage =
      data.dungeonResult !== undefined
        ? `กลับจากถ้ำพร้อม loot ${data.dungeonResult.lootKept.length} ชนิด`
        : data.combatResult === undefined
          ? null
        : data.combatResult.outcome === "victory"
          ? `ชนะการต่อสู้ใน ${data.combatResult.rounds} รอบ`
          : `พ่ายแพ้ • ${data.combatResult.causeOfDefeatId ?? "ไม่ทราบสาเหตุ"}`;
  }

  create(): void {
    this.resourceMarkers.clear();
    this.threatMarkers.clear();
    this.poiMarkers.clear();
    this.echoMarker = undefined;
    this.closeOverlay();
    const worldLayer = this.add.layer();
    const uiLayer = this.add.layer();
    this.uiLayer = uiLayer;
    this.drawWorld(worldLayer);
    this.drawInterface(uiLayer);

    this.worldCamera = this.cameras.main;
    this.worldCamera
      .setViewport(
        EXPLORATION_VIEWPORT.x,
        EXPLORATION_VIEWPORT.y,
        EXPLORATION_VIEWPORT.width,
        EXPLORATION_VIEWPORT.height,
      )
      .setBounds(0, 0, WORLD_COLUMNS * TILE_SIZE, WORLD_ROWS * TILE_SIZE);
    this.worldCamera.ignore(uiLayer);

    const playerCenter = gridToWorldCenter(this.worldController.playerPosition);
    this.positionCamera(playerCenter.x, playerCenter.y);

    const uiCamera = this.cameras.add(0, 0, GAME_WIDTH, GAME_HEIGHT);
    uiCamera.ignore(worldLayer);

    this.input.on("pointerdown", (pointer: Phaser.Input.Pointer) => {
      if (
        this.overlayOpen ||
        this.time.now < this.suppressWorldPointerUntil
      ) {
        return;
      }
      const coordinate = screenToGrid(
        { x: pointer.x, y: pointer.y },
        { x: this.worldCamera!.scrollX, y: this.worldCamera!.scrollY },
      );
      if (coordinate === null || !isGridCoordinateInBounds(coordinate)) {
        return;
      }
      if (
        isSameCoordinate(coordinate, MIRA_POI.coordinate) &&
        (this.mira.snapshot.status === "unencountered" ||
          this.mira.snapshot.status === "awaiting-choice")
      ) {
        this.interactionController.cancelSelection();
        this.contextMode = "mira";
        this.miraSelected = true;
        this.mira.beginEncounter();
        this.contextLabel?.setText("Mira ติดอยู่ในใยแมงมุม\nกำลังเข้าไปช่วย");
        this.setContextControls("ช่วย MIRA", false);
        this.dispatchMoveCommand(coordinate, false);
        return;
      }
      if (isSameCoordinate(coordinate, CAVE_POI.coordinate)) {
        this.interactionController.cancelSelection();
        this.contextMode = "cave";
        this.caveSelected = true;
        this.miraSelected = false;
        this.contextLabel?.setText("ทางเข้าถ้ำ\nกำลังเดินไปยังปากถ้ำ");
        this.setContextControls("เข้าถ้ำ", false);
        this.dispatchMoveCommand(coordinate, false);
        return;
      }
      if (isSameCoordinate(coordinate, CAMP_POI.coordinate)) {
        this.interactionController.cancelSelection();
        this.contextMode = "camp";
        this.campSelected = true;
        this.miraSelected = false;
        this.caveSelected = false;
        this.echoSelected = false;
        this.contextLabel?.setText(
          this.keyEvents.includes("searched_abandoned_camp")
            ? "แคมป์ร้างที่สำรวจแล้ว\nกำลังเดินไปยังแคมป์"
            : "พบแคมป์ร้าง\nอาจมีของจากผู้รอดชีวิตคนก่อน",
        );
        this.setContextControls(
          this.keyEvents.includes("searched_abandoned_camp")
            ? "เปิด CAMP"
            : "ค้นแคมป์",
          false,
        );
        this.dispatchMoveCommand(coordinate, false);
        return;
      }
      if (
        this.activeEcho !== undefined &&
        isSameCoordinate(coordinate, ECHO_POI.coordinate)
      ) {
        this.interactionController.cancelSelection();
        this.contextMode = "echo";
        this.echoSelected = true;
        this.miraSelected = false;
        this.caveSelected = false;
        this.contextLabel?.setText(
          `ร่องรอยผิดธรรมชาติจาก LOOP ${this.activeEcho.sourceLoop}\nกำลังเดินเข้าไปตรวจสอบ`,
        );
        this.setContextControls("ตรวจ ECHO", false);
        this.dispatchMoveCommand(coordinate, false);
        return;
      }
      const threat = FOREST.threats.find(
        (candidate) =>
          isSameCoordinate(candidate.coordinate, coordinate) &&
          !this.defeatedThreatIds.includes(candidate.id),
      );
      if (threat !== undefined) {
        this.interactionController.cancelSelection();
        this.contextMode = "threat";
        this.selectedThreatId = threat.id;
        this.contextLabel?.setText(
          `${threat.enemyId.replace("enemy.", "").toUpperCase()} ขวางทาง\nกำลังเข้าใกล้อย่างระวัง`,
        );
        this.setContextControls("เริ่มต่อสู้", false);
        this.dispatchMoveCommand(coordinate, false);
        return;
      }
      const context = this.interactionController.selectAt(
        coordinate,
        this.worldController.playerPosition,
      );
      if (context !== null) {
        this.selectedThreatId = undefined;
        this.contextMode = "gather";
        this.miraSelected = false;
        this.caveSelected = false;
        this.echoSelected = false;
        this.campSelected = false;
        this.updateContext(context);
        this.dispatchMoveCommand(coordinate, false);
      } else {
        this.selectedThreatId = undefined;
        this.contextMode = "none";
        this.miraSelected = false;
        this.caveSelected = false;
        this.echoSelected = false;
        this.campSelected = false;
        this.updateContext(this.interactionController.cancelSelection());
        this.dispatchMoveCommand(coordinate, true);
      }
    });

    const orientation = window.matchMedia("(orientation: landscape) and (max-height: 600px)");
    const syncClockPause = (): void => {
      this.clock.setPaused(document.hidden || orientation.matches);
      if (document.hidden) {
        this.queueSave("visibility-change");
      }
    };
    document.addEventListener("visibilitychange", syncClockPause);
    orientation.addEventListener("change", syncClockPause);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      document.removeEventListener("visibilitychange", syncClockPause);
      orientation.removeEventListener("change", syncClockPause);
    });
    if (!this.subscriptionsBound) {
      this.clock.subscribe(() => this.refreshHud());
      this.survival.subscribe(() => this.refreshHud());
      this.subscriptionsBound = true;
    }
    syncClockPause();
    if (this.combatReturnMessage !== null) {
      this.contextLabel?.setText(this.combatReturnMessage);
    }
    this.revealNearbyPois();
  }

  private drawWorld(layer: Phaser.GameObjects.Layer): void {
    const backdrop = this.add
      .image(
        (WORLD_COLUMNS * TILE_SIZE) / 2,
        (WORLD_ROWS * TILE_SIZE) / 2,
        "forest-backdrop",
      )
      .setDisplaySize(
        WORLD_COLUMNS * TILE_SIZE,
        WORLD_ROWS * TILE_SIZE,
      )
      .setAlpha(0.58);
    layer.add(backdrop);
    const graphics = this.add.graphics();
    layer.add(graphics);

    for (let y = 0; y < WORLD_ROWS; y += 1) {
      for (let x = 0; x < WORLD_COLUMNS; x += 1) {
        const coordinate = { x, y };
        const walkable = isForestWalkable(FOREST, coordinate);
        const fill = walkable
          ? (x + y) % 2 === 0
            ? 0x31483d
            : 0x2b4037
          : 0x1b2926;
        graphics
          .fillStyle(fill, 0.84)
          .fillRect(x * TILE_SIZE, y * TILE_SIZE, TILE_SIZE, TILE_SIZE);
        graphics.lineStyle(1, 0x60786c, 0.22).strokeRect(
          x * TILE_SIZE,
          y * TILE_SIZE,
          TILE_SIZE,
          TILE_SIZE,
        );
        if (!walkable) {
          graphics.fillStyle(0x667068, 0.72).fillCircle(
            x * TILE_SIZE + TILE_SIZE / 2,
            y * TILE_SIZE + TILE_SIZE / 2,
            15,
          );
        }
      }
    }

    const player = gridToWorldCenter(this.worldController.playerPosition);
    this.playerMarker = this.add.circle(player.x, player.y, 19, 0xe8b85e);
    this.playerMarker.setStrokeStyle(4, 0xffe1a1);
    layer.add(this.playerMarker);

    const resourceColors: Record<ResourceKind, number> = {
      tree: 0x4f7d4b,
      stone: 0x89918d,
      "ground-item": 0xb45168,
    };
    for (const resource of FOREST.resources) {
      if (
        this.interactionController.getResourceAt(resource.coordinate) ===
        undefined
      ) {
        continue;
      }
      const center = gridToWorldCenter(resource.coordinate);
      const forageColor =
        resource.rewardId === "item.fiber"
          ? 0xb59b68
          : resource.rewardId === "item.herb"
            ? 0x6fa88b
            : resourceColors[resource.kind];
      const marker = this.add
        .circle(
          center.x,
          center.y,
          resource.kind === "ground-item" ? 13 : 20,
          forageColor,
        )
        .setStrokeStyle(3, 0xd8dfc3);
      layer.add(marker);
      this.resourceMarkers.set(resource.id, marker);
    }

    for (const threat of FOREST.threats) {
      if (this.defeatedThreatIds.includes(threat.id)) continue;
      const center = gridToWorldCenter(threat.coordinate);
      const marker = this.add
        .circle(
          center.x,
          center.y,
          18,
          threat.enemyId === "enemy.wolf" ? 0x9a6a4d : 0x704a78,
        )
        .setStrokeStyle(4, 0xe9b8a4);
      layer.add(marker);
      this.threatMarkers.set(threat.id, marker);
    }

    const poiStyles: Record<ForestPoiId, { color: number; label: string }> = {
      "poi.abandoned_camp": { color: 0xc18b50, label: "CAMP" },
      "poi.mira_event": { color: 0x5a9fa1, label: "MIRA" },
      "poi.mini_cave": { color: 0x705b88, label: "CAVE" },
      "poi.echo_site": { color: 0x9b75b5, label: "ECHO" },
    };
    for (const poi of FOREST.pois) {
      if (poi.id === "poi.echo_site" && this.activeEcho === undefined) {
        continue;
      }
      const center = gridToWorldCenter(poi.coordinate);
      const style = poiStyles[poi.id];
      const marker = this.add
        .rectangle(center.x, center.y, 46, 46, style.color)
        .setStrokeStyle(3, 0xf0dfb3);
      const label = this.add
        .text(center.x, center.y, style.label, {
          color: "#fff6dc",
          fontFamily: "system-ui, sans-serif",
          fontSize: "10px",
          fontStyle: "bold",
        })
        .setOrigin(0.5);
      layer.add([marker, label]);
      this.poiMarkers.set(poi.id, [marker, label]);
      const visible = this.isPoiRevealed(poi.id, poi.coordinate);
      marker.setVisible(visible);
      label.setVisible(visible);
      if (poi.id === "poi.echo_site") {
        this.echoMarker = [marker, label];
      }
    }

    this.selection = this.add
      .rectangle(0, 0, TILE_SIZE - 6, TILE_SIZE - 6)
      .setStrokeStyle(4, 0xf3d27a)
      .setVisible(false);
    layer.add(this.selection);
  }

  private drawInterface(layer: Phaser.GameObjects.Layer): void {
    const hud = this.add.rectangle(
      GAME_WIDTH / 2,
      HUD_HEIGHT / 2,
      GAME_WIDTH,
      HUD_HEIGHT,
      0x101917,
    );
    const hudTitle = this.add.text(24, 18, "EMBER • FOREST", {
      color: "#e8d9ac",
      fontFamily: "system-ui, sans-serif",
      fontSize: "22px",
      fontStyle: "bold",
    });
    this.saveStatusLabel = this.add
      .text(GAME_WIDTH - 24, 21, "SAVED", {
        color: "#71867b",
        fontFamily: "system-ui, sans-serif",
        fontSize: "12px",
        fontStyle: "bold",
      })
      .setOrigin(1, 0);
    const menuButton = this.add
      .rectangle(306, 29, 82, 34, 0x273a33)
      .setStrokeStyle(1, 0x587267)
      .setInteractive({ useHandCursor: true });
    const menuLabel = this.add
      .text(306, 29, "MENU", {
        color: "#a9bbb1",
        fontFamily: "system-ui, sans-serif",
        fontSize: "12px",
        fontStyle: "bold",
      })
      .setOrigin(0.5);
    menuButton.on("pointerdown", () => {
      void this.openMenu();
    });
    this.hudStatus = this.add.text(24, 51, "HP 100   ◇ NOURISHED   DAY 1 • 08:00", {
      color: "#a9bbb1",
      fontFamily: "system-ui, sans-serif",
      fontSize: "15px",
    });
    this.bagLabel = this.add
      .text(
        GAME_WIDTH - 24,
        51,
        `BAG ${this.inventory.usedSlots}/${this.inventory.capacity}`,
        {
        color: "#a9bbb1",
        fontFamily: "system-ui, sans-serif",
        fontSize: "15px",
        },
      )
      .setOrigin(1, 0);

    const trayY = HUD_HEIGHT + WORLD_VIEWPORT_HEIGHT;
    const tray = this.add.rectangle(
      GAME_WIDTH / 2,
      trayY + CONTEXT_TRAY_HEIGHT / 2,
      GAME_WIDTH,
      CONTEXT_TRAY_HEIGHT,
      0x17231f,
    );
    tray.setStrokeStyle(2, 0x445d52);
    this.contextLabel = this.add.text(24, trayY + 22, "แตะช่องในแผนที่เพื่อสำรวจ", {
      color: "#d5dfd8",
      fontFamily: "system-ui, sans-serif",
      fontSize: "20px",
    });
    this.actionButton = this.add
      .rectangle(414, trayY + 56, 164, 64, 0x8c6a31)
      .setInteractive({ useHandCursor: true });
    this.actionLabel = this.add
      .text(414, trayY + 56, "", {
        color: "#fff4d4",
        fontFamily: "system-ui, sans-serif",
        fontSize: "17px",
        fontStyle: "bold",
      })
      .setOrigin(0.5);
    this.cancelButton = this.add
      .rectangle(302, trayY + 56, 48, 64, 0x2c3c36)
      .setInteractive({ useHandCursor: true });
    this.cancelLabel = this.add
      .text(302, trayY + 56, "×", {
        color: "#c9d4cd",
        fontFamily: "system-ui, sans-serif",
        fontSize: "28px",
      })
      .setOrigin(0.5);
    this.actionButton.on("pointerdown", () => this.performContextAction());
    this.cancelButton.on("pointerdown", () => {
      this.activeTween?.stop();
      if (this.contextMode === "mira") {
        const result = this.mira.chooseLeave();
        this.contextLabel?.setText(result.message);
        this.contextMode = "none";
        this.miraSelected = false;
        this.setContextControls(null, false);
      } else if (this.contextMode === "cave") {
        this.contextMode = "none";
        this.caveSelected = false;
        this.contextLabel?.setText("ยังไม่เข้าถ้ำ");
        this.setContextControls(null, false);
      } else if (this.contextMode === "camp") {
        this.contextMode = "none";
        this.campSelected = false;
        this.contextLabel?.setText("ยกเลิกการพัก");
        this.setContextControls(null, false);
      } else {
        this.contextMode = "none";
        this.selectedThreatId = undefined;
        this.updateContext(this.interactionController.cancelSelection());
      }
    });

    const actionsY = GAME_HEIGHT - ACTION_ZONE_HEIGHT;
    const actions = this.add.rectangle(
      GAME_WIDTH / 2,
      actionsY + ACTION_ZONE_HEIGHT / 2,
      GAME_WIDTH,
      ACTION_ZONE_HEIGHT,
      0x0f1715,
    );
    const backpackButton = this.createFooterButton(
      68,
      actionsY + 74,
      112,
      "BACKPACK",
      () => this.openBackpack(),
    );
    const craftButton = this.createFooterButton(
      200,
      actionsY + 74,
      112,
      "CRAFT",
      () => this.openCrafting(),
    );
    const campButton = this.createFooterButton(
      332,
      actionsY + 74,
      112,
      "CAMP",
      () => this.openCamp(),
    );
    const journalButton = this.createFooterButton(
      464,
      actionsY + 74,
      112,
      "JOURNAL",
      () => this.openJournal(),
    );

    layer.add([
      hud,
      hudTitle,
      menuButton,
      menuLabel,
      this.saveStatusLabel,
      this.hudStatus,
      this.bagLabel,
      tray,
      this.contextLabel,
      this.cancelButton,
      this.cancelLabel,
      this.actionButton,
      this.actionLabel,
      actions,
      ...backpackButton,
      ...craftButton,
      ...campButton,
      ...journalButton,
    ]);
    this.updateContext(this.interactionController.getView(this.worldController.playerPosition));
    this.refreshHud();
  }

  private dispatchMoveCommand(coordinate: GridCoordinate, showMovementMessage: boolean): void {
    const center = gridToWorldCenter(coordinate);
    this.selection?.setPosition(center.x, center.y).setVisible(true);
    const plan = this.worldController.dispatch({ type: "move-to", target: coordinate });
    if (showMovementMessage || plan.status === "blocked") {
      this.contextLabel?.setText(plan.message);
    }
    this.activeTween?.stop();
    if (plan.status === "moving") {
      this.animateNextStep();
    }
  }

  private animateNextStep(): void {
    const movement = this.worldController.advanceMovement();
    if (movement.status === "blocked") {
      this.contextLabel?.setText(movement.message ?? "เส้นทางถูกปิดกั้น");
      this.updateContext(this.interactionController.getView(this.worldController.playerPosition));
      return;
    }

    const center = gridToWorldCenter(movement.position);
    this.activeTween = this.tweens.add({
      targets: this.playerMarker,
      x: center.x,
      y: center.y,
      duration: 130,
      ease: "Linear",
      onUpdate: () => {
        if (this.playerMarker !== undefined) {
          this.positionCamera(this.playerMarker.x, this.playerMarker.y);
        }
      },
      onComplete: () => {
        this.revealNearbyPois();
        if (movement.status === "step") {
          this.animateNextStep();
        } else {
          if (this.miraSelected) {
            this.contextLabel?.setText(this.mira.beginEncounter());
            this.setContextControls("ช่วย MIRA", true);
            return;
          }
          if (this.caveSelected) {
            this.contextLabel?.setText("Mini Cave\nพร้อมเข้าสำรวจ 3–5 ห้อง");
            this.setContextControls("เข้าถ้ำ", true);
            return;
          }
          if (this.echoSelected && this.activeEcho !== undefined) {
            this.contextLabel?.setText(
              `ECHO จาก LOOP ${this.activeEcho.sourceLoop}\nร่องรอยตอบสนองต่อการสัมผัส`,
            );
            this.setContextControls("ตรวจ ECHO", true);
            return;
          }
          if (this.campSelected) {
            const searched = this.keyEvents.includes(
              "searched_abandoned_camp",
            );
            this.contextLabel?.setText(
              searched
                ? "ถึง CAMP • เปิดคลังหรือพักได้จากเมนู CAMP"
                : "แคมป์ถูกทิ้งไว้อย่างเร่งรีบ • ค้นหาเบาะแส",
            );
            this.setContextControls(
              searched ? "เปิด CAMP" : "ค้นแคมป์",
              true,
            );
            return;
          }
          if (this.selectedThreatId !== undefined) {
            const threat = FOREST.threats.find(
              (candidate) => candidate.id === this.selectedThreatId,
            );
            this.contextLabel?.setText(
              `${threat?.enemyId.replace("enemy.", "").toUpperCase() ?? "ENEMY"} พร้อมโจมตี`,
            );
            this.setContextControls("เริ่มต่อสู้", true);
            return;
          }
          const view = this.interactionController.getView(movement.position);
          if (view.selectedId === null) {
            this.contextLabel?.setText(
              `ถึงช่อง ${movement.position.x}, ${movement.position.y}`,
            );
          } else {
            this.updateContext(view);
          }
        }
      },
    });
  }

  private gatherSelectedResource(): void {
    const view = this.interactionController.getView(this.worldController.playerPosition);
    if (!view.actionAvailable) {
      this.updateContext(view);
      return;
    }
    const requestId = `gather-${this.gatherRequestSequence}`;
    this.gatherRequestSequence += 1;
    const result = this.interactionController.gatherSelected(
      this.worldController.playerPosition,
      requestId,
    );
    if (result.status === "gathered" && result.resourceId !== undefined) {
      this.audio.play("gather");
      this.resourceMarkers.get(result.resourceId)?.setVisible(false);
      this.bagLabel?.setText(`BAG ${this.inventory.usedSlots}/${this.inventory.capacity}`);
      this.queueSave("important-loot");
    }
    this.contextLabel?.setText(result.message);
    this.setContextControls(null, false);
  }

  private performContextAction(): void {
    if (this.contextMode === "mira") {
      const result = this.mira.chooseHelp();
      this.contextLabel?.setText(result.message);
      if (result.ok) {
        this.contextMode = "none";
        this.miraSelected = false;
        this.setContextControls(null, false);
        this.queueSave("recruitment");
      }
      return;
    }
    if (this.contextMode === "cave") {
      void this.beginCave();
      return;
    }
    if (this.contextMode === "echo" && this.activeEcho !== undefined) {
      const result = this.echoes.inspectAndConsume(
        this.buildSaveData(),
        this.activeEcho.id,
      );
      this.persistedMeta = structuredClone(result.state.meta);
      const recovered =
        result.echo.item === null
          ? { ok: true as const }
          : this.inventory.add(
              result.echo.item.itemId,
              result.echo.item.amount,
            );
      this.contextLabel?.setText(
        recovered.ok
          ? result.text
          : `${result.text}\nกระเป๋าเต็ม ของเดิมสลายไป`,
      );
      this.bagLabel?.setText(
        `BAG ${this.inventory.usedSlots}/${this.inventory.capacity}`,
      );
      this.echoMarker?.forEach((marker) => marker.setVisible(false));
      this.unlockRelic("relic.ancient_compass");
      this.activeEcho = undefined;
      this.echoSelected = false;
      this.contextMode = "none";
      this.setContextControls(null, false);
      this.queueSave("important-loot");
      return;
    }
    if (this.contextMode === "camp" && this.campSelected) {
      if (!this.keyEvents.includes("searched_abandoned_camp")) {
        this.keyEvents.push("searched_abandoned_camp");
        this.unlockRelic("relic.ember_keeper");
        this.contextLabel?.setText(
          "พบ Ember Keeper • Campfire ใช้ Wood ลดลง 1",
        );
        this.queueSave("important-loot");
      } else {
        this.openCamp();
      }
      this.contextMode = "none";
      this.campSelected = false;
      this.setContextControls(null, false);
      return;
    }
    if (
      this.contextMode === "threat" &&
      this.selectedThreatId !== undefined
    ) {
      void this.beginForestCombat(this.selectedThreatId);
      return;
    }
    this.gatherSelectedResource();
  }

  private updateContext(view: ContextView): void {
    this.contextLabel?.setText(`${view.title}\n${view.detail}`);
    this.setContextControls(view.actionLabel, view.actionAvailable);
  }

  private setContextControls(label: string | null, available: boolean): void {
    const visible = label !== null;
    this.actionButton?.setVisible(visible).setAlpha(available ? 1 : 0.45);
    this.actionLabel?.setVisible(visible).setText(label ?? "");
    if (available) {
      this.actionButton?.setInteractive({ useHandCursor: true });
    } else {
      this.actionButton?.disableInteractive();
    }
    this.cancelButton?.setVisible(visible);
    this.cancelLabel?.setVisible(visible);
  }

  private positionCamera(playerX: number, playerY: number): void {
    if (this.worldCamera === undefined) {
      return;
    }
    const maxScrollX = WORLD_COLUMNS * TILE_SIZE - GAME_WIDTH;
    const maxScrollY = WORLD_ROWS * TILE_SIZE - WORLD_VIEWPORT_HEIGHT;
    this.worldCamera.scrollX = Phaser.Math.Clamp(playerX - GAME_WIDTH / 2, 0, maxScrollX);
    this.worldCamera.scrollY = Phaser.Math.Clamp(
      playerY - WORLD_VIEWPORT_HEIGHT * 0.62,
      0,
      maxScrollY,
    );
  }

  private refreshHud(): void {
    const survival = this.survival.snapshot;
    const weather = weatherAt(
      this.clock.totalMinutes,
      this.buildTags.includes("campfire"),
    );
    this.hudStatus?.setText(
      `HP ${Math.ceil(survival.health)}   ${nourishmentStatusLabel(
        this.survival.stage,
      )} ${survival.nourishment.toFixed(1)}   ${formatCalendarTime(this.clock.calendar)}\n${weather.label}${
        weather.exposureWarning === null
          ? ""
          : ` • ${weather.exposureWarning}`
      }`,
    );
  }

  private async beginCave(): Promise<void> {
    this.saveStatusLabel?.setText("SAVING…").setColor("#d7b66d");
    const recordedEntry = !this.keyEvents.includes("entered_cave");
    if (recordedEntry) {
      this.keyEvents.push("entered_cave");
    }
    try {
      await this.saves.save("combat-start", this.buildSaveData());
      const survival = this.survival.snapshot;
      this.saveStatusLabel?.setText("SAVED").setColor("#7fae96");
      this.scene.start("cave", {
        inventory: this.inventory.snapshot(),
        supply: {
          health: survival.health,
          nourishment: survival.nourishment,
          arrows: this.inventory.quantity("item.arrow"),
          bandages: this.inventory.quantity("item.bandage"),
        },
        equippedWeaponId: this.equippedWeaponId,
        relicIds: this.relicIds,
      });
    } catch {
      if (recordedEntry) {
        this.keyEvents = this.keyEvents.filter(
          (event) => event !== "entered_cave",
        );
      }
      this.saveStatusLabel
        ?.setText("SAVE FAILED")
        .setColor("#d27a72");
      this.contextLabel?.setText(
        "เข้าถ้ำไม่ได้ • ต้องบันทึกลูปให้สำเร็จก่อน",
      );
    }
  }

  private async beginForestCombat(threatId: string): Promise<void> {
    const threat = FOREST.threats.find(
      (candidate) => candidate.id === threatId,
    );
    if (threat === undefined) return;
    this.saveStatusLabel?.setText("SAVING…").setColor("#d7b66d");
    try {
      await this.saves.save("combat-start", this.buildSaveData());
      this.scene.start("combat", {
        inventory: this.inventory.snapshot(),
        health: this.survival.snapshot.health,
        equippedWeaponId: this.equippedWeaponId,
        relicIds: this.relicIds,
        enemyId: threat.enemyId as EnemyId,
        forestThreatId: threat.id,
      });
    } catch {
      this.contextLabel?.setText(
        "เริ่มต่อสู้ไม่ได้ • ต้องบันทึกลูปให้สำเร็จก่อน",
      );
      this.audio.play("warning");
    }
  }

  private async openMenu(): Promise<void> {
    this.saveStatusLabel?.setText("SAVING…").setColor("#d7b66d");
    try {
      await this.saves.save("manual", this.buildSaveData());
      this.scene.start("menu");
    } catch {
      this.saveStatusLabel
        ?.setText("SAVE FAILED")
        .setColor("#d27a72");
      this.contextLabel?.setText(
        "เปิดเมนูไม่ได้ • ต้องบันทึกลูปให้สำเร็จก่อน",
      );
    }
  }

  private queueSave(
    trigger:
      | "important-loot"
      | "combat-end"
      | "combat-start"
      | "recruitment"
      | "visibility-change"
      | "craft"
      | "camp-build"
      | "manual",
  ): void {
    this.saveStatusLabel?.setText("SAVING…").setColor("#d7b66d");
    void this.saves
      .save(trigger, this.buildSaveData())
      .then(() => {
        this.saveStatusLabel?.setText("SAVED").setColor("#7fae96");
        if (trigger === "manual") {
          this.contextLabel?.setText("บันทึกลูปปัจจุบันแล้ว");
        }
      })
      .catch(() => {
        this.saveStatusLabel?.setText("SAVE FAILED").setColor("#d27a72");
        this.contextLabel?.setText(
          "บันทึกไม่สำเร็จ • เกมยังเล่นต่อได้และจะลองใหม่ครั้งถัดไป",
        );
      });
  }

  private buildSaveData(): GameSaveData {
    const survival = this.survival.snapshot;
    const mira = this.mira.snapshot;
    return {
      schemaVersion: 1,
      savedAt: new Date().toISOString(),
      meta: structuredClone(this.persistedMeta),
      run: {
        runId: this.persistedRun?.runId ?? "run-ember-demo-001",
        seed: this.persistedRun?.seed ?? FOREST_SEED,
        status: "active",
        gameMinutes: this.clock.totalMinutes,
        player: {
          coordinate: { ...this.worldController.playerPosition },
          health: survival.health,
          nourishment: survival.nourishment,
          inventory: this.inventory.snapshot().map((stack) => ({ ...stack })),
          equippedWeaponId: this.equippedWeaponId,
        },
        world: {
          currentRegionId:
            this.persistedRun?.world.currentRegionId ??
            "region.temperate_forest",
          random: {
            ...(this.persistedRun?.world.random ?? FOREST_RANDOM.snapshot),
          },
          gatheredResourceIds: [
            ...this.interactionController.gatheredResourceIds,
          ],
          defeatedThreatIds: [...this.defeatedThreatIds],
        },
        mira: {
          ...mira,
          capabilityTags: [...mira.capabilityTags],
        },
        campStorage: this.campStorage.snapshot.map((stack) => ({
          ...stack,
        })),
        relicIds: [...this.relicIds],
        buildTags: [...this.buildTags],
        keyEvents: [...this.keyEvents],
      },
    };
  }

  private createFooterButton(
    x: number,
    y: number,
    width: number,
    label: string,
    action: () => void,
  ): [Phaser.GameObjects.Rectangle, Phaser.GameObjects.Text] {
    const button = this.add
      .rectangle(x, y, width, 64, 0x1b2a26)
      .setStrokeStyle(2, 0x3b5148)
      .setInteractive({ useHandCursor: true });
    const text = this.add
      .text(x, y, label, {
        color: "#91a69b",
        fontFamily: "system-ui, sans-serif",
        fontSize: "14px",
        fontStyle: "bold",
      })
      .setOrigin(0.5);
    button.on("pointerdown", action);
    return [button, text];
  }

  private openCamp(): void {
    this.closeOverlay();
    this.overlayOpen = true;
    this.addOverlayFrame("CAMP");
    const nearCamp = this.isNearCamp();
    const campfireReady = this.buildTags.includes("campfire");
    const storageLines = this.campStorage.snapshot.map(
      (stack) =>
        `${stack.itemId.replace("item.", "").toUpperCase()} ×${stack.amount}`,
    );
    const body = this.add.text(
      48,
      170,
      [
        nearCamp
          ? "คุณอยู่ที่แคมป์"
          : "ต้องยืนข้าง CAMP เพื่อใช้คลังและพัก",
        campfireReady
          ? "Campfire: พร้อมใช้งาน"
          : "Campfire: ยังไม่ได้สร้าง",
        `STORAGE ${this.campStorage.usedSlots}/${this.campStorage.capacity}`,
        "",
        ...(storageLines.length > 0
          ? storageLines
          : ["คลังแคมป์ยังว่าง"]),
      ].join("\n"),
      {
        color: "#c9d7cf",
        fontFamily: "system-ui, sans-serif",
        fontSize: "18px",
        lineSpacing: 8,
      },
    );
    this.overlayObjects.push(body);
    this.uiLayer?.add(body);
    this.addOverlayAction(
      142,
      670,
      210,
      "STORE MATERIALS",
      nearCamp,
      () => this.storeMaterialsAtCamp(),
    );
    this.addOverlayAction(
      398,
      670,
      210,
      "TAKE ALL",
      nearCamp && this.campStorage.snapshot.length > 0,
      () => this.takeAllFromCamp(),
    );
    this.addOverlayAction(
      270,
      760,
      466,
      campfireReady ? "REST 2 HOURS" : "NEED CAMPFIRE",
      nearCamp && campfireReady,
      () => this.restAtCamp(),
    );
  }

  private openJournal(): void {
    this.closeOverlay();
    this.overlayOpen = true;
    this.addOverlayFrame("JOURNAL");
    const mira = this.mira.snapshot;
    const objective = !this.buildTags.includes("campfire")
      ? "หา Wood/Stone และสร้าง Campfire"
      : mira.status !== "recruited"
        ? "ตามหาและช่วย Mira"
        : !this.buildTags.includes("poison")
          ? "สร้าง Alchemy Station และ Poison Coating"
          : "เตรียม Supply แล้วสำรวจ Mini Cave";
    const relicLines =
      this.relicIds.length === 0
        ? ["ยังไม่พบ Relic"]
        : this.relicIds.map((id) => `• ${relicById(id).name}`);
    const recentEvents = this.keyEvents.slice(-6).map(
      (event) => `• ${event.replaceAll("_", " ")}`,
    );
    const body = this.add.text(
      44,
      160,
      [
        `CURRENT OBJECTIVE\n${objective}`,
        "",
        `MIRA: ${mira.status.toUpperCase()} • TRUST ${mira.trust}/3`,
        `BUILD: ${this.buildTags.join(" + ") || "ยังไม่มี"}`,
        "",
        "RELICS",
        ...relicLines,
        "",
        `CHRONICLES: ${this.persistedMeta.chronicles?.length ?? 0}`,
        `LOOP: ${this.persistedMeta.loopNumber} • EMBER ${this.persistedMeta.ember}`,
        "",
        "RECENT EVENTS",
        ...(recentEvents.length > 0 ? recentEvents : ["ยังไม่มีเหตุการณ์สำคัญ"]),
      ].join("\n"),
      {
        color: "#c9d7cf",
        fontFamily: "system-ui, sans-serif",
        fontSize: "17px",
        lineSpacing: 5,
        wordWrap: { width: 448 },
      },
    );
    this.overlayObjects.push(body);
    this.uiLayer?.add(body);
    this.addOverlayAction(270, 770, 466, "SAVE JOURNEY", true, () => {
      this.closeOverlay();
      this.queueSave("manual");
    });
  }

  private addOverlayAction(
    x: number,
    y: number,
    width: number,
    labelText: string,
    enabled: boolean,
    action: () => void,
  ): void {
    const button = this.add
      .rectangle(x, y, width, 62, enabled ? 0x73572f : 0x303a36)
      .setStrokeStyle(2, enabled ? 0xb89455 : 0x53615b);
    const label = this.add
      .text(x, y, labelText, {
        color: enabled ? "#fff0ca" : "#78847e",
        fontFamily: "system-ui, sans-serif",
        fontSize: "15px",
        fontStyle: "bold",
      })
      .setOrigin(0.5);
    if (enabled) {
      button
        .setInteractive({ useHandCursor: true })
        .on("pointerdown", action);
    }
    this.overlayObjects.push(button, label);
    this.uiLayer?.add([button, label]);
  }

  private isNearCamp(): boolean {
    const player = this.worldController.playerPosition;
    return (
      Math.abs(player.x - CAMP_POI.coordinate.x) +
        Math.abs(player.y - CAMP_POI.coordinate.y) <=
      1
    );
  }

  private storeMaterialsAtCamp(): void {
    const materialIds = [
      "item.wood",
      "item.stone",
      "item.fiber",
      "item.herb",
      "item.venom_gland",
    ];
    let moved = 0;
    for (const itemId of materialIds) {
      const amount = this.inventory.quantity(itemId);
      if (amount > 0 && this.campStorage.deposit(this.inventory, itemId, amount).ok) {
        moved += amount;
      }
    }
    this.finishCampTransfer(
      moved > 0
        ? `เก็บวัตถุดิบ ${moved} ชิ้นไว้ที่ CAMP`
        : "ไม่มีวัตถุดิบที่ย้ายเข้าคลังได้",
    );
  }

  private takeAllFromCamp(): void {
    let moved = 0;
    for (const stack of [...this.campStorage.snapshot]) {
      if (
        this.campStorage.withdraw(
          this.inventory,
          stack.itemId,
          stack.amount,
        ).ok
      ) {
        moved += stack.amount;
      }
    }
    this.finishCampTransfer(
      moved > 0
        ? `นำของ ${moved} ชิ้นกลับเข้ากระเป๋า`
        : "กระเป๋าไม่มีพื้นที่พอ",
    );
  }

  private finishCampTransfer(message: string): void {
    this.closeOverlay();
    this.bagLabel?.setText(
      `BAG ${this.inventory.usedSlots}/${this.inventory.capacity}`,
    );
    this.contextLabel?.setText(message);
    this.keyEvents.push("used_camp_storage");
    this.queueSave("camp-build");
  }

  private restAtCamp(): void {
    const before = this.survival.snapshot;
    this.clock.advance(120, "rest");
    const healed = this.survival.restoreHealth(30);
    const nourishmentSpent = Math.max(
      0,
      before.nourishment - this.survival.snapshot.nourishment,
    );
    this.closeOverlay();
    this.contextLabel?.setText(
      `พัก 2 ชั่วโมง • ฟื้น HP ${healed.toFixed(0)} • ใช้อาหาร ${nourishmentSpent.toFixed(1)}`,
    );
    this.refreshHud();
    this.keyEvents.push("rested_at_camp");
    this.queueSave("camp-build");
  }

  private unlockRelic(id: RelicId): void {
    if (!this.relicIds.includes(id)) {
      this.relicIds.push(id);
      this.keyEvents.push(`found_${id.replace("relic.", "")}`);
      this.persistedMeta.discoveredRelicIds = [
        ...new Set([
          ...(this.persistedMeta.discoveredRelicIds ?? []),
          id,
        ]),
      ];
      this.audio.play("relic");
      if (id === "relic.ancient_compass") {
        for (const markers of this.poiMarkers.values()) {
          markers.forEach((marker) => marker.setVisible(true));
        }
      }
    }
  }

  private isPoiRevealed(
    poiId: ForestPoiId,
    coordinate: GridCoordinate,
  ): boolean {
    return (
      this.relicIds.includes("relic.ancient_compass") ||
      this.keyEvents.includes(`discovered_${poiId}`) ||
      manhattanDistance(
        this.worldController.playerPosition,
        coordinate,
      ) <= 4
    );
  }

  private revealNearbyPois(): void {
    for (const poi of FOREST.pois) {
      if (
        manhattanDistance(
          this.worldController.playerPosition,
          poi.coordinate,
        ) <= 4
      ) {
        const event = `discovered_${poi.id}`;
        if (!this.keyEvents.includes(event)) {
          this.keyEvents.push(event);
        }
        this.poiMarkers
          .get(poi.id)
          ?.forEach((marker) => marker.setVisible(true));
      }
    }
  }

  private ingredientsForRecipe(
    recipeId: string,
    ingredients: readonly ItemAmount[],
  ): ItemAmount[] {
    if (recipeId !== "recipe.campfire") {
      return ingredients.map((item) => ({ ...item }));
    }
    return ingredients.map((item) => ({
      ...item,
      amount:
        item.itemId === "item.wood"
          ? campfireWoodCost(item.amount, this.relicIds)
          : item.amount,
    }));
  }

  private openBackpack(): void {
    this.closeOverlay();
    this.overlayOpen = true;
    this.addOverlayFrame("BACKPACK");
    const lines = this.inventory.snapshot().map(
      (stack) =>
        `${stack.itemId.replace("item.", "").toUpperCase()}  ×${stack.amount}`,
    );
    const body = this.add.text(
      52,
      180,
      (lines.length > 0 ? lines : ["กระเป๋ายังว่าง"]).join("\n\n"),
      {
        color: "#c9d7cf",
        fontFamily: "system-ui, sans-serif",
        fontSize: "19px",
        lineSpacing: 6,
      },
    );
    const equipped = this.add.text(
      52,
      680,
      `EQUIPPED: ${this.equippedWeaponId.replace("item.", "").toUpperCase()}`,
      {
        color: "#ead8a9",
        fontFamily: "system-ui, sans-serif",
        fontSize: "18px",
        fontStyle: "bold",
      },
    );
    this.overlayObjects.push(body, equipped);
    this.uiLayer?.add([body, equipped]);
    const survival = this.survival.snapshot;
    const itemActions = [
      {
        x: 150,
        itemId: "item.berry",
        label: "EAT BERRY",
        enabled:
          this.inventory.quantity("item.berry") > 0 &&
          survival.nourishment < 100,
      },
      {
        x: 390,
        itemId: "item.bandage",
        label: "USE BANDAGE",
        enabled:
          this.inventory.quantity("item.bandage") > 0 &&
          survival.health < 100,
      },
    ] as const;
    itemActions.forEach((action) => {
      const button = this.add
        .rectangle(
          action.x,
          610,
          190,
          58,
          action.enabled ? 0x315947 : 0x303a36,
        )
        .setStrokeStyle(2, action.enabled ? 0x7da58f : 0x53615b);
      const label = this.add
        .text(action.x, 610, action.enabled ? action.label : `${action.label} • FULL`, {
          color: action.enabled ? "#d7ecdf" : "#78847e",
          fontFamily: "system-ui, sans-serif",
          fontSize: "14px",
          fontStyle: "bold",
        })
        .setOrigin(0.5);
      if (action.enabled) {
        button
          .setInteractive({ useHandCursor: true })
          .on("pointerdown", () => this.useSurvivalItem(action.itemId));
      }
      this.overlayObjects.push(button, label);
      this.uiLayer?.add([button, label]);
    });
    const ownedWeapons: WeaponId[] = ["item.sword", "item.bow"].filter(
      (weaponId) => this.inventory.quantity(weaponId) > 0,
    ) as WeaponId[];
    ownedWeapons.forEach((weaponId, index) => {
      const x = ownedWeapons.length === 1 ? 270 : 150 + index * 240;
      const selected = weaponId === this.equippedWeaponId;
      const button = this.add
        .rectangle(x, 750, 190, 62, selected ? 0x426753 : 0x73572f)
        .setStrokeStyle(2, selected ? 0x95bda8 : 0xb89455)
        .setInteractive({ useHandCursor: true });
      const label = this.add
        .text(
          x,
          750,
          selected
            ? `${weaponId.replace("item.", "").toUpperCase()} EQUIPPED`
            : `EQUIP ${weaponId.replace("item.", "").toUpperCase()}`,
          {
            color: "#fff0ca",
            fontFamily: "system-ui, sans-serif",
            fontSize: "15px",
            fontStyle: "bold",
          },
        )
        .setOrigin(0.5);
      button.on("pointerdown", () => this.equipWeapon(weaponId));
      this.overlayObjects.push(button, label);
      this.uiLayer?.add([button, label]);
    });
  }

  private equipWeapon(weaponId: WeaponId): void {
    if (this.inventory.quantity(weaponId) < 1) return;
    this.equippedWeaponId = weaponId;
    this.keyEvents.push(`equipped_${weaponId}`);
    this.contextLabel?.setText(
      `ติดตั้ง ${weaponId.replace("item.", "")} สำหรับการต่อสู้`,
    );
    this.closeOverlay();
    this.queueSave("manual");
  }

  private useSurvivalItem(itemId: "item.berry" | "item.bandage"): void {
    const removal = this.inventory.remove(itemId, 1);
    if (!removal.ok) return;
    const restored =
      itemId === "item.berry"
        ? this.survival.restoreNourishment(15)
        : this.survival.restoreHealth(20);
    if (restored <= 0) {
      this.inventory.add(itemId, 1);
      return;
    }
    this.refreshHud();
    this.bagLabel?.setText(
      `BAG ${this.inventory.usedSlots}/${this.inventory.capacity}`,
    );
    this.contextLabel?.setText(
      itemId === "item.berry"
        ? `กิน Berry • ฟื้นอาหาร ${restored.toFixed(1)}`
        : `ใช้ Bandage • ฟื้น HP ${restored.toFixed(0)}`,
    );
    this.keyEvents.push(`used_${itemId}`);
    this.closeOverlay();
    this.queueSave("important-loot");
  }

  private openCrafting(): void {
    this.closeOverlay();
    this.overlayOpen = true;
    this.addOverlayFrame("CRAFTING");
    recipeRegistry.all().forEach((recipe, index) => {
      const y = 188 + index * 72;
      const stationAvailable = this.isStationAvailable(recipe.station);
      const effectiveIngredients = this.ingredientsForRecipe(
        recipe.id,
        recipe.ingredients,
      );
      const ingredients = effectiveIngredients
        .map(
          (item) =>
            `${item.itemId.replace("item.", "")} ${this.inventory.quantity(item.itemId)}/${item.amount}`,
        )
        .join(" • ");
      const title = this.add.text(48, y - 18, recipe.name, {
        color: stationAvailable ? "#ecd9aa" : "#7b8982",
        fontFamily: "system-ui, sans-serif",
        fontSize: "18px",
        fontStyle: "bold",
      });
      const detail = this.add.text(
        48,
        y + 8,
        stationAvailable
          ? `${recipe.station.toUpperCase()} • ${ingredients || "construction"}`
          : `LOCKED • ต้องสร้าง ${recipe.station}`,
        {
          color: "#93a69c",
          fontFamily: "system-ui, sans-serif",
          fontSize: "13px",
        },
      );
      const button = this.add
        .rectangle(454, y, 104, 48, stationAvailable ? 0x73572f : 0x303a36)
        .setInteractive({ useHandCursor: stationAvailable });
      const buttonText = this.add
        .text(454, y, stationAvailable ? "CRAFT" : "LOCKED", {
          color: stationAvailable ? "#fff0ca" : "#78847e",
          fontFamily: "system-ui, sans-serif",
          fontSize: "13px",
          fontStyle: "bold",
        })
        .setOrigin(0.5);
      if (stationAvailable) {
        button.on("pointerdown", () => this.craftRecipe(recipe.id, recipe.station));
      } else {
        button.disableInteractive();
      }
      this.overlayObjects.push(title, detail, button, buttonText);
      this.uiLayer?.add([title, detail, button, buttonText]);
    });
  }

  private craftRecipe(recipeId: string, station: CraftingStation): void {
    const result = this.crafting.craft(recipeId, {
      station,
      npcTags: this.mira.snapshot.capabilityTags,
      knownBlueprintIds: this.persistedMeta.knownBlueprintIds,
      ingredientOverrides: this.ingredientsForRecipe(
        recipeId,
        recipeRegistry.get(recipeId).ingredients,
      ),
    });
    if (!result.ok) {
      this.audio.play("warning");
      this.contextLabel?.setText(result.message);
      this.closeOverlay();
      return;
    }
    const tagByRecipe: Record<string, string | undefined> = {
      "recipe.campfire": "campfire",
      "recipe.workbench": "workbench",
      "recipe.alchemy_station": "alchemy_station",
      "recipe.sword": "sword",
      "recipe.bow": "bow",
      "recipe.poison_coating": "poison",
    };
    const tag = tagByRecipe[recipeId];
    if (tag !== undefined && !this.buildTags.includes(tag)) {
      this.buildTags.push(tag);
    }
    this.keyEvents.push(`crafted_${recipeId}`);
    this.bagLabel?.setText(
      `BAG ${this.inventory.usedSlots}/${this.inventory.capacity}`,
    );
    this.contextLabel?.setText(
      `คราฟต์ ${recipeId.replace("recipe.", "")} สำเร็จ • ใช้เวลา ${result.event.minutesAdvanced} นาที`,
    );
    this.audio.play("confirm");
    this.closeOverlay();
    this.queueSave("craft");
  }

  private isStationAvailable(station: CraftingStation): boolean {
    return (
      station === "field" ||
      (station === "workbench" && this.buildTags.includes("workbench")) ||
      (station === "alchemy" && this.buildTags.includes("alchemy_station"))
    );
  }

  private addOverlayFrame(title: string): void {
    const shade = this.add.rectangle(
      GAME_WIDTH / 2,
      GAME_HEIGHT / 2,
      GAME_WIDTH,
      GAME_HEIGHT,
      0x07100d,
      0.9,
    );
    const panel = this.add
      .rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2, 500, 820, 0x15241f)
      .setStrokeStyle(3, 0x6c897a);
    const heading = this.add.text(36, 78, title, {
      color: "#ead8a9",
      fontFamily: "system-ui, sans-serif",
      fontSize: "27px",
      fontStyle: "bold",
    });
    const closeButton = this.add
      .rectangle(486, 95, 58, 58, 0x34453e)
      .setInteractive({ useHandCursor: true });
    const closeText = this.add
      .text(486, 95, "×", {
        color: "#d3ddd7",
        fontFamily: "system-ui, sans-serif",
        fontSize: "28px",
      })
      .setOrigin(0.5);
    closeButton.on("pointerdown", () => this.closeOverlay());
    this.overlayObjects.push(shade, panel, heading, closeButton, closeText);
    this.uiLayer?.add([shade, panel, heading, closeButton, closeText]);
  }

  private closeOverlay(): void {
    this.overlayObjects.forEach((object) => object.destroy());
    this.overlayObjects = [];
    this.overlayOpen = false;
    this.suppressWorldPointerUntil = this.time.now + 100;
  }
}

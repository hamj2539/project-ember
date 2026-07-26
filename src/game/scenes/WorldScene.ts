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
} from "../domain/resources";
import { Inventory } from "../domain/inventory";
import { itemRegistry } from "../data/itemRegistry";
import {
  GameClock,
  formatCalendarTime,
  type TimeAdvanceReason,
} from "../domain/gameClock";
import {
  SurvivalController,
  nourishmentStatusLabel,
  projectedCriticalDamage,
} from "../domain/survival";
import type { CombatResult } from "../domain/tacticalCombat";
import type { EnemyId } from "../domain/tacticalCombat";
import {
  SeededForestGenerator,
  forestMapCode,
  isForestWalkable,
  type BiomeId,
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
import { biomeHazardAt, hazardDamage } from "../domain/biomeHazards";
import {
  campaignEndingIdFromEvents,
  nextStoryEvent,
} from "../domain/storyCampaign";
import {
  REGION_ROUTE,
  canAdvanceRegion,
  createRegionProgress,
  regionDisplayName,
  regionSeed,
  type RegionProgress,
} from "../domain/regionProgression";
import { resolveRouteConsequence } from "../domain/routeConsequences";
import {
  summarizeTravel,
  travelRouteOptions,
  type TravelRouteId,
} from "../domain/travel";
import { travelEncounter } from "../domain/travelEncounters";
import { projectRouteJournal } from "../domain/routeJournal";
import {
  canChooseRegionalEvent,
  regionalEventChoice,
  regionalEventForPoi,
  type RegionalEventChoice,
} from "../domain/regionalEvents";
import { regionReadiness } from "../domain/regionObjectives";
import { SaveCoordinator } from "../application/SaveCoordinator";
import {
  loadPreferences,
  scaledFontSize,
  type GamePreferences,
} from "../infrastructure/preferences";
import {
  IndexedDbSaveStorage,
  SaveRepository,
  type GameSaveData,
} from "../infrastructure/saveRepository";

const PLAYER_START: Readonly<GridCoordinate> = { x: 7, y: 12 };
const DEFAULT_FOREST_SEED = "ember-loop-1";
let forestSeed = DEFAULT_FOREST_SEED;
let forestRandom = new SeededRandom(forestSeed);
let FOREST = new SeededForestGenerator(forestRandom).generate(forestSeed);
let MIRA_POI = FOREST.pois.find((poi) => poi.id === "poi.mira_event");
let REGIONAL_POI = FOREST.pois.find(
  (poi) =>
    poi.id === "poi.ash_shrine" || poi.id === "poi.sunken_archive",
);
let CAVE_POI = FOREST.pois.find((poi) => poi.id === "poi.mini_cave")!;
let ECHO_POI = FOREST.pois.find((poi) => poi.id === "poi.echo_site")!;
let CAMP_POI = FOREST.pois.find((poi) => poi.id === "poi.abandoned_camp")!;

function configureForest(
  seed: string,
  biomeId = REGION_ROUTE[0]!.biomeId,
): void {
  if (seed === forestSeed) {
    return;
  }
  forestSeed = seed;
  forestRandom = new SeededRandom(seed);
  FOREST = new SeededForestGenerator(forestRandom).generate(seed, biomeId);
  MIRA_POI = FOREST.pois.find((poi) => poi.id === "poi.mira_event");
  REGIONAL_POI = FOREST.pois.find(
    (poi) =>
      poi.id === "poi.ash_shrine" || poi.id === "poi.sunken_archive",
  );
  CAVE_POI = FOREST.pois.find((poi) => poi.id === "poi.mini_cave")!;
  ECHO_POI = FOREST.pois.find((poi) => poi.id === "poi.echo_site")!;
  CAMP_POI = FOREST.pois.find((poi) => poi.id === "poi.abandoned_camp")!;
}

export class WorldScene extends Phaser.Scene {
  private selection?: Phaser.GameObjects.Rectangle;
  private contextLabel?: Phaser.GameObjects.Text;
  private hudStatus?: Phaser.GameObjects.Text;
  private bagLabel?: Phaser.GameObjects.Text;
  private saveStatusLabel?: Phaser.GameObjects.Text;
  private overlayOpen = false;
  private suppressWorldPointerUntil = 0;
  private overlayObjects: Phaser.GameObjects.GameObject[] = [];
  private playerMarker?: Phaser.GameObjects.Image;
  private worldCamera?: Phaser.Cameras.Scene2D.Camera;
  private uiLayer?: Phaser.GameObjects.Layer;
  private activeTween?: Phaser.Tweens.Tween;
  private actionButton?: Phaser.GameObjects.Rectangle;
  private actionLabel?: Phaser.GameObjects.Text;
  private cancelButton?: Phaser.GameObjects.Rectangle;
  private cancelLabel?: Phaser.GameObjects.Text;
  private readonly resourceMarkers = new Map<string, Phaser.GameObjects.Image>();
  private readonly threatMarkers = new Map<string, Phaser.GameObjects.Image>();
  private readonly poiMarkers = new Map<
    ForestPoiId,
    Array<Phaser.GameObjects.Image | Phaser.GameObjects.Text>
  >();
  private gatherRequestSequence = 0;
  private contextMode:
    | "none"
    | "gather"
    | "mira"
    | "cave"
    | "echo"
    | "camp"
    | "regional-event"
    | "threat" = "none";
  private selectedRegionalPoiId?:
    | "poi.ash_shrine"
    | "poi.sunken_archive";
  private miraSelected = false;
  private caveSelected = false;
  private echoSelected = false;
  private campSelected = false;
  private echoPreviewed = false;
  private selectedThreatId?: string;
  private activeEcho?: NonNullable<GameSaveData["meta"]["echoes"]>[number];
  private echoMarker?: Array<
    Phaser.GameObjects.Image | Phaser.GameObjects.Text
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
  private interactionController = new ContextInteractionController(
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
  private currentRegionIndex = 0;
  private regionProgress: RegionProgress[] = [];
  private equippedWeaponId: WeaponId = "item.sword";
  private subscriptionsBound = false;
  private combatReturnMessage: string | null = null;
  private preferences: GamePreferences = loadPreferences();
  private keyboardHandler?: (event: KeyboardEvent) => void;

  constructor() {
    super("world");
  }

  init(data: {
    combatResult?: CombatResult;
    combatInventorySpent?: {
      arrows: number;
      bandages: number;
      poisonCoatings: number;
      sharpeningOils: number;
      antidotes: number;
    };
    dungeonResult?: DungeonResult;
    dungeonLoot?: readonly ItemAmount[];
    dungeonRelicIds?: readonly string[];
    forestThreatId?: string;
    startingInventory?: readonly ItemAmount[];
    persistedMeta?: GameSaveData["meta"];
    restoredState?: GameSaveData;
    travelMessage?: string;
  }): void {
    const incomingRun = data.restoredState?.run;
    if (incomingRun !== null && incomingRun !== undefined) {
      this.currentRegionIndex = incomingRun.world.currentRegionIndex ?? 0;
      this.regionProgress = structuredClone(
        incomingRun.world.regionProgress ?? [],
      );
      const region = REGION_ROUTE[this.currentRegionIndex] ?? REGION_ROUTE[0]!;
      configureForest(
        regionSeed(incomingRun.seed, this.currentRegionIndex),
        region.biomeId,
      );
      this.interactionController = new ContextInteractionController(
        FOREST.resources,
        this.inventory,
        this.clock,
      );
    }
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
        const savedRegion = this.regionProgress.find(
          (region) => region.regionId === REGION_ROUTE[this.currentRegionIndex]?.id,
        );
        this.interactionController.restoreGathered(
          savedRegion?.gatheredResourceIds ??
            run.world.gatheredResourceIds ??
            [],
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
          ...(savedRegion?.defeatedThreatIds ??
            run.world.defeatedThreatIds ??
            []),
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
        if (spent.sharpeningOils > 0) {
          this.inventory.remove("item.sharpening_oil", spent.sharpeningOils);
        }
        if (spent.antidotes > 0) {
          this.inventory.remove("item.mire_antidote", spent.antidotes);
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
        const defeatedThreat = FOREST.threats.find(
          (threat) => threat.id === data.forestThreatId,
        );
        if (defeatedThreat?.enemyId === "enemy.wolf") {
          this.inventory.add("item.wolf_fang", 1);
          this.keyEvents.push("loot_wolf_fang");
        } else if (defeatedThreat?.enemyId === "enemy.spider") {
          this.inventory.add("item.venom_gland", 1);
          this.keyEvents.push("loot_venom_gland");
        } else if (defeatedThreat?.enemyId === "enemy.boar") {
          this.inventory.add("item.wolf_fang", 1);
          this.keyEvents.push("story_blood_on_the_ash");
        } else if (defeatedThreat?.enemyId === "enemy.ember_wraith") {
          this.inventory.add("item.herb", 2);
          this.keyEvents.push("story_wraith_whisper");
        } else if (defeatedThreat?.enemyId === "enemy.mire_stalker") {
          this.inventory.add("item.fiber", 2);
          this.keyEvents.push("story_sunken_road");
        } else if (defeatedThreat?.enemyId === "enemy.bog_leech") {
          this.inventory.add("item.venom_gland", 1);
          this.keyEvents.push("story_blackwater_bite");
        }
        this.keyEvents.push(`defeated_${data.forestThreatId}`);
      }
      this.queueSave("combat-end");
    }
    this.combatReturnMessage =
      data.dungeonResult !== undefined
        ? `กลับจากถ้ำพร้อม loot ${data.dungeonResult.lootKept.length} ชนิด`
        : data.combatResult === undefined
          ? (data.travelMessage ?? null)
        : data.combatResult.outcome === "victory"
          ? `ชนะการต่อสู้ใน ${data.combatResult.rounds} รอบ`
          : `พ่ายแพ้ • ${data.combatResult.causeOfDefeatId ?? "ไม่ทราบสาเหตุ"}`;
  }

  create(): void {
    this.preferences = loadPreferences();
    this.audio.setEnabled(this.preferences.audioEnabled);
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
      this.selectedRegionalPoiId = undefined;
      if (
        MIRA_POI !== undefined &&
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
      if (
        REGIONAL_POI !== undefined &&
        isSameCoordinate(coordinate, REGIONAL_POI.coordinate)
      ) {
        this.interactionController.cancelSelection();
        this.contextMode = "regional-event";
        this.selectedRegionalPoiId = REGIONAL_POI.id as
          | "poi.ash_shrine"
          | "poi.sunken_archive";
        const event = regionalEventForPoi(this.selectedRegionalPoiId);
        const resolved = this.keyEvents.includes(event.eventId);
        this.contextLabel?.setText(
          `${event.title}\n${resolved ? "สำรวจแล้วในลูปนี้" : "กำลังเข้าไปตรวจสอบ"}`,
        );
        this.setContextControls(resolved ? null : "สำรวจ", false);
        this.dispatchMoveCommand(coordinate, false);
        return;
      }
      if (isSameCoordinate(coordinate, CAVE_POI.coordinate)) {
        this.interactionController.cancelSelection();
        this.contextMode = "cave";
        this.caveSelected = true;
        this.miraSelected = false;
        const travelling = canAdvanceRegion(this.currentRegionIndex);
        this.contextLabel?.setText(
          travelling
            ? `เส้นทางสู่ ${regionDisplayName(
                this.currentRegionIndex + 1,
              )}\nกำลังเดินไปยังชายแดน`
            : "ทางเข้าถ้ำ\nกำลังเดินไปยังปากถ้ำ",
        );
        this.setContextControls(
          travelling ? "เดินทางต่อ" : "เข้าถ้ำ",
          false,
        );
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
        this.echoPreviewed = false;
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

    this.bindKeyboardControls();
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
      if (this.keyboardHandler !== undefined) {
        this.input.keyboard?.off("keydown", this.keyboardHandler);
        this.keyboardHandler = undefined;
      }
      this.selection = undefined;
      this.contextLabel = undefined;
      this.hudStatus = undefined;
      this.bagLabel = undefined;
      this.saveStatusLabel = undefined;
      this.playerMarker = undefined;
      this.worldCamera = undefined;
      this.uiLayer = undefined;
      this.activeTween = undefined;
      this.actionButton = undefined;
      this.actionLabel = undefined;
      this.cancelButton = undefined;
      this.cancelLabel = undefined;
      this.echoMarker = undefined;
      this.resourceMarkers.clear();
      this.threatMarkers.clear();
      this.poiMarkers.clear();
      this.overlayObjects = [];
      this.overlayOpen = false;
    });
    if (!this.subscriptionsBound) {
      this.clock.subscribe((event) => {
        this.applyRegionalHazard(event.deltaMinutes);
        this.refreshHud();
      });
      this.survival.subscribe(() => this.refreshHud());
      this.subscriptionsBound = true;
    }
    syncClockPause();
    const storyEvent = nextStoryEvent({
      loopNumber: this.persistedMeta.loopNumber,
      biomeId: FOREST.biomeId,
      keyEvents: this.keyEvents,
      miraRecruited: this.mira.snapshot.status === "recruited",
      enteredCave: this.keyEvents.includes("entered_cave"),
      previousEndingId: campaignEndingIdFromEvents(
        this.persistedMeta.chronicles?.at(-1)?.keyEvents ?? [],
      ),
    });
    if (storyEvent !== null && this.combatReturnMessage === null) {
      this.keyEvents.push(`viewed_${storyEvent.id.replace(".", "_")}`);
      this.combatReturnMessage =
        `${storyEvent.title} • ${storyEvent.text}`;
    }
    if (this.combatReturnMessage !== null) {
      this.contextLabel?.setText(this.combatReturnMessage);
    } else {
      this.contextLabel?.setText(
        `${REGION_ROUTE[this.currentRegionIndex]!.id
          .replace("region.", "")
          .replaceAll("_", " ")
          .toUpperCase()} • LOOP ${this.persistedMeta.loopNumber}\nMAP ${forestMapCode(forestSeed)}`,
      );
    }
    this.revealNearbyPois();
  }

  private bindKeyboardControls(): void {
    this.keyboardHandler = (event: KeyboardEvent): void => {
      const directionByCode: Record<
        string,
        Readonly<GridCoordinate> | undefined
      > = {
        ArrowUp: { x: 0, y: -1 },
        KeyW: { x: 0, y: -1 },
        ArrowDown: { x: 0, y: 1 },
        KeyS: { x: 0, y: 1 },
        ArrowLeft: { x: -1, y: 0 },
        KeyA: { x: -1, y: 0 },
        ArrowRight: { x: 1, y: 0 },
        KeyD: { x: 1, y: 0 },
      };
      if (event.code === "Escape") {
        event.preventDefault();
        if (this.overlayOpen) {
          this.closeOverlay();
        } else {
          this.contextMode = "none";
          this.echoPreviewed = false;
          this.selectedThreatId = undefined;
          this.updateContext(this.interactionController.cancelSelection());
        }
        return;
      }
      if (
        (event.code === "Enter" || event.code === "Space") &&
        this.contextMode !== "none"
      ) {
        event.preventDefault();
        this.performContextAction();
        return;
      }
      const direction = directionByCode[event.code];
      if (
        direction === undefined ||
        this.overlayOpen ||
        this.contextMode !== "none"
      ) {
        return;
      }
      event.preventDefault();
      const player = this.worldController.playerPosition;
      this.dispatchMoveCommand(
        { x: player.x + direction.x, y: player.y + direction.y },
        false,
      );
    };
    this.input.keyboard?.on("keydown", this.keyboardHandler);
  }

  private drawWorld(layer: Phaser.GameObjects.Layer): void {
    const ashen = FOREST.biomeId === "biome.ashen_grove";
    const wetlands = FOREST.biomeId === "biome.ruined_wetlands";
    const graphics = this.add.graphics();
    layer.add(graphics);
    graphics
      .fillStyle(wetlands ? 0x142326 : ashen ? 0x2b201c : 0x172a23, 1)
      .fillRect(
        0,
        0,
        WORLD_COLUMNS * TILE_SIZE,
        WORLD_ROWS * TILE_SIZE,
      );

    for (let y = 0; y < WORLD_ROWS; y += 1) {
      for (let x = 0; x < WORLD_COLUMNS; x += 1) {
        const coordinate = { x, y };
        const walkable = isForestWalkable(FOREST, coordinate);
        const fill = walkable
          ? wetlands
            ? (x + y) % 2 === 0
              ? 0x284348
              : 0x223a3e
            : ashen
            ? (x + y) % 2 === 0
              ? 0x4b352d
              : 0x402e28
            : (x + y) % 2 === 0
              ? 0x31483d
              : 0x2b4037
          : wetlands
            ? 0x15292d
            : ashen
            ? 0x271d1b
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
    this.playerMarker = this.add
      .image(player.x, player.y, "survivor")
      .setDisplaySize(58, 58)
      .setDepth(3);
    layer.add(this.playerMarker);

    for (const resource of FOREST.resources) {
      if (
        this.interactionController.getResourceAt(resource.coordinate) ===
        undefined
      ) {
        continue;
      }
      const center = gridToWorldCenter(resource.coordinate);
      const texture =
        resource.kind === "tree"
          ? "tree"
          : resource.kind === "stone"
            ? "stone"
            : resource.rewardId === "item.herb"
              ? "herb"
              : resource.rewardId === "item.blackwater_moss"
                ? "herb"
              : "berry";
      const marker = this.add
        .image(center.x, center.y, texture)
        .setDisplaySize(
          resource.kind === "ground-item" ? 46 : 58,
          resource.kind === "ground-item" ? 46 : 58,
        );
      layer.add(marker);
      this.resourceMarkers.set(resource.id, marker);
    }

    for (const threat of FOREST.threats) {
      if (this.defeatedThreatIds.includes(threat.id)) continue;
      const center = gridToWorldCenter(threat.coordinate);
      const marker = this.add
        .image(
          center.x,
          center.y,
          threat.enemyId === "enemy.wolf" ||
          threat.enemyId === "enemy.boar" ||
          threat.enemyId === "enemy.mire_stalker"
            ? "wolf"
            : "spider",
        )
        .setDisplaySize(58, 58);
      layer.add(marker);
      this.threatMarkers.set(threat.id, marker);
    }

    const poiStyles: Record<ForestPoiId, { texture: string; label: string }> = {
      "poi.abandoned_camp": { texture: "camp", label: "CAMP" },
      "poi.mira_event": { texture: "mira", label: "MIRA" },
      "poi.ash_shrine": { texture: "echo", label: "ASH SHRINE" },
      "poi.sunken_archive": { texture: "camp", label: "ARCHIVE" },
      "poi.mini_cave": {
        texture: "cave",
        label: canAdvanceRegion(this.currentRegionIndex) ? "TRAVEL" : "CAVE",
      },
      "poi.echo_site": { texture: "echo", label: "ECHO" },
    };
    for (const poi of FOREST.pois) {
      if (poi.id === "poi.echo_site" && this.activeEcho === undefined) {
        continue;
      }
      const center = gridToWorldCenter(poi.coordinate);
      const style = poiStyles[poi.id];
      const marker = this.add
        .image(center.x, center.y - 4, style.texture)
        .setDisplaySize(62, 62);
      const label = this.add
        .text(center.x, center.y + 22, style.label, {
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
    const hudTitle = this.add.text(
      24,
      18,
      `EMBER • LOOP ${this.persistedMeta.loopNumber} • R${
        this.currentRegionIndex + 1
      }/${REGION_ROUTE.length}`,
      {
      color: "#e8d9ac",
      fontFamily: "system-ui, sans-serif",
      fontSize: scaledFontSize(20),
      fontStyle: "bold",
      },
    );
    this.saveStatusLabel = this.add
      .text(GAME_WIDTH - 24, 21, "SAVED", {
        color: "#71867b",
        fontFamily: "system-ui, sans-serif",
        fontSize: scaledFontSize(12),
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
        fontSize: scaledFontSize(12),
        fontStyle: "bold",
      })
      .setOrigin(0.5);
    menuButton.on("pointerdown", () => {
      void this.openMenu();
    });
    this.hudStatus = this.add.text(24, 51, "HP 100   ◇ NOURISHED   DAY 1 • 08:00", {
      color: "#a9bbb1",
      fontFamily: "system-ui, sans-serif",
      fontSize: scaledFontSize(15),
    });
    this.bagLabel = this.add
      .text(
        GAME_WIDTH - 24,
        51,
        `BAG ${this.inventory.usedSlots}/${this.inventory.capacity}`,
        {
        color: "#a9bbb1",
        fontFamily: "system-ui, sans-serif",
        fontSize: scaledFontSize(15),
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
      fontSize: scaledFontSize(20),
    });
    this.actionButton = this.add
      .rectangle(414, trayY + 56, 164, 64, 0x8c6a31)
      .setInteractive({ useHandCursor: true });
    this.actionLabel = this.add
      .text(414, trayY + 56, "", {
        color: "#fff4d4",
        fontFamily: "system-ui, sans-serif",
        fontSize: scaledFontSize(17),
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
        this.echoPreviewed = false;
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
      duration: this.preferences.reducedMotion ? 0 : 130,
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
          if (this.selectedRegionalPoiId !== undefined) {
            const event = regionalEventForPoi(this.selectedRegionalPoiId);
            const resolved = this.keyEvents.includes(event.eventId);
            this.contextLabel?.setText(
              `${event.title}\n${resolved ? "สำรวจแล้วในลูปนี้" : "พร้อมตรวจสอบ"}`,
            );
            this.setContextControls(resolved ? null : "สำรวจ", !resolved);
            return;
          }
          if (this.caveSelected) {
            const travelling = canAdvanceRegion(this.currentRegionIndex);
            const travel = travelling
              ? this.currentTravelSummary()
              : null;
            const readiness = this.currentRegionReadiness();
            const missing = readiness.objectives
              .filter((objective) => !objective.complete)
              .map((objective) => objective.label);
            this.contextLabel?.setText(
              !readiness.ready
                ? `REGION OBJECTIVES\n${missing.join(" • ")}`
                : travelling
                ? `TRAVEL • ${travel!.risk.toUpperCase()} • ${
                    travel!.minutes
                  } นาที\n${travel!.warnings.join(" • ") || "Supply พร้อม"}`
                : "Mini Cave\nพร้อมเข้าสำรวจ 3–5 ห้อง",
            );
            this.setContextControls(
              travelling
                ? `ไป ${regionDisplayName(this.currentRegionIndex + 1)}`
                : "เข้าถ้ำ",
              readiness.ready && (travelling ? travel!.allowed : true),
            );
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
    if (
      this.contextMode === "regional-event" &&
      this.selectedRegionalPoiId !== undefined
    ) {
      this.openRegionalEventDecision();
      return;
    }
    if (this.contextMode === "echo" && this.activeEcho !== undefined) {
      const result = this.echoes.inspectAndConsume(
        this.buildSaveData(),
        this.activeEcho.id,
      );
      if (!this.echoPreviewed) {
        this.echoPreviewed = true;
        this.contextLabel?.setText(
          `${result.text}\nกดรับเพื่อเก็บของจาก Echo`,
        );
        this.setContextControls("รับ ECHO", true);
        return;
      }
      const recovered =
        result.echo.item === null
          ? { ok: true as const }
          : this.inventory.add(
              result.echo.item.itemId,
              result.echo.item.amount,
            );
      if (!recovered.ok) {
        this.contextLabel?.setText(
          `${result.text}\nกระเป๋าเต็ม • Echo ยังอยู่ เก็บใหม่ได้หลังเคลียร์พื้นที่`,
        );
        this.setContextControls("รับ ECHO", true);
        return;
      }
      this.persistedMeta = structuredClone(result.state.meta);
      this.contextLabel?.setText(result.text);
      this.bagLabel?.setText(
        `BAG ${this.inventory.usedSlots}/${this.inventory.capacity}`,
      );
      this.echoMarker?.forEach((marker) => marker.setVisible(false));
      this.unlockRelic("relic.ancient_compass");
      this.activeEcho = undefined;
      this.echoSelected = false;
      this.echoPreviewed = false;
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
    const weather = biomeHazardAt(
      FOREST.biomeId,
      this.clock.totalMinutes,
      this.buildTags.includes("campfire"),
    );
    this.hudStatus?.setText(
      `HP ${Math.ceil(survival.health)}   ${nourishmentStatusLabel(
        this.survival.stage,
      )} ${survival.nourishment.toFixed(1)}   ${formatCalendarTime(this.clock.calendar)}\n${weather.label}${
        weather.warning === null
          ? ""
          : ` • ${weather.warning}`
      }`,
    );
  }

  private applyRegionalHazard(minutes: number): void {
    const hazard = biomeHazardAt(
      FOREST.biomeId,
      this.clock.totalMinutes,
      this.buildTags.includes("campfire"),
    );
    const damage = hazardDamage(hazard, minutes);
    if (damage <= 0) return;
    this.survival.applyDamage(damage);
    const eventId = `survived_${hazard.id.replaceAll("-", "_")}`;
    if (!this.keyEvents.includes(eventId)) this.keyEvents.push(eventId);
  }

  private openRegionalEventDecision(): void {
    if (this.selectedRegionalPoiId === undefined) return;
    const event = regionalEventForPoi(this.selectedRegionalPoiId);
    if (this.keyEvents.includes(event.eventId)) {
      this.contextLabel?.setText(`${event.title} • Already resolved`);
      this.setContextControls(null, false);
      return;
    }
    if (event.choices.length === 0) {
      this.resolveRegionalEvent();
      return;
    }
    this.closeOverlay();
    this.overlayOpen = true;
    this.addOverlayFrame(event.title);
    const body = this.add.text(
      44,
      165,
      [
        event.prompt,
        "",
        ...event.choices.flatMap((choice) => [
          choice.label,
          choice.description,
          `Reward: ${choice.rewards
            .map(
              (reward) =>
                `${itemRegistry.get(reward.itemId).name} ×${reward.amount}`,
            )
            .join(" • ")}`,
          `Cost: ${
            [
              choice.healthCost > 0 ? `HP ${choice.healthCost}` : "",
              choice.minutesCost > 0 ? `${choice.minutesCost} MIN` : "",
            ]
              .filter(Boolean)
              .join(" • ") || "NONE"
          }`,
          `Projected damage: ${this.regionalChoiceProjectedDamage(choice)}`,
          "",
        ]),
      ].join("\n"),
      {
        color: "#c9d7cf",
        fontFamily: "system-ui, sans-serif",
        fontSize: "17px",
        lineSpacing: 6,
        wordWrap: { width: 448 },
      },
    );
    this.overlayObjects.push(body);
    this.uiLayer?.add(body);
    event.choices.forEach((choice, index) => {
      this.addOverlayAction(
        270,
        690 + index * 78,
        466,
        choice.label,
        canChooseRegionalEvent(
          choice,
          this.survival.snapshot.health,
          this.regionalChoiceProjectedDamage(choice),
        ),
        () => this.resolveRegionalEventChoice(choice.id),
      );
    });
  }

  private resolveRegionalEventChoice(choiceId: string): void {
    if (this.selectedRegionalPoiId === undefined) return;
    const event = regionalEventForPoi(this.selectedRegionalPoiId);
    if (this.keyEvents.includes(event.eventId)) {
      this.closeOverlay();
      return;
    }
    const choice = regionalEventChoice(event, choiceId);
    if (choice === undefined) return;
    if (
      !canChooseRegionalEvent(
        choice,
        this.survival.snapshot.health,
        this.regionalChoiceProjectedDamage(choice),
      )
    ) {
      this.closeOverlay();
      this.contextLabel?.setText(
        `${event.title} • HP ต่ำเกินไปสำหรับตัวเลือกนี้`,
      );
      return;
    }
    const reward = this.inventory.transact([], choice.rewards);
    if (!reward.ok) {
      this.closeOverlay();
      this.contextLabel?.setText(`${event.title} • Bag full. Clear space first.`);
      return;
    }
    if (choice.healthCost > 0) {
      this.survival.applyDamage(choice.healthCost);
    }
    if (choice.minutesCost > 0) {
      this.clock.advance(choice.minutesCost, "regional-event");
    }
    this.keyEvents.push(event.eventId, `chose_${choice.id}`);
    this.closeOverlay();
    this.contextLabel?.setText(choice.message);
    this.bagLabel?.setText(
      `BAG ${this.inventory.usedSlots}/${this.inventory.capacity}`,
    );
    this.setContextControls(null, false);
    this.queueSave("important-loot");
  }

  private regionalChoiceProjectedDamage(
    choice: RegionalEventChoice,
  ): number {
    return this.projectedTimedDamage(
      choice.minutesCost,
      "regional-event",
    );
  }

  private projectedTimedDamage(
    minutes: number,
    reason: TimeAdvanceReason,
    biomeId: BiomeId = FOREST.biomeId,
  ): number {
    if (minutes <= 0) return 0;
    const hazard = biomeHazardAt(
      biomeId,
      this.clock.totalMinutes + minutes,
      this.buildTags.includes("campfire"),
    );
    return (
      hazardDamage(hazard, minutes) +
      projectedCriticalDamage(
        this.survival.snapshot,
        minutes,
        reason,
      )
    );
  }

  private canSurviveTravelOption(
    option: ReturnType<typeof travelRouteOptions>[number],
  ): boolean {
    const encounter = travelEncounter({
      runSeed: this.persistedRun?.seed ?? forestSeed,
      fromRegionIndex: this.currentRegionIndex,
      routeId: option.id,
    });
    const minutes = Math.max(
      1,
      option.minutes + encounter.extraMinutes,
    );
    return (
      this.survival.snapshot.health >
      this.projectedTimedDamage(
        minutes,
        "travel",
        REGION_ROUTE[this.currentRegionIndex + 1]?.biomeId ??
          FOREST.biomeId,
      )
    );
  }

  private resolveRegionalEvent(): void {
    if (this.selectedRegionalPoiId === undefined) return;
    const event = regionalEventForPoi(this.selectedRegionalPoiId);
    if (this.keyEvents.includes(event.eventId)) {
      this.contextLabel?.setText(`${event.title} • สำรวจแล้วในลูปนี้`);
      this.setContextControls(null, false);
      return;
    }
    const reward = this.inventory.transact([], event.rewards);
    if (!reward.ok) {
      this.contextLabel?.setText(
        `${event.title} • กระเป๋าเต็ม ต้องจัดพื้นที่ก่อน`,
      );
      return;
    }
    this.keyEvents.push(event.eventId);
    this.contextLabel?.setText(event.message);
    this.bagLabel?.setText(
      `BAG ${this.inventory.usedSlots}/${this.inventory.capacity}`,
    );
    this.setContextControls(null, false);
    this.queueSave("important-loot");
  }

  private async beginCave(): Promise<void> {
    const readiness = this.currentRegionReadiness();
    if (!readiness.ready) {
      this.contextLabel?.setText(
        `ยังออกจาก Region ไม่ได้\n${readiness.objectives
          .filter((objective) => !objective.complete)
          .map((objective) => `• ${objective.label}`)
          .join("\n")}`,
      );
      this.setContextControls(null, false);
      return;
    }
    if (canAdvanceRegion(this.currentRegionIndex)) {
      this.openTravelDecision();
      return;
    }
    this.saveStatusLabel?.setText("SAVING…").setColor("#d7b66d");
    const recordedEntry = !this.keyEvents.includes("entered_cave");
    if (recordedEntry) {
      this.keyEvents.push("entered_cave");
    }
    try {
      await this.saves.save("combat-start", this.buildSaveData());
      const survival = this.survival.snapshot;
      const routeConsequence = resolveRouteConsequence({
        runSeed: this.persistedRun?.seed ?? forestSeed,
        regionProgress: this.buildSaveData().run?.world.regionProgress ?? [],
        buildTags: this.buildTags,
        keyEvents: this.keyEvents,
        miraRecruited: this.mira.snapshot.status === "recruited",
      });
      this.saveStatusLabel?.setText("SAVED").setColor("#7fae96");
      this.scene.start("cave", {
        inventory: this.inventory.snapshot(),
        supply: {
          health: survival.health,
          nourishment: survival.nourishment,
          arrows: this.inventory.quantity("item.arrow"),
          bandages: this.inventory.quantity("item.bandage"),
          antidotes: this.inventory.quantity("item.mire_antidote"),
        },
        equippedWeaponId: this.equippedWeaponId,
        relicIds: this.relicIds,
        caveSeed: forestSeed,
        caveVariantId: routeConsequence.caveVariantId,
        routeEntryReward: routeConsequence.entryReward,
        routeReason: routeConsequence.reason,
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

  private openTravelDecision(): void {
    const supply = this.currentTravelSupply();
    const options = travelRouteOptions(this.currentRegionIndex, supply);
    const runSeed = this.persistedRun?.seed ?? forestSeed;
    this.closeOverlay();
    this.overlayOpen = true;
    this.addOverlayFrame("CHOOSE TRAVEL ROUTE");
    const destination = regionDisplayName(this.currentRegionIndex + 1);
    const body = this.add.text(
      44,
      155,
      [
        `DESTINATION: ${destination}`,
        "",
        ...options.flatMap((option) => {
          const encounter = travelEncounter({
            runSeed,
            fromRegionIndex: this.currentRegionIndex,
            routeId: option.id,
          });
          const minutes = Math.max(
            1,
            option.minutes + encounter.extraMinutes,
          );
          return [
            `${option.id.toUpperCase()} • ${option.risk.toUpperCase()} • ${option.minutes} MIN`,
            `${option.description}${option.berryCost > 0 ? ` • BERRY ×${option.berryCost}` : ""}`,
            `OMEN: ${encounter.title} • ${minutes} MIN TOTAL`,
            `PROJECTED DMG: ${this.projectedTimedDamage(
              minutes,
              "travel",
              REGION_ROUTE[this.currentRegionIndex + 1]?.biomeId ??
                FOREST.biomeId,
            )}`,
            option.allowed
              ? option.warnings.join(" • ") || "Supply พร้อม"
              : "ยังใช้เส้นทางนี้ไม่ได้",
            "",
          ];
        }),
      ].join("\n"),
      {
        color: "#c9d7cf",
        fontFamily: "system-ui, sans-serif",
        fontSize: "17px",
        lineSpacing: 6,
        wordWrap: { width: 448 },
      },
    );
    this.overlayObjects.push(body);
    this.uiLayer?.add(body);
    const direct = options.find((option) => option.id === "direct")!;
    const safe = options.find((option) => option.id === "safe")!;
    const directAllowed =
      direct.allowed && this.canSurviveTravelOption(direct);
    const safeAllowed = safe.allowed && this.canSurviveTravelOption(safe);
    this.addOverlayAction(270, 670, 466, "DIRECT ROUTE", directAllowed, () => {
      void this.advanceRegion("direct");
    });
    this.addOverlayAction(
      270,
      748,
      466,
      "SAFE TRAIL • BERRY ×1",
      safeAllowed,
      () => {
        void this.advanceRegion("safe");
      },
    );
  }

  private async advanceRegion(routeId: TravelRouteId): Promise<void> {
    const options = travelRouteOptions(
      this.currentRegionIndex,
      this.currentTravelSupply(),
    );
    const travel = options.find((option) => option.id === routeId)!;
    if (!travel.allowed) {
      this.contextLabel?.setText(
        `เดินทางไม่ได้ • ${travel.warnings.join(" • ")}\nต้องมี HP มากกว่า 15 และ Nourishment มากกว่า 5`,
      );
      this.setContextControls(null, false);
      return;
    }
    if (!this.canSurviveTravelOption(travel)) {
      this.closeOverlay();
      this.contextLabel?.setText(
        "เส้นทางนี้อันตรายถึงตายหลังรวมเวลาและสภาพอากาศ",
      );
      return;
    }
    const previousIndex = this.currentRegionIndex;
    const previousPosition = { ...this.worldController.playerPosition };
    const previousGathered = [
      ...this.interactionController.gatheredResourceIds,
    ];
    const previousDefeated = [...this.defeatedThreatIds];
    const previousRegionProgress = structuredClone(this.regionProgress);
    const previousKeyEvents = [...this.keyEvents];
    const previousMinutes = this.clock.totalMinutes;
    const previousSurvival = { ...this.survival.snapshot };
    const previousInventory = this.inventory.snapshot();
    if (travel.berryCost > 0) {
      this.inventory.remove("item.berry", travel.berryCost);
    }
    const runSeed = this.persistedRun?.seed ?? forestSeed;
    const encounter = travelEncounter({
      runSeed,
      fromRegionIndex: previousIndex,
      routeId,
    });
    const encounterReward = this.inventory.transact([], encounter.rewards);
    const current = createRegionProgress(
      runSeed,
      this.currentRegionIndex,
      this.interactionController.gatheredResourceIds,
      this.defeatedThreatIds,
    );
    this.regionProgress = [
      ...this.regionProgress.filter(
        (region) => region.regionId !== current.regionId,
      ),
      current,
    ];
    const nextIndex = this.currentRegionIndex + 1;
    const nextRegion = REGION_ROUTE[nextIndex];
    if (nextRegion === undefined) return;
    this.currentRegionIndex = nextIndex;
    configureForest(regionSeed(runSeed, nextIndex), nextRegion.biomeId);
    this.interactionController = new ContextInteractionController(
      FOREST.resources,
      this.inventory,
      this.clock,
    );
    const savedNext = this.regionProgress.find(
      (region) => region.regionId === nextRegion.id,
    );
    this.interactionController.restoreGathered(
      savedNext?.gatheredResourceIds ?? [],
    );
    this.defeatedThreatIds = [...(savedNext?.defeatedThreatIds ?? [])];
    this.worldController.restorePosition(PLAYER_START);
    this.clock.advance(
      Math.max(1, travel.minutes + encounter.extraMinutes),
      "travel",
    );
    this.keyEvents.push(
      `travelled_${current.regionId.replace("region.", "")}_to_${nextRegion.id.replace(
        "region.",
        "",
      )}_${routeId}_${travel.risk}`,
    );
    this.keyEvents.push(`entered_${nextRegion.id.replace("region.", "")}`);
    this.keyEvents.push(
      `travel_event_${encounter.id.replaceAll("-", "_")}${
        encounterReward.ok ? "" : "_missed"
      }`,
    );
    const nextState = this.buildSaveData();
    this.saveStatusLabel?.setText("SAVING…").setColor("#d7b66d");
    try {
      await this.saves.save("region-change", nextState);
      this.scene.restart({
        restoredState: nextState,
        travelMessage: `${encounter.title} • ${encounter.message}`,
      });
    } catch {
      this.currentRegionIndex = previousIndex;
      this.regionProgress = previousRegionProgress;
      this.keyEvents = previousKeyEvents;
      configureForest(
        regionSeed(runSeed, previousIndex),
        REGION_ROUTE[previousIndex]!.biomeId,
      );
      this.interactionController = new ContextInteractionController(
        FOREST.resources,
        this.inventory,
        this.clock,
      );
      this.interactionController.restoreGathered(previousGathered);
      this.defeatedThreatIds = previousDefeated;
      this.worldController.restorePosition(previousPosition);
      this.clock.restore(previousMinutes);
      this.survival.restore(previousSurvival);
      this.inventory.restore(previousInventory);
      this.closeOverlay();
      this.contextLabel?.setText(
        "เปลี่ยน Region ไม่สำเร็จ • กรุณาลองอีกครั้ง",
      );
      this.saveStatusLabel?.setText("SAVE FAILED").setColor("#d27a72");
    }
  }

  private currentTravelSummary() {
    return summarizeTravel(
      this.currentRegionIndex,
      this.currentTravelSupply(),
    );
  }

  private currentTravelSupply() {
    const survival = this.survival.snapshot;
    const hazard = biomeHazardAt(
      FOREST.biomeId,
      this.clock.totalMinutes,
      this.buildTags.includes("campfire"),
    );
    return {
      health: survival.health,
      nourishment: survival.nourishment,
      berries: this.inventory.quantity("item.berry"),
      bandages: this.inventory.quantity("item.bandage"),
      hazardSeverity: hazard.severity,
      hazardLabel: hazard.warning ?? hazard.label,
    };
  }

  private currentRegionReadiness() {
    const runSeed = this.persistedRun?.seed ?? forestSeed;
    return regionReadiness({
      regionIndex: this.currentRegionIndex,
      progress: createRegionProgress(
        runSeed,
        this.currentRegionIndex,
        this.interactionController.gatheredResourceIds,
        this.defeatedThreatIds,
      ),
      keyEvents: this.keyEvents,
      miraStatus: this.mira.snapshot.status,
    });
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
    const runSeed = this.persistedRun?.seed ?? forestSeed;
    const currentProgress = createRegionProgress(
      runSeed,
      this.currentRegionIndex,
      this.interactionController.gatheredResourceIds,
      this.defeatedThreatIds,
    );
    const regionProgress = [
      ...this.regionProgress.filter(
        (region) => region.regionId !== currentProgress.regionId,
      ),
      currentProgress,
    ];
    return {
      schemaVersion: 1,
      savedAt: new Date().toISOString(),
      meta: structuredClone(this.persistedMeta),
      run: {
        runId: this.persistedRun?.runId ?? "run-ember-demo-001",
        seed: this.persistedRun?.seed ?? forestSeed,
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
          currentRegionId: REGION_ROUTE[this.currentRegionIndex]!.id,
          currentRegionIndex: this.currentRegionIndex,
          regionProgress,
          random: {
            ...(this.persistedRun?.world.random ?? forestRandom.snapshot),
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
    const save = this.buildSaveData();
    const route = projectRouteJournal({
      currentRegionIndex: this.currentRegionIndex,
      regionProgress: save.run?.world.regionProgress ?? [],
      keyEvents: this.keyEvents,
    });
    const caveForecast = resolveRouteConsequence({
      runSeed: save.run?.seed ?? forestSeed,
      regionProgress: save.run?.world.regionProgress ?? [],
      buildTags: this.buildTags,
      keyEvents: this.keyEvents,
      miraRecruited: mira.status === "recruited",
    });
    const readiness = this.currentRegionReadiness();
    const objective = !this.buildTags.includes("campfire")
      ? "หา Wood/Stone และสร้าง Campfire"
      : mira.status !== "recruited"
        ? "ตามหาและช่วย Mira"
        : !["poison", "bleed", "antidote"].some((tag) =>
              this.buildTags.includes(tag),
            )
          ? "สร้าง Poison, Bleed หรือ Antidote build"
          : canAdvanceRegion(this.currentRegionIndex)
            ? `เตรียม Supply แล้วเดินทางสู่ ${regionDisplayName(
                this.currentRegionIndex + 1,
              )}`
            : "เตรียม Supply แล้วสำรวจ Mini Cave";
    const relicLines =
      this.relicIds.length === 0
        ? ["ยังไม่พบ Relic"]
        : this.relicIds.map((id) => `• ${relicById(id).name}`);
    const recentEvents = this.keyEvents.slice(-2).map(
      (event) => `• ${event.replaceAll("_", " ")}`,
    );
    const previousEnding = campaignEndingIdFromEvents(
      this.persistedMeta.chronicles?.at(-1)?.keyEvents ?? [],
    );
    const body = this.add.text(
      44,
      160,
      [
        `CURRENT OBJECTIVE\n${objective}`,
        "",
        "REGION ROUTE",
        ...route.entries.map(
          (region) =>
            `${region.status === "completed" ? "✓" : region.status === "current" ? "▶" : "○"} ${
              region.name
            } • G${region.gathered}/E${region.threatsDefeated}`,
        ),
        ...readiness.objectives.map(
          (objective) =>
            `  ${objective.complete ? "✓" : "□"} ${objective.label}`,
        ),
        `CAVE: ${caveForecast.caveVariantId
          .replace("cave.", "")
          .replaceAll("_", " ")
          .toUpperCase()} • ${caveForecast.reason
          .replaceAll("-", " ")
          .toUpperCase()}`,
        ...(route.travelHistory.length > 0
          ? [`TRAVEL: ${route.travelHistory.join(" | ")}`]
          : []),
        "",
        `MIRA: ${mira.status.toUpperCase()} • TRUST ${mira.trust}/3`,
        `BUILD: ${this.buildTags.join(" + ") || "ยังไม่มี"}`,
        "",
        "RELICS",
        ...relicLines,
        "",
        `CHRONICLES: ${this.persistedMeta.chronicles?.length ?? 0}`,
        `LAST ENDING: ${previousEnding?.replaceAll("-", " ").toUpperCase() ?? "NONE"}`,
        `LOOP: ${this.persistedMeta.loopNumber} • EMBER ${this.persistedMeta.ember}`,
        `MAP CODE: ${forestMapCode(forestSeed)}`,
        "",
        "RECENT EVENTS",
        ...(recentEvents.length > 0 ? recentEvents : ["ยังไม่มีเหตุการณ์สำคัญ"]),
      ].join("\n"),
      {
        color: "#c9d7cf",
        fontFamily: "system-ui, sans-serif",
        fontSize: "15px",
        lineSpacing: 3,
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
    const rarityColors = {
      common: "#c9d7cf",
      uncommon: "#79c7a2",
      rare: "#d9a7ff",
    } as const;
    const stacks = this.inventory.snapshot();
    const itemLines =
      stacks.length === 0
        ? [
            this.add.text(52, 180, "กระเป๋ายังว่าง", {
              color: "#c9d7cf",
              fontFamily: "system-ui, sans-serif",
              fontSize: "19px",
            }),
          ]
        : stacks.map((stack, index) => {
            const definition = itemRegistry.get(stack.itemId);
            return this.add.text(
              52,
              150 + index * 38,
              `[${definition.rarity.toUpperCase()}] ${definition.name.toUpperCase()}  ×${stack.amount}`,
              {
                color: rarityColors[definition.rarity],
                fontFamily: "system-ui, sans-serif",
                fontSize: "17px",
                fontStyle:
                  definition.rarity === "rare" ? "bold" : "normal",
              },
            );
          });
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
    this.overlayObjects.push(...itemLines, equipped);
    this.uiLayer?.add([...itemLines, equipped]);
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
      "recipe.sharpening_oil": "bleed",
      "recipe.mire_antidote": "antidote",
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

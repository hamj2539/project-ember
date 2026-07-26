import {
  type ChronicleEntry,
  type DeathLock,
  type GameSaveData,
  type SaveRepository,
} from "../infrastructure/saveRepository";
import { LegacyController } from "../domain/legacy";
import { EchoController } from "../domain/echo";

export interface DeathContext {
  causeOfDeathId: string;
  buildTags: readonly string[];
  keyEvents: readonly string[];
}

export interface DeathSummary {
  runId: string;
  loopNumber: number;
  causeOfDeathId: string;
  buildTags: readonly string[];
  miraRecruited: boolean;
  keyEvents: readonly string[];
  lost: readonly string[];
  remembered: readonly string[];
  chronicleId: string | null;
  recoveredFromLock: boolean;
}

export function createDeathContextFromRun(
  state: GameSaveData,
  causeOfDeathId: string,
  finalEvent?: string,
): DeathContext {
  const buildTags = [...(state.run?.buildTags ?? [])];
  const keyEvents = [...(state.run?.keyEvents ?? [])];
  if (finalEvent !== undefined && !keyEvents.includes(finalEvent)) {
    keyEvents.push(finalEvent);
  }
  return { causeOfDeathId, buildTags, keyEvents };
}

export class DeathCoordinator {
  private readonly echoes = new EchoController();
  constructor(
    private readonly repository: SaveRepository,
    private readonly now: () => string = () => new Date().toISOString(),
  ) {}

  async beginDeath(
    state: GameSaveData,
    context: DeathContext,
  ): Promise<DeathSummary> {
    if (state.run === null || state.run.status !== "active") {
      throw new Error("Only an active run can enter death flow");
    }
    const createdAt = this.now();
    const lock: DeathLock = {
      schemaVersion: 1,
      runId: state.run.runId,
      causeOfDeathId: context.causeOfDeathId,
      createdAt,
    };
    await this.repository.writeDeathLock(lock);

    const chronicle: ChronicleEntry = {
      id: `chronicle.${state.run.runId}`,
      runId: state.run.runId,
      loopNumber: state.meta.loopNumber,
      causeOfDeathId: context.causeOfDeathId,
      buildTags: [...context.buildTags],
      miraRecruited: state.run.mira?.status === "recruited",
      keyEvents: [...context.keyEvents],
      gameMinutes: state.run.gameMinutes,
      createdAt,
    };
    const echo = this.echoes.recordFromDeadRun(state);
    const deadState: GameSaveData = {
      ...structuredClone(state),
      savedAt: createdAt,
      meta: {
        ...structuredClone(state.meta),
        chronicles: [...(state.meta.chronicles ?? []), chronicle],
        echoes:
          echo === null
            ? [...(state.meta.echoes ?? [])]
            : [...(state.meta.echoes ?? []), echo],
      },
      run: {
        ...structuredClone(state.run),
        status: "dead",
        buildTags: [...context.buildTags],
        keyEvents: [...context.keyEvents],
      },
    };
    await this.repository.save(deadState);
    return this.createSummary(deadState, chronicle, false);
  }

  async recoverPendingSummary(): Promise<DeathSummary | null> {
    const lock = await this.repository.readDeathLock();
    if (lock === null) {
      return null;
    }
    const loaded = await this.repository.load();
    const state = loaded.state;
    const chronicle = state?.meta.chronicles?.find(
      (entry) => entry.runId === lock.runId,
    );
    if (
      state?.run !== null &&
      state?.run !== undefined &&
      state.run.runId === lock.runId &&
      state.run.status === "dead" &&
      chronicle !== undefined
    ) {
      return this.createSummary(state, chronicle, true);
    }
    return {
      runId: lock.runId,
      loopNumber: state?.meta.loopNumber ?? 1,
      causeOfDeathId: lock.causeOfDeathId,
      buildTags: [],
      miraRecruited: false,
      keyEvents: [],
      lost: ["โลกของลูป", "แคมป์", "Inventory", "NPC state"],
      remembered: ["สาเหตุการตาย"],
      chronicleId: null,
      recoveredFromLock: true,
    };
  }

  async closeDeadRunAndPrepareNextLoop(): Promise<GameSaveData> {
    const loaded = await this.repository.load();
    if (loaded.state === null || loaded.state.run?.status !== "dead") {
      throw new Error("No dead run is ready to close");
    }
    const next: GameSaveData = {
      ...structuredClone(loaded.state),
      savedAt: this.now(),
      meta: {
        ...structuredClone(loaded.state.meta),
        loopNumber: loaded.state.meta.loopNumber + 1,
        ember:
          loaded.state.meta.ember + LegacyController.DEATH_EMBER_REWARD,
        selectedMemoryId: null,
      },
      run: null,
    };
    await this.repository.save(next);
    await this.repository.clearDeathLock();
    return next;
  }

  async loadPlayableRun(): Promise<GameSaveData["run"]> {
    const loaded = await this.repository.load();
    return loaded.state?.run?.status === "active"
      ? structuredClone(loaded.state.run)
      : null;
  }

  private createSummary(
    state: GameSaveData,
    chronicle: ChronicleEntry,
    recoveredFromLock: boolean,
  ): DeathSummary {
    return {
      runId: chronicle.runId,
      loopNumber: chronicle.loopNumber,
      causeOfDeathId: chronicle.causeOfDeathId,
      buildTags: [...chronicle.buildTags],
      miraRecruited: chronicle.miraRecruited,
      keyEvents: [...chronicle.keyEvents],
      lost: [
        "โลกและตำแหน่งปัจจุบัน",
        "แคมป์",
        `Inventory ${state.run?.player.inventory.length ?? 0} stacks`,
        chronicle.miraRecruited ? "Mira ในลูปนี้" : "NPC state",
      ],
      remembered: [
        "Chronicle",
        `${state.meta.knownBlueprintIds?.length ?? 0} Blueprints`,
        `${state.meta.discoveredRelicIds?.length ?? 0} Relics discovered`,
        `${state.meta.unlockedMemoryIds?.length ?? 0} Starting Memories`,
      ],
      chronicleId: chronicle.id,
      recoveredFromLock,
    };
  }
}

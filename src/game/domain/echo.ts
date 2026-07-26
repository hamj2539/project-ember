import type { GameSaveData, LegacyEcho } from "../infrastructure/saveRepository";

export class EchoController {
  recordFromDeadRun(state: GameSaveData): LegacyEcho | null {
    if (state.run === null) return null;
    const lost = state.run.player.inventory[0];
    return {
      id: `echo.${state.run.runId}`,
      sourceRunId: state.run.runId,
      sourceLoop: state.meta.loopNumber,
      buildTags: [...(state.run.buildTags ?? [])],
      item: lost === undefined ? null : { ...lost },
      seenInLoop: null,
    };
  }

  findSpawnable(state: GameSaveData): LegacyEcho | null {
    if (state.run === null) return null;
    return (
      [...(state.meta.echoes ?? [])]
        .reverse()
        .find(
          (echo) =>
            echo.seenInLoop === null &&
            state.meta.loopNumber > echo.sourceLoop &&
            state.meta.loopNumber <= echo.sourceLoop + 2,
        ) ?? null
    );
  }

  inspectAndConsume(
    state: GameSaveData,
    echoId: string,
  ): { state: GameSaveData; echo: LegacyEcho; text: string } {
    const index = (state.meta.echoes ?? []).findIndex((echo) => echo.id === echoId);
    if (state.run === null || index < 0) {
      throw new Error("Echo is not available");
    }
    const echo = state.meta.echoes![index]!;
    if (echo.seenInLoop !== null) {
      throw new Error("Echo was already seen");
    }
    const echoes = state.meta.echoes!.map((entry, entryIndex) =>
      entryIndex === index
        ? { ...entry, seenInLoop: state.meta.loopNumber }
        : structuredClone(entry),
    );
    const build = echo.buildTags.length > 0 ? echo.buildTags.join(" + ") : "unknown build";
    const itemText =
      echo.item === null
        ? "เหลือเพียงร่องรอย"
        : `พบ ${echo.item.itemId.replace("item.", "")} ×${echo.item.amount}`;
    return {
      state: {
        ...structuredClone(state),
        savedAt: new Date().toISOString(),
        meta: { ...structuredClone(state.meta), echoes },
      },
      echo: structuredClone(echo),
      text: `ECHO จาก LOOP ${echo.sourceLoop} • ${build}\n${itemText}`,
    };
  }
}

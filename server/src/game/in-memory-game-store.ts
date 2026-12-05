import { isGameActive } from "./game.ts";
import type { GameRecord, GameStore } from "./game-store.ts";

/**
 * Creates an empty game store that keeps games in memory.
 * Each call gets its own Map, so tests never share data.
 * Everything is lost when the server restarts.
 */
export function createInMemoryGameStore(): GameStore {
  const gamesById = new Map<string, GameRecord>();

  /** Finds the pair's active game, if any. */
  function findActiveGame(pairId: string): GameRecord | undefined {
    for (const record of gamesById.values()) {
      if (record.pairId === pairId && isGameActive(record.game)) return record;
    }
    return undefined;
  }

  return {
    saveGame(record) {
      // Guard the invariant here too, so a bug elsewhere fails loudly instead of
      // silently giving a pair two games at once.
      if (isGameActive(record.game)) {
        const active = findActiveGame(record.pairId);
        if (active !== undefined && active.id !== record.id) {
          throw new Error(`pair ${record.pairId} already has an active game`);
        }
      }
      gamesById.set(record.id, record);
    },

    findActiveGame,

    findGamesByPair(pairId) {
      return [...gamesById.values()]
        .filter((record) => record.pairId === pairId)
        .sort((first, second) => first.createdAt.getTime() - second.createdAt.getTime());
    },
  };
}

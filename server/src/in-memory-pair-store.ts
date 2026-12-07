import type { Pair } from "./pair.ts";
import type { PairStore } from "./pair-store.ts";

/**
 * Creates an empty pair store that keeps pairs in memory.
 * Each call gets its own Map, so tests never share data.
 * Everything is lost when the server restarts. Used by tests: no database needed.
 * The methods are async only to match PairStore; nothing here actually waits.
 */
export function createInMemoryPairStore(): PairStore {
  const pairsById = new Map<string, Pair>();

  return {
    async savePair(pair) {
      pairsById.set(pair.id, pair);
    },

    async findPairByInviteCode(code) {
      for (const pair of pairsById.values()) {
        if (pair.inviteCode === code) return pair;
      }
      return undefined;
    },

    async findPairByPlayerToken(token) {
      for (const pair of pairsById.values()) {
        if (pair.playerAToken === token || pair.playerBToken === token)
          return pair;
      }
      return undefined;
    },
  };
}

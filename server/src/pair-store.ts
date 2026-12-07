import type { Pair } from "./pair.ts";

/**
 * What pairing logic needs from storage.
 * Implemented in memory (for tests) and by SQLite (local file or Turso); callers never know which.
 * Every method returns a Promise, because a database on another server answers over the network.
 */
export type PairStore = {
  /** Saves a new pair, or replaces the stored version of an existing one. */
  savePair(pair: Pair): Promise<void>;

  /** @returns The pair with this invite code, or `undefined` if none. */
  findPairByInviteCode(code: string): Promise<Pair | undefined>;

  /** @returns The pair this player belongs to, or `undefined` if none. */
  findPairByPlayerToken(token: string): Promise<Pair | undefined>;
};

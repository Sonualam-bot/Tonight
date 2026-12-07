import type { Game } from "./game.ts";

/** One game as stored: the state machine's value plus which pair played it and when. */
export type GameRecord = {
  id: string;
  /** The pair that plays this game. A pair has many games over time, one active at most. */
  pairId: string;
  createdAt: Date;
  game: Game;
};

/**
 * What game logic needs from storage.
 * Implemented in memory (for tests) and by SQLite (local file or Turso); callers never know which.
 * Every method returns a Promise, because a database on another server answers over the network.
 */
export type GameStore = {
  /**
   * Saves a new game, or replaces the stored version of an existing one.
   * Rejects if it would give a pair a second active game: that is a bug in the caller.
   */
  saveGame(record: GameRecord): Promise<void>;

  /** @returns The pair's game that is still being played, or `undefined` if none. */
  findActiveGame(pairId: string): Promise<GameRecord | undefined>;

  /** @returns Every game this pair has played or is playing, oldest first. */
  findGamesByPair(pairId: string): Promise<GameRecord[]>;
};

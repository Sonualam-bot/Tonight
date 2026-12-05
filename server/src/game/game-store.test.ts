import { beforeEach, describe, expect, it } from "vitest";
import { openDatabase } from "../database.ts";
import { createInMemoryPairStore } from "../in-memory-pair-store.ts";
import type { Pair } from "../pair.ts";
import type { PairStore } from "../pair-store.ts";
import { createSqlitePairStore } from "../sqlite-pair-store.ts";
import { applyEvent, newGame, type Game } from "./game.ts";
import type { GameRecord, GameStore } from "./game-store.ts";
import { createInMemoryGameStore } from "./in-memory-game-store.ts";
import { createSqliteGameStore } from "./sqlite-game-store.ts";

/** Fixed starting time, so every test sees the same clock. */
const START = new Date("2026-12-05T21:00:00Z");

/** A game that was cancelled, so it is no longer active. */
function cancelledGame(): Game {
  const result = applyEvent(newGame(["q1"]), { type: "cancel" });
  if (!result.ok) throw new Error("setup failed: cancel was refused");
  return result.game;
}

/** A game in round 1 where A has locked in option 3: nested answers that JSON must keep. */
function halfAnsweredGame(): Game {
  let game = newGame(["q1", "q2"]);
  for (const event of [
    { type: "start", slot: "a" },
    { type: "start", slot: "b" },
    { type: "answer", slot: "a", option: 3 },
  ] as const) {
    const result = applyEvent(game, event);
    if (!result.ok) throw new Error(`setup failed: ${result.reason}`);
    game = result.game;
  }
  return game;
}

/** A pair to hang games on: in SQLite, a game must belong to a pair that exists. */
function pair(id: string): Pair {
  return {
    id,
    inviteCode: `CODE-${id}`,
    inviteCodeExpiresAt: START,
    status: "paired",
    playerAToken: `token-a-${id}`,
    playerBToken: `token-b-${id}`,
    createdAt: START,
    endedAt: null,
  };
}

/** Builds a record; `minutes` sets createdAt relative to START. */
function record(id: string, pairId: string, game: Game, minutes = 0): GameRecord {
  return { id, pairId, game, createdAt: new Date(START.getTime() + minutes * 60_000) };
}

/** Both stores, built the same way, so one set of tests can check that they behave the same. */
const IMPLEMENTATIONS: [string, () => { pairStore: PairStore; gameStore: GameStore }][] = [
  ["in memory", () => ({ pairStore: createInMemoryPairStore(), gameStore: createInMemoryGameStore() })],
  [
    "SQLite",
    () => {
      // ":memory:" is a real SQLite database that lives in RAM: fresh and private per test.
      const database = openDatabase(":memory:");
      return { pairStore: createSqlitePairStore(database), gameStore: createSqliteGameStore(database) };
    },
  ],
];

/**
 * The GameStore contract: every implementation must pass these same tests, so the rest of
 * the server can use either one without knowing which (Liskov substitution).
 */
describe.each(IMPLEMENTATIONS)("game store (%s)", (_name, createStores) => {
  let store: GameStore;

  beforeEach(() => {
    const stores = createStores();
    stores.pairStore.savePair(pair("pair-1"));
    stores.pairStore.savePair(pair("pair-2"));
    store = stores.gameStore;
  });

  it("finds no active game for a pair that never played", () => {

    expect(store.findActiveGame("pair-1")).toBeUndefined();
    expect(store.findGamesByPair("pair-1")).toEqual([]);
  });

  it("finds the active game of a pair", () => {
    const game = record("game-1", "pair-1", newGame(["q1"]));

    store.saveGame(game);

    expect(store.findActiveGame("pair-1")).toEqual(game);
  });

  it("does not count a cancelled game as active", () => {

    store.saveGame(record("game-1", "pair-1", cancelledGame()));

    expect(store.findActiveGame("pair-1")).toBeUndefined();
  });

  it("replaces a game when it is saved again with the same id", () => {
    store.saveGame(record("game-1", "pair-1", newGame(["q1"])));

    store.saveGame(record("game-1", "pair-1", cancelledGame()));

    expect(store.findGamesByPair("pair-1")).toHaveLength(1);
    expect(store.findActiveGame("pair-1")).toBeUndefined();
  });

  it("lists a pair's games oldest first, and only that pair's", () => {
    store.saveGame(record("later", "pair-1", newGame(["q1"]), 60));
    store.saveGame(record("earlier", "pair-1", cancelledGame(), 0));
    store.saveGame(record("other", "pair-2", newGame(["q1"])));

    const ids = store.findGamesByPair("pair-1").map((game) => game.id);

    expect(ids).toEqual(["earlier", "later"]);
  });

  it("refuses to give a pair a second active game", () => {
    store.saveGame(record("game-1", "pair-1", newGame(["q1"])));

    expect(() => store.saveGame(record("game-2", "pair-1", newGame(["q2"])))).toThrow();
  });

  it("allows a new game once the previous one is over", () => {
    store.saveGame(record("game-1", "pair-1", cancelledGame()));

    store.saveGame(record("game-2", "pair-1", newGame(["q2"]), 5));

    expect(store.findActiveGame("pair-1")?.id).toBe("game-2");
  });

  it("lets different pairs play at the same time", () => {

    store.saveGame(record("game-1", "pair-1", newGame(["q1"])));
    store.saveGame(record("game-2", "pair-2", newGame(["q1"])));

    expect(store.findActiveGame("pair-1")?.id).toBe("game-1");
    expect(store.findActiveGame("pair-2")?.id).toBe("game-2");
  });

  it("gives back a game exactly as it was saved, mid-round answers and all", () => {
    const saved = record("game-1", "pair-1", halfAnsweredGame());

    store.saveGame(saved);

    expect(store.findActiveGame("pair-1")).toEqual(saved);
  });
});

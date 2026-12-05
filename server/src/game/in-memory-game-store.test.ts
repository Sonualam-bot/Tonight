import { describe, expect, it } from "vitest";
import { applyEvent, newGame, type Game } from "./game.ts";
import type { GameRecord } from "./game-store.ts";
import { createInMemoryGameStore } from "./in-memory-game-store.ts";

/** Fixed starting time, so every test sees the same clock. */
const START = new Date("2026-12-05T21:00:00Z");

/** A game that was cancelled, so it is no longer active. */
function cancelledGame(): Game {
  const result = applyEvent(newGame(["q1"]), { type: "cancel" });
  if (!result.ok) throw new Error("setup failed: cancel was refused");
  return result.game;
}

/** Builds a record; `minutes` sets createdAt relative to START. */
function record(id: string, pairId: string, game: Game, minutes = 0): GameRecord {
  return { id, pairId, game, createdAt: new Date(START.getTime() + minutes * 60_000) };
}

describe("in-memory game store", () => {
  it("finds no active game for a pair that never played", () => {
    const store = createInMemoryGameStore();

    expect(store.findActiveGame("pair-1")).toBeUndefined();
    expect(store.findGamesByPair("pair-1")).toEqual([]);
  });

  it("finds the active game of a pair", () => {
    const store = createInMemoryGameStore();
    const game = record("game-1", "pair-1", newGame(["q1"]));

    store.saveGame(game);

    expect(store.findActiveGame("pair-1")).toEqual(game);
  });

  it("does not count a cancelled game as active", () => {
    const store = createInMemoryGameStore();

    store.saveGame(record("game-1", "pair-1", cancelledGame()));

    expect(store.findActiveGame("pair-1")).toBeUndefined();
  });

  it("replaces a game when it is saved again with the same id", () => {
    const store = createInMemoryGameStore();
    store.saveGame(record("game-1", "pair-1", newGame(["q1"])));

    store.saveGame(record("game-1", "pair-1", cancelledGame()));

    expect(store.findGamesByPair("pair-1")).toHaveLength(1);
    expect(store.findActiveGame("pair-1")).toBeUndefined();
  });

  it("lists a pair's games oldest first, and only that pair's", () => {
    const store = createInMemoryGameStore();
    store.saveGame(record("later", "pair-1", newGame(["q1"]), 60));
    store.saveGame(record("earlier", "pair-1", cancelledGame(), 0));
    store.saveGame(record("other", "pair-2", newGame(["q1"])));

    const ids = store.findGamesByPair("pair-1").map((game) => game.id);

    expect(ids).toEqual(["earlier", "later"]);
  });

  it("refuses to give a pair a second active game", () => {
    const store = createInMemoryGameStore();
    store.saveGame(record("game-1", "pair-1", newGame(["q1"])));

    expect(() => store.saveGame(record("game-2", "pair-1", newGame(["q2"])))).toThrow();
  });

  it("allows a new game once the previous one is over", () => {
    const store = createInMemoryGameStore();
    store.saveGame(record("game-1", "pair-1", cancelledGame()));

    store.saveGame(record("game-2", "pair-1", newGame(["q2"]), 5));

    expect(store.findActiveGame("pair-1")?.id).toBe("game-2");
  });

  it("lets different pairs play at the same time", () => {
    const store = createInMemoryGameStore();

    store.saveGame(record("game-1", "pair-1", newGame(["q1"])));
    store.saveGame(record("game-2", "pair-2", newGame(["q1"])));

    expect(store.findActiveGame("pair-1")?.id).toBe("game-1");
    expect(store.findActiveGame("pair-2")?.id).toBe("game-2");
  });
});

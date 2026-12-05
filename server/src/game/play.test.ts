import { describe, expect, it } from "vitest";
import { createInMemoryPairStore } from "../in-memory-pair-store.ts";
import { createInvite, joinWithCode } from "../pairing.ts";
import { createInMemoryGameStore } from "./in-memory-game-store.ts";
import { cancelActiveGame, latestGame, playerAction, type PlayDeps } from "./play.ts";
import { QUESTIONS } from "./questions.ts";

/** Fixed time, so every test sees the same clock. */
const NOW = new Date("2026-12-05T21:00:00Z");

/** A paired pair with stores and deterministic factories. */
function pairedWorld() {
  const pairStore = createInMemoryPairStore();
  const gameStore = createInMemoryGameStore();
  const invite = createInvite(pairStore, NOW);
  const join = joinWithCode(pairStore, invite.inviteCode, null, NOW);
  if (!join.ok) throw new Error("setup failed: join was refused");

  let nextId = 1;
  const deps: PlayDeps = {
    pairStore,
    gameStore,
    now: NOW,
    newId: () => `game-${nextId++}`,
    pickQuestionIds: () => [QUESTIONS[0].id, QUESTIONS[1].id],
  };
  const pairId = pairStore.findPairByPlayerToken(invite.playerToken)!.id;
  return { deps, gameStore, pairId, tokenA: invite.playerToken, tokenB: join.playerToken };
}

describe("playerAction", () => {
  it("creates a game in the lobby when the first player taps Start", () => {
    const { deps, tokenA } = pairedWorld();

    const result = playerAction(deps, tokenA, { type: "start" });

    expect(result).toMatchObject({
      ok: true,
      record: { id: "game-1", game: { phase: "lobby", startedBy: ["a"] } },
    });
  });

  it("joins the same game when the partner taps Start, and opens round 1", () => {
    const { deps, gameStore, pairId, tokenA, tokenB } = pairedWorld();
    playerAction(deps, tokenA, { type: "start" });

    const result = playerAction(deps, tokenB, { type: "start" });

    expect(result).toMatchObject({ ok: true, record: { id: "game-1", game: { phase: "answering" } } });
    expect(gameStore.findGamesByPair(pairId)).toHaveLength(1);
  });

  it("saves every change, so the store always holds the current game", () => {
    const { deps, gameStore, pairId, tokenA, tokenB } = pairedWorld();
    playerAction(deps, tokenA, { type: "start" });
    playerAction(deps, tokenB, { type: "start" });

    playerAction(deps, tokenB, { type: "answer", option: 3 });

    expect(gameStore.findActiveGame(pairId)?.game).toMatchObject({ answers: { b: 3 } });
  });

  it("passes the game's refusals through", () => {
    const { deps, tokenA } = pairedWorld();
    playerAction(deps, tokenA, { type: "start" });

    const result = playerAction(deps, tokenA, { type: "answer", option: 0 });

    expect(result).toEqual({ ok: false, reason: "wrong_phase" });
  });

  it("refuses an answer when no game is being played", () => {
    const { deps, tokenA } = pairedWorld();

    expect(playerAction(deps, tokenA, { type: "answer", option: 0 })).toEqual({
      ok: false,
      reason: "no_active_game",
    });
  });

  it("refuses a player who is still waiting for a partner", () => {
    const pairStore = createInMemoryPairStore();
    const invite = createInvite(pairStore, NOW);
    const deps: PlayDeps = {
      pairStore,
      gameStore: createInMemoryGameStore(),
      now: NOW,
      newId: () => "game-1",
      pickQuestionIds: () => [QUESTIONS[0].id],
    };

    expect(playerAction(deps, invite.playerToken, { type: "start" })).toEqual({
      ok: false,
      reason: "not_paired",
    });
  });

  it("refuses a token that belongs to no pair", () => {
    const { deps } = pairedWorld();

    expect(playerAction(deps, "not-a-real-token", { type: "start" })).toEqual({
      ok: false,
      reason: "unknown_player",
    });
  });
});

describe("cancelActiveGame", () => {
  it("cancels the game being played and returns it", () => {
    const { deps, gameStore, pairId, tokenA } = pairedWorld();
    playerAction(deps, tokenA, { type: "start" });

    const cancelled = cancelActiveGame(gameStore, pairId);

    expect(cancelled?.game.phase).toBe("cancelled");
    expect(gameStore.findActiveGame(pairId)).toBeUndefined();
  });

  it("does nothing when no game is being played", () => {
    const { gameStore, pairId } = pairedWorld();

    expect(cancelActiveGame(gameStore, pairId)).toBeUndefined();
  });
});

describe("latestGame", () => {
  it("returns the newest game, so a returning player sees where it ended", () => {
    const { deps, gameStore, pairId, tokenA } = pairedWorld();
    playerAction(deps, tokenA, { type: "start" });
    cancelActiveGame(gameStore, pairId);
    playerAction(deps, tokenA, { type: "start" });

    expect(latestGame(gameStore, pairId)?.id).toBe("game-2");
  });
});

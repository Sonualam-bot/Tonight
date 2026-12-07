import { describe, expect, it } from "vitest";
import { createInMemoryPairStore } from "../in-memory-pair-store.ts";
import { createInvite, joinWithCode } from "../pairing.ts";
import { createSerialQueue } from "../serial-queue.ts";
import { createInMemoryGameStore } from "./in-memory-game-store.ts";
import { cancelActiveGame, latestGame, playerAction, type PlayDeps } from "./play.ts";
import { QUESTIONS } from "./questions.ts";

/** Fixed time, so every test sees the same clock. */
const NOW = new Date("2026-12-05T21:00:00Z");

/** A paired pair with stores and deterministic factories. */
async function pairedWorld() {
  const pairStore = createInMemoryPairStore();
  const gameStore = createInMemoryGameStore();
  const invite = await createInvite(pairStore, NOW);
  const join = await joinWithCode(pairStore, invite.inviteCode, null, NOW);
  if (!join.ok) throw new Error("setup failed: join was refused");

  let nextId = 1;
  const deps: PlayDeps = {
    pairStore,
    gameStore,
    now: NOW,
    newId: () => `game-${nextId++}`,
    pickQuestionIds: () => [QUESTIONS[0].id, QUESTIONS[1].id],
  };
  const pairId = (await pairStore.findPairByPlayerToken(invite.playerToken))!.id;
  return { deps, gameStore, pairId, tokenA: invite.playerToken, tokenB: join.playerToken };
}

describe("playerAction", () => {
  it("creates a game in the lobby when the first player taps Start", async () => {
    const { deps, tokenA } = await pairedWorld();

    const result = await playerAction(deps, tokenA, { type: "start" });

    expect(result).toMatchObject({
      ok: true,
      record: { id: "game-1", game: { phase: "lobby", startedBy: ["a"] } },
    });
  });

  it("joins the same game when the partner taps Start, and opens round 1", async () => {
    const { deps, gameStore, pairId, tokenA, tokenB } = await pairedWorld();
    await playerAction(deps, tokenA, { type: "start" });

    const result = await playerAction(deps, tokenB, { type: "start" });

    expect(result).toMatchObject({ ok: true, record: { id: "game-1", game: { phase: "answering" } } });
    expect(await gameStore.findGamesByPair(pairId)).toHaveLength(1);
  });

  it("creates one game when both partners tap Start at the same moment, through the queue", async () => {
    const { deps, gameStore, pairId, tokenA, tokenB } = await pairedWorld();
    const queue = createSerialQueue();

    // Without the queue, both would find no game, both would create one, and the second save
    // would be refused by the store. With it, B's Start sees A's game and joins it.
    const [, second] = await Promise.all([
      queue.run(() => playerAction(deps, tokenA, { type: "start" })),
      queue.run(() => playerAction(deps, tokenB, { type: "start" })),
    ]);

    expect(second).toMatchObject({ ok: true, record: { id: "game-1", game: { phase: "answering" } } });
    expect(await gameStore.findGamesByPair(pairId)).toHaveLength(1);
  });

  it("saves every change, so the store always holds the current game", async () => {
    const { deps, gameStore, pairId, tokenA, tokenB } = await pairedWorld();
    await playerAction(deps, tokenA, { type: "start" });
    await playerAction(deps, tokenB, { type: "start" });

    await playerAction(deps, tokenB, { type: "answer", option: 3 });

    expect((await gameStore.findActiveGame(pairId))?.game).toMatchObject({ answers: { b: 3 } });
  });

  it("passes the game's refusals through", async () => {
    const { deps, tokenA } = await pairedWorld();
    await playerAction(deps, tokenA, { type: "start" });

    const result = await playerAction(deps, tokenA, { type: "answer", option: 0 });

    expect(result).toEqual({ ok: false, reason: "wrong_phase" });
  });

  it("refuses an answer when no game is being played", async () => {
    const { deps, tokenA } = await pairedWorld();

    expect(await playerAction(deps, tokenA, { type: "answer", option: 0 })).toEqual({
      ok: false,
      reason: "no_active_game",
    });
  });

  it("refuses a player who is still waiting for a partner", async () => {
    const pairStore = createInMemoryPairStore();
    const invite = await createInvite(pairStore, NOW);
    const deps: PlayDeps = {
      pairStore,
      gameStore: createInMemoryGameStore(),
      now: NOW,
      newId: () => "game-1",
      pickQuestionIds: () => [QUESTIONS[0].id],
    };

    expect(await playerAction(deps, invite.playerToken, { type: "start" })).toEqual({
      ok: false,
      reason: "not_paired",
    });
  });

  it("refuses a token that belongs to no pair", async () => {
    const { deps } = await pairedWorld();

    expect(await playerAction(deps, "not-a-real-token", { type: "start" })).toEqual({
      ok: false,
      reason: "unknown_player",
    });
  });
});

describe("cancelActiveGame", () => {
  it("cancels the game being played and returns it", async () => {
    const { deps, gameStore, pairId, tokenA } = await pairedWorld();
    await playerAction(deps, tokenA, { type: "start" });

    const cancelled = await cancelActiveGame(gameStore, pairId);

    expect(cancelled?.game.phase).toBe("cancelled");
    expect(await gameStore.findActiveGame(pairId)).toBeUndefined();
  });

  it("does nothing when no game is being played", async () => {
    const { gameStore, pairId } = await pairedWorld();

    expect(await cancelActiveGame(gameStore, pairId)).toBeUndefined();
  });
});

describe("latestGame", () => {
  it("returns the newest game, so a returning player sees where it ended", async () => {
    const { deps, gameStore, pairId, tokenA } = await pairedWorld();
    await playerAction(deps, tokenA, { type: "start" });
    await cancelActiveGame(gameStore, pairId);
    await playerAction(deps, tokenA, { type: "start" });

    expect((await latestGame(gameStore, pairId))?.id).toBe("game-2");
  });
});

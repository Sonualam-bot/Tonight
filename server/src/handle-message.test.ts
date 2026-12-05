import type { ClientMessage, ServerMessage } from "@tonight/shared";
import { describe, expect, it } from "vitest";
import { handleMessage, type MessageOutcome } from "./handle-message.ts";
import { createInMemoryPairStore } from "./in-memory-pair-store.ts";
import type { GameStore } from "./game/game-store.ts";
import { createInMemoryGameStore } from "./game/in-memory-game-store.ts";
import { QUESTIONS } from "./game/questions.ts";
import type { PairStore } from "./pair-store.ts";
import { createInvite, joinWithCode } from "./pairing.ts";
import { createPresence } from "./presence.ts";

/** Fixed time, so every test sees the same clock. */
const NOW = new Date("2026-11-30T21:00:00Z");

/** Empty presence: these tests are about replies, not about who is online. */
const NOBODY_ONLINE = createPresence();

/** The server's stores for one test. */
type World = { store: PairStore; gameStore: GameStore };

/** Fresh, empty stores. */
function newWorld(): World {
  return { store: createInMemoryPairStore(), gameStore: createInMemoryGameStore() };
}

/** Sends a message from a socket that already said hello as `senderToken` (or null). */
function sendAs(world: World, senderToken: string | null, message: ClientMessage): MessageOutcome {
  return handleMessage(message, {
    senderToken,
    store: world.store,
    gameStore: world.gameStore,
    presence: NOBODY_ONLINE,
    now: NOW,
    newId: () => "game-1",
    pickQuestionIds: () => [QUESTIONS[0].id, QUESTIONS[1].id],
  });
}

/** Sends a hello from a socket that has not identified itself yet. */
function hello(world: World, playerToken: string): MessageOutcome {
  return sendAs(world, null, { type: "hello", playerToken });
}

/** Every message of a reply, failing the test if the outcome was something else. */
function repliesOf(outcome: MessageOutcome): ServerMessage[] {
  if (outcome.kind !== "reply") throw new Error(`expected a reply, got ${outcome.kind}`);
  return outcome.messages;
}

/** The first message of a reply. */
function replyOf(outcome: MessageOutcome): ServerMessage {
  return repliesOf(outcome)[0];
}

/** A paired pair, with both tokens. */
function pairedWorld() {
  const world = newWorld();
  const invite = createInvite(world.store, NOW);
  const join = joinWithCode(world.store, invite.inviteCode, null, NOW);
  if (!join.ok) throw new Error("setup failed: join was refused");
  return { world, tokenA: invite.playerToken, tokenB: join.playerToken };
}

describe("handleMessage: ping", () => {
  it("answers pong, even before hello, so any socket can check it is alive", () => {
    expect(repliesOf(sendAs(newWorld(), null, { type: "ping" }))).toEqual([{ type: "pong" }]);
  });
});

describe("handleMessage: hello", () => {
  it("reports a pair that is waiting for a partner", () => {
    const world = newWorld();
    const { store } = world;
    const invite = createInvite(store, NOW);

    const reply = replyOf(hello(world, invite.playerToken));

    expect(reply).toEqual({
      type: "pair_state",
      status: "waiting_for_partner",
      partnerOnline: false,
      invite: {
        code: invite.inviteCode,
        expiresAt: invite.inviteCodeExpiresAt.toISOString(),
      },
    });
  });

  it("reports a paired pair to both partners", () => {
    const world = newWorld();
    const { store } = world;
    const invite = createInvite(store, NOW);
    const join = joinWithCode(store, invite.inviteCode, null, NOW);
    if (!join.ok) throw new Error("setup failed: join was refused");

    const replyToA = replyOf(hello(world, invite.playerToken));
    const replyToB = replyOf(hello(world, join.playerToken));

    expect(replyToA).toMatchObject({ type: "pair_state", status: "paired", invite: null });
    expect(replyToB).toMatchObject({ type: "pair_state", status: "paired", invite: null });
  });

  it("reports a pair that has ended", () => {
    const world = newWorld();
    const { store } = world;
    const invite = createInvite(store, NOW);
    const pair = store.findPairByPlayerToken(invite.playerToken)!;
    store.savePair({ ...pair, status: "ended", endedAt: NOW });

    const reply = replyOf(hello(world, invite.playerToken));

    expect(reply).toMatchObject({ type: "pair_state", status: "ended", invite: null });
  });

  it("tells the client it is unknown when the token matches no pair", () => {
    const world = newWorld();

    const reply = replyOf(hello(world, "not-a-real-token"));

    expect(reply).toEqual({ type: "unknown_player" });
  });

  it("never includes any player token in the reply", () => {
    const world = newWorld();
    const { store } = world;
    const invite = createInvite(store, NOW);
    const join = joinWithCode(store, invite.inviteCode, null, NOW);
    if (!join.ok) throw new Error("setup failed: join was refused");

    const reply = JSON.stringify(replyOf(hello(world, invite.playerToken)));

    expect(reply).not.toContain(join.playerToken);
    expect(reply).not.toContain(invite.playerToken);
  });
});

describe("handleMessage: leave", () => {
  it("ends the pair and asks for both partners to be told", () => {
    const world = newWorld();
    const { store } = world;
    const invite = createInvite(store, NOW);
    joinWithCode(store, invite.inviteCode, null, NOW);

    const outcome = sendAs(world, invite.playerToken, { type: "leave" });

    expect(outcome).toMatchObject({ kind: "pair_changed", pair: { status: "ended" } });
    expect(store.findPairByPlayerToken(invite.playerToken)?.status).toBe("ended");
  });

  it("refuses a socket that has not said hello", () => {
    const world = newWorld();

    const outcome = sendAs(world, null, { type: "leave" });

    expect(repliesOf(outcome)).toEqual([{ type: "error", reason: "not_identified" }]);
  });

  it("tells the client it is unknown when its token matches no pair", () => {
    const world = newWorld();

    const outcome = sendAs(world, "not-a-real-token", { type: "leave" });

    expect(repliesOf(outcome)).toEqual([{ type: "unknown_player" }]);
  });
});

describe("handleMessage: hello resumes the game", () => {
  it("sends no game while a paired pair has not started one", () => {
    const { world, tokenA } = pairedWorld();

    expect(repliesOf(hello(world, tokenA))[1]).toEqual({ type: "game_state", game: null });
  });

  it("sends the game in progress, so a reconnecting player lands on the right screen", () => {
    const { world, tokenA, tokenB } = pairedWorld();
    sendAs(world, tokenA, { type: "start_game" });
    sendAs(world, tokenB, { type: "start_game" });
    sendAs(world, tokenA, { type: "submit_answer", option: 2 });

    const gameState = repliesOf(hello(world, tokenA))[1];

    expect(gameState).toMatchObject({
      type: "game_state",
      game: { phase: "answering", yourAnswer: 2, partnerLockedIn: false },
    });
  });
});

describe("handleMessage: game actions", () => {
  it("starts a game and asks for both partners to be told", () => {
    const { world, tokenA } = pairedWorld();

    const outcome = sendAs(world, tokenA, { type: "start_game" });

    expect(outcome).toMatchObject({
      kind: "game_changed",
      record: { game: { phase: "lobby", startedBy: ["a"] } },
    });
  });

  it("refuses a game action from a socket that has not said hello", () => {
    const { world } = pairedWorld();

    const outcome = sendAs(world, null, { type: "start_game" });

    expect(repliesOf(outcome)).toEqual([{ type: "error", reason: "not_identified" }]);
  });

  it("replies with the game's refusal, only to the sender", () => {
    const { world, tokenA } = pairedWorld();
    sendAs(world, tokenA, { type: "start_game" });

    const outcome = sendAs(world, tokenA, { type: "submit_answer", option: 1 });

    expect(repliesOf(outcome)).toEqual([{ type: "error", reason: "wrong_phase" }]);
  });

  it("cancels the game when a partner leaves, so a locked-in answer is never revealed", () => {
    const { world, tokenA, tokenB } = pairedWorld();
    sendAs(world, tokenA, { type: "start_game" });
    sendAs(world, tokenB, { type: "start_game" });
    sendAs(world, tokenA, { type: "submit_answer", option: 2 });

    const outcome = sendAs(world, tokenB, { type: "leave" });

    expect(outcome).toMatchObject({
      kind: "pair_changed",
      cancelledGame: { game: { phase: "cancelled", results: [] } },
    });
  });
});

import type { ClientMessage, ServerMessage } from "@tonight/shared";
import { describe, expect, it } from "vitest";
import { handleMessage, type MessageOutcome } from "./handle-message.ts";
import { createInMemoryPairStore } from "./in-memory-pair-store.ts";
import type { PairStore } from "./pair-store.ts";
import { createInvite, joinWithCode } from "./pairing.ts";
import { createPresence } from "./presence.ts";

/** Fixed time, so every test sees the same clock. */
const NOW = new Date("2026-11-30T21:00:00Z");

/** Empty presence: these tests are about replies, not about who is online. */
const NOBODY_ONLINE = createPresence();

/** Sends a hello from a socket that has not identified itself yet. */
function hello(store: PairStore, playerToken: string): MessageOutcome {
  return handleMessage(
    { type: "hello", playerToken },
    { senderToken: null, store, presence: NOBODY_ONLINE, now: NOW },
  );
}

/** Sends a message from a socket that already said hello as `senderToken`. */
function sendAs(
  store: PairStore,
  senderToken: string | null,
  message: ClientMessage,
): MessageOutcome {
  return handleMessage(message, { senderToken, store, presence: NOBODY_ONLINE, now: NOW });
}

/** Unwraps a reply, failing the test if the outcome was something else. */
function replyOf(outcome: MessageOutcome): ServerMessage {
  if (outcome.kind !== "reply") throw new Error(`expected a reply, got ${outcome.kind}`);
  return outcome.message;
}

describe("handleMessage: hello", () => {
  it("reports a pair that is waiting for a partner", () => {
    const store = createInMemoryPairStore();
    const invite = createInvite(store, NOW);

    const reply = replyOf(hello(store, invite.playerToken));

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
    const store = createInMemoryPairStore();
    const invite = createInvite(store, NOW);
    const join = joinWithCode(store, invite.inviteCode, null, NOW);
    if (!join.ok) throw new Error("setup failed: join was refused");

    const replyToA = replyOf(hello(store, invite.playerToken));
    const replyToB = replyOf(hello(store, join.playerToken));

    expect(replyToA).toMatchObject({ type: "pair_state", status: "paired", invite: null });
    expect(replyToB).toMatchObject({ type: "pair_state", status: "paired", invite: null });
  });

  it("reports a pair that has ended", () => {
    const store = createInMemoryPairStore();
    const invite = createInvite(store, NOW);
    const pair = store.findPairByPlayerToken(invite.playerToken)!;
    store.savePair({ ...pair, status: "ended", endedAt: NOW });

    const reply = replyOf(hello(store, invite.playerToken));

    expect(reply).toMatchObject({ type: "pair_state", status: "ended", invite: null });
  });

  it("tells the client it is unknown when the token matches no pair", () => {
    const store = createInMemoryPairStore();

    const reply = replyOf(hello(store, "not-a-real-token"));

    expect(reply).toEqual({ type: "unknown_player" });
  });

  it("never includes any player token in the reply", () => {
    const store = createInMemoryPairStore();
    const invite = createInvite(store, NOW);
    const join = joinWithCode(store, invite.inviteCode, null, NOW);
    if (!join.ok) throw new Error("setup failed: join was refused");

    const reply = JSON.stringify(replyOf(hello(store, invite.playerToken)));

    expect(reply).not.toContain(join.playerToken);
    expect(reply).not.toContain(invite.playerToken);
  });
});

describe("handleMessage: leave", () => {
  it("ends the pair and asks for both partners to be told", () => {
    const store = createInMemoryPairStore();
    const invite = createInvite(store, NOW);
    joinWithCode(store, invite.inviteCode, null, NOW);

    const outcome = sendAs(store, invite.playerToken, { type: "leave" });

    expect(outcome).toMatchObject({ kind: "pair_changed", pair: { status: "ended" } });
    expect(store.findPairByPlayerToken(invite.playerToken)?.status).toBe("ended");
  });

  it("refuses a socket that has not said hello", () => {
    const store = createInMemoryPairStore();

    const outcome = sendAs(store, null, { type: "leave" });

    expect(outcome).toEqual({
      kind: "reply",
      message: { type: "error", reason: "not_identified" },
    });
  });

  it("tells the client it is unknown when its token matches no pair", () => {
    const store = createInMemoryPairStore();

    const outcome = sendAs(store, "not-a-real-token", { type: "leave" });

    expect(outcome).toEqual({ kind: "reply", message: { type: "unknown_player" } });
  });
});

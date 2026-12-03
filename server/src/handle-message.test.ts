import { describe, expect, it } from "vitest";
import { handleMessage } from "./handle-message.ts";
import { createInMemoryPairStore } from "./in-memory-pair-store.ts";
import { createInvite, joinWithCode } from "./pairing.ts";
import { createPresence } from "./presence.ts";

/** Fixed time, so every test sees the same clock. */
const NOW = new Date("2026-11-30T21:00:00Z");

/** Empty presence: these tests are about replies, not about who is online. */
const NOBODY_ONLINE = createPresence();

describe("handleMessage: hello", () => {
  it("reports a pair that is waiting for a partner", () => {
    const store = createInMemoryPairStore();
    const invite = createInvite(store, NOW);

    const reply = handleMessage(
      { type: "hello", playerToken: invite.playerToken },
      store,
      NOBODY_ONLINE,
    );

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

    const replyToA = handleMessage(
      { type: "hello", playerToken: invite.playerToken },
      store,
      NOBODY_ONLINE,
    );
    const replyToB = handleMessage(
      { type: "hello", playerToken: join.playerToken },
      store,
      NOBODY_ONLINE,
    );

    expect(replyToA).toMatchObject({
      type: "pair_state",
      status: "paired",
      invite: null,
    });
    expect(replyToB).toMatchObject({
      type: "pair_state",
      status: "paired",
      invite: null,
    });
  });

  it("reports a pair that has ended", () => {
    const store = createInMemoryPairStore();
    const invite = createInvite(store, NOW);
    const pair = store.findPairByPlayerToken(invite.playerToken)!;
    store.savePair({ ...pair, status: "ended", endedAt: NOW });

    const reply = handleMessage(
      { type: "hello", playerToken: invite.playerToken },
      store,
      NOBODY_ONLINE,
    );

    expect(reply).toMatchObject({
      type: "pair_state",
      status: "ended",
      invite: null,
    });
  });

  it("tells the client it is unknown when the token matches no pair", () => {
    const store = createInMemoryPairStore();

    const reply = handleMessage(
      { type: "hello", playerToken: "not-a-real-token" },
      store,
      NOBODY_ONLINE,
    );

    expect(reply).toEqual({ type: "unknown_player" });
  });

  it("never includes any player token in the reply", () => {
    const store = createInMemoryPairStore();
    const invite = createInvite(store, NOW);
    const join = joinWithCode(store, invite.inviteCode, null, NOW);
    if (!join.ok) throw new Error("setup failed: join was refused");

    const reply = JSON.stringify(
      handleMessage({ type: "hello", playerToken: invite.playerToken }, store, NOBODY_ONLINE),
    );

    expect(reply).not.toContain(join.playerToken);
    expect(reply).not.toContain(invite.playerToken);
  });
});

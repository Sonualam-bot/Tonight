import { describe, expect, it } from "vitest";
import { createInMemoryPairStore } from "./in-memory-pair-store.ts";
import { createInvite, joinWithCode, leavePair } from "./pairing.ts";

/** Fixed starting time, so every test sees the same clock. */
const START = new Date("2026-11-17T21:00:00Z");

/** @returns The time `minutes` after START. */
function minutesAfter(minutes: number): Date {
  return new Date(START.getTime() + minutes * 60 * 1000);
}

describe("createInvite", () => {
  it("issues a 6-character code that expires 10 minutes later", async () => {
    const invite = await createInvite(createInMemoryPairStore(), START);

    expect(invite.inviteCode).toMatch(/^[A-Z2-9]{6}$/);
    expect(invite.inviteCodeExpiresAt).toEqual(minutesAfter(10));
  });

  it("saves a pair that is waiting for a partner", async () => {
    const store = createInMemoryPairStore();
    const invite = await createInvite(store, START);

    expect((await store.findPairByPlayerToken(invite.playerToken))?.status).toBe(
      "waiting_for_partner",
    );
  });
});

describe("joinWithCode", () => {
  it("pairs B with A and gives B a new token", async () => {
    const store = createInMemoryPairStore();
    const invite = await createInvite(store, START);

    const result = await joinWithCode(store, invite.inviteCode, null, minutesAfter(1));

    expect(result.ok).toBe(true);
    const pair = await store.findPairByPlayerToken(invite.playerToken);
    expect(pair?.status).toBe("paired");
    if (result.ok) expect(pair?.playerBToken).toBe(result.playerToken);
  });

  it("accepts a code typed in lowercase with spaces", async () => {
    const store = createInMemoryPairStore();
    const invite = await createInvite(store, START);

    const result = await joinWithCode(
      store,
      ` ${invite.inviteCode.toLowerCase()} `,
      null,
      minutesAfter(1),
    );

    expect(result.ok).toBe(true);
  });

  it("refuses a code no pair has", async () => {
    const store = createInMemoryPairStore();
    await createInvite(store, START);

    // "000000" can never be generated: 0 is not in the alphabet.
    const result = await joinWithCode(store, "000000", null, minutesAfter(1));

    expect(result).toEqual({ ok: false, reason: "code_not_found" });
  });

  it("accepts a code one second before it expires", async () => {
    const store = createInMemoryPairStore();
    const invite = await createInvite(store, START);
    const oneSecondBeforeExpiry = new Date(minutesAfter(10).getTime() - 1000);

    const result = await joinWithCode(store, invite.inviteCode, null, oneSecondBeforeExpiry);

    expect(result.ok).toBe(true);
  });

  it("refuses a code at the exact moment it expires", async () => {
    const store = createInMemoryPairStore();
    const invite = await createInvite(store, START);

    const result = await joinWithCode(store, invite.inviteCode, null, minutesAfter(10));

    expect(result).toEqual({ ok: false, reason: "code_expired" });
  });

  it("refuses a code that someone already used", async () => {
    const store = createInMemoryPairStore();
    const invite = await createInvite(store, START);
    await joinWithCode(store, invite.inviteCode, null, minutesAfter(1));

    const result = await joinWithCode(store, invite.inviteCode, null, minutesAfter(2));

    expect(result).toEqual({ ok: false, reason: "code_already_used" });
  });

  it("refuses when A ended the pair before anyone joined", async () => {
    const store = createInMemoryPairStore();
    const invite = await createInvite(store, START);
    const pair = (await store.findPairByPlayerToken(invite.playerToken))!;
    await store.savePair({ ...pair, status: "ended", endedAt: minutesAfter(1) });

    const result = await joinWithCode(store, invite.inviteCode, null, minutesAfter(2));

    expect(result).toEqual({ ok: false, reason: "invite_ended" });
  });

  it("refuses when A types their own code", async () => {
    const store = createInMemoryPairStore();
    const invite = await createInvite(store, START);

    const result = await joinWithCode(
      store,
      invite.inviteCode,
      invite.playerToken,
      minutesAfter(1),
    );

    expect(result).toEqual({ ok: false, reason: "own_invite" });
  });

  it("refuses a player who is already in a pair", async () => {
    const store = createInMemoryPairStore();
    const firstInvite = await createInvite(store, START);
    const firstJoin = await joinWithCode(store, firstInvite.inviteCode, null, minutesAfter(1));
    if (!firstJoin.ok) throw new Error("setup failed: first join was refused");
    const secondInvite = await createInvite(store, minutesAfter(2));

    const result = await joinWithCode(
      store,
      secondInvite.inviteCode,
      firstJoin.playerToken,
      minutesAfter(3),
    );

    expect(result).toEqual({ ok: false, reason: "already_paired" });
  });

  it("cancels the joiner's own unused invite", async () => {
    const store = createInMemoryPairStore();
    const ownInvite = await createInvite(store, START);
    const partnerInvite = await createInvite(store, START);

    await joinWithCode(store, partnerInvite.inviteCode, ownInvite.playerToken, minutesAfter(1));

    expect((await store.findPairByPlayerToken(ownInvite.playerToken))?.status).toBe("ended");
  });
});

describe("leavePair", () => {
  it("ends a paired pair and records when", async () => {
    const store = createInMemoryPairStore();
    const invite = await createInvite(store, START);
    await joinWithCode(store, invite.inviteCode, null, START);

    const result = await leavePair(store, invite.playerToken, minutesAfter(30));

    expect(result.ok).toBe(true);
    const pair = await store.findPairByPlayerToken(invite.playerToken);
    expect(pair?.status).toBe("ended");
    expect(pair?.endedAt).toEqual(minutesAfter(30));
  });

  it("lets either partner leave", async () => {
    const store = createInMemoryPairStore();
    const invite = await createInvite(store, START);
    const join = await joinWithCode(store, invite.inviteCode, null, START);
    if (!join.ok) throw new Error("setup failed: join was refused");

    await leavePair(store, join.playerToken, minutesAfter(5));

    expect((await store.findPairByPlayerToken(invite.playerToken))?.status).toBe("ended");
  });

  it("ends a pair that is still waiting, so its code stops working", async () => {
    const store = createInMemoryPairStore();
    const invite = await createInvite(store, START);

    await leavePair(store, invite.playerToken, minutesAfter(1));
    const join = await joinWithCode(store, invite.inviteCode, null, minutesAfter(2));

    expect(join).toEqual({ ok: false, reason: "invite_ended" });
  });

  it("succeeds again on a retry, without changing when it ended", async () => {
    const store = createInMemoryPairStore();
    const invite = await createInvite(store, START);
    await leavePair(store, invite.playerToken, minutesAfter(1));

    const retry = await leavePair(store, invite.playerToken, minutesAfter(9));

    expect(retry.ok).toBe(true);
    expect((await store.findPairByPlayerToken(invite.playerToken))?.endedAt).toEqual(minutesAfter(1));
  });

  it("returns the pair as it is after leaving", async () => {
    const store = createInMemoryPairStore();
    const invite = await createInvite(store, START);

    const result = await leavePair(store, invite.playerToken, minutesAfter(1));

    if (!result.ok) throw new Error("expected leave to succeed");
    expect(result.pair.status).toBe("ended");
  });

  it("refuses a token that belongs to no pair", async () => {
    const store = createInMemoryPairStore();

    const result = await leavePair(store, "not-a-real-token", START);

    expect(result).toEqual({ ok: false, reason: "unknown_player" });
  });
});

import { describe, expect, it } from "vitest";
import { createInMemoryPairStore } from "./in-memory-pair-store.ts";
import { pairStateFor, partnerTokenOf } from "./pair-state.ts";
import { createInvite, joinWithCode } from "./pairing.ts";
import { createPresence } from "./presence.ts";

/** Fixed time, so every test sees the same clock. */
const NOW = new Date("2026-11-30T21:00:00Z");

/** Creates a pair and joins it, returning the stored pair and both tokens. */
async function setUpPairedPair() {
  const store = createInMemoryPairStore();
  const invite = await createInvite(store, NOW);
  const join = await joinWithCode(store, invite.inviteCode, null, NOW);
  if (!join.ok) throw new Error("setup failed: join was refused");

  const pair = (await store.findPairByPlayerToken(invite.playerToken))!;
  return { pair, tokenA: invite.playerToken, tokenB: join.playerToken };
}

describe("partnerTokenOf", () => {
  it("gives each player the other's token", async () => {
    const { pair, tokenA, tokenB } = await setUpPairedPair();

    expect(partnerTokenOf(pair, tokenA)).toBe(tokenB);
    expect(partnerTokenOf(pair, tokenB)).toBe(tokenA);
  });

  it("gives null while nobody has joined", async () => {
    const store = createInMemoryPairStore();
    const invite = await createInvite(store, NOW);
    const pair = (await store.findPairByPlayerToken(invite.playerToken))!;

    expect(partnerTokenOf(pair, invite.playerToken)).toBeNull();
  });
});

describe("pairStateFor", () => {
  it("says the partner is offline while waiting, even if the player is online", async () => {
    const store = createInMemoryPairStore();
    const invite = await createInvite(store, NOW);
    const pair = (await store.findPairByPlayerToken(invite.playerToken))!;
    const presence = createPresence<object>();
    presence.add(invite.playerToken, {});

    const message = pairStateFor(pair, invite.playerToken, presence);

    expect(message.partnerOnline).toBe(false);
  });

  it("says the partner is online when the other player has a socket", async () => {
    const { pair, tokenA, tokenB } = await setUpPairedPair();
    const presence = createPresence<object>();
    presence.add(tokenB, {});

    expect(pairStateFor(pair, tokenA, presence).partnerOnline).toBe(true);
  });

  it("does not count the player's own socket as the partner being online", async () => {
    const { pair, tokenA, tokenB } = await setUpPairedPair();
    const presence = createPresence<object>();
    presence.add(tokenA, {});

    expect(pairStateFor(pair, tokenA, presence).partnerOnline).toBe(false);
    expect(pairStateFor(pair, tokenB, presence).partnerOnline).toBe(true);
  });
});

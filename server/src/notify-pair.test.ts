import type { ServerMessage } from "@tonight/shared";
import { describe, expect, it } from "vitest";
import { createInMemoryPairStore } from "./in-memory-pair-store.ts";
import {
  pushPairStateTo,
  pushPairStateToBoth,
  pushPairStateToPartner,
} from "./notify-pair.ts";
import { createInvite, joinWithCode } from "./pairing.ts";
import { createPresence } from "./presence.ts";
import type { MessageSink } from "./send.ts";

/** Fixed time, so every test sees the same clock. */
const NOW = new Date("2026-11-30T21:00:00Z");

/** A socket that records what was sent to it, instead of using the network. */
type RecordingSocket = MessageSink & { received: ServerMessage[] };

/** Creates a socket that keeps every message sent to it, parsed. */
function recordingSocket(): RecordingSocket {
  const received: ServerMessage[] = [];
  return { received, send: (data) => received.push(JSON.parse(data)) };
}

/** Creates a pair, joins it, and returns the stored pair and both tokens. */
async function setUpPairedPair() {
  const store = createInMemoryPairStore();
  const invite = await createInvite(store, NOW);
  const join = await joinWithCode(store, invite.inviteCode, null, NOW);
  if (!join.ok) throw new Error("setup failed: join was refused");

  const pair = (await store.findPairByPlayerToken(invite.playerToken))!;
  return { pair, tokenA: invite.playerToken, tokenB: join.playerToken };
}

describe("pushPairStateTo", () => {
  it("sends to every open socket of the player", async () => {
    const { pair, tokenA } = await setUpPairedPair();
    const presence = createPresence<RecordingSocket>();
    const phone = recordingSocket();
    const laptop = recordingSocket();
    presence.add(tokenA, phone);
    presence.add(tokenA, laptop);

    pushPairStateTo(pair, tokenA, presence);

    expect(phone.received).toEqual([expect.objectContaining({ type: "pair_state" })]);
    expect(laptop.received).toEqual([expect.objectContaining({ type: "pair_state" })]);
  });

  it("does nothing for a player who is offline", async () => {
    const { pair, tokenA } = await setUpPairedPair();
    const presence = createPresence<RecordingSocket>();

    expect(() => pushPairStateTo(pair, tokenA, presence)).not.toThrow();
  });
});

describe("pushPairStateToPartner", () => {
  it("tells B that A came online, and sends nothing to A", async () => {
    const { pair, tokenA, tokenB } = await setUpPairedPair();
    const presence = createPresence<RecordingSocket>();
    const socketA = recordingSocket();
    const socketB = recordingSocket();
    presence.add(tokenB, socketB);
    presence.add(tokenA, socketA);

    pushPairStateToPartner(pair, tokenA, presence);

    expect(socketB.received).toEqual([
      expect.objectContaining({ type: "pair_state", partnerOnline: true }),
    ]);
    expect(socketA.received).toEqual([]);
  });

  it("tells B that A went offline", async () => {
    const { pair, tokenA, tokenB } = await setUpPairedPair();
    const presence = createPresence<RecordingSocket>();
    const socketA = recordingSocket();
    const socketB = recordingSocket();
    presence.add(tokenA, socketA);
    presence.add(tokenB, socketB);

    presence.remove(tokenA, socketA);
    pushPairStateToPartner(pair, tokenA, presence);

    expect(socketB.received).toEqual([
      expect.objectContaining({ type: "pair_state", partnerOnline: false }),
    ]);
  });

  it("sends nothing while nobody has joined", async () => {
    const store = createInMemoryPairStore();
    const invite = await createInvite(store, NOW);
    const pair = (await store.findPairByPlayerToken(invite.playerToken))!;
    const presence = createPresence<RecordingSocket>();
    const socketA = recordingSocket();
    presence.add(invite.playerToken, socketA);

    pushPairStateToPartner(pair, invite.playerToken, presence);

    expect(socketA.received).toEqual([]);
  });
});

describe("pushPairStateToBoth", () => {
  it("tells waiting A that B joined, each with their own view", async () => {
    const { pair, tokenA, tokenB } = await setUpPairedPair();
    const presence = createPresence<RecordingSocket>();
    const socketA = recordingSocket();
    const socketB = recordingSocket();
    presence.add(tokenA, socketA);
    presence.add(tokenB, socketB);

    pushPairStateToBoth(pair, presence);

    expect(socketA.received).toEqual([
      { type: "pair_state", status: "paired", partnerOnline: true, invite: null },
    ]);
    expect(socketB.received).toEqual([
      { type: "pair_state", status: "paired", partnerOnline: true, invite: null },
    ]);
  });

  it("never sends any token", async () => {
    const { pair, tokenA, tokenB } = await setUpPairedPair();
    const presence = createPresence<RecordingSocket>();
    const socketA = recordingSocket();
    presence.add(tokenA, socketA);

    pushPairStateToBoth(pair, presence);

    const sent = JSON.stringify(socketA.received);
    expect(sent).not.toContain(tokenA);
    expect(sent).not.toContain(tokenB);
  });
});

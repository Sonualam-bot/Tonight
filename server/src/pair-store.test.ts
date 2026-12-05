import { beforeEach, describe, expect, it } from "vitest";
import { openDatabase } from "./database.ts";
import { createInMemoryPairStore } from "./in-memory-pair-store.ts";
import type { Pair } from "./pair.ts";
import type { PairStore } from "./pair-store.ts";
import { createSqlitePairStore } from "./sqlite-pair-store.ts";

/** Fixed time, so every test sees the same clock. */
const NOW = new Date("2026-12-05T21:00:00.000Z");

/** A pair still waiting for B. */
function waitingPair(id: string): Pair {
  return {
    id,
    inviteCode: `CODE${id}`,
    inviteCodeExpiresAt: new Date(NOW.getTime() + 10 * 60_000),
    status: "waiting_for_partner",
    playerAToken: `token-a-${id}`,
    playerBToken: null,
    createdAt: NOW,
    endedAt: null,
  };
}

/** Both stores, so one set of tests can check that they behave the same. */
const IMPLEMENTATIONS: [string, () => PairStore][] = [
  ["in memory", () => createInMemoryPairStore()],
  ["SQLite", () => createSqlitePairStore(openDatabase(":memory:"))],
];

/**
 * The PairStore contract: every implementation must pass these same tests, so pairing logic
 * can use either one without knowing which (Liskov substitution).
 */
describe.each(IMPLEMENTATIONS)("pair store (%s)", (_name, createStore) => {
  let store: PairStore;

  beforeEach(() => {
    store = createStore();
  });

  it("finds nothing in an empty store", () => {
    expect(store.findPairByInviteCode("NOPE")).toBeUndefined();
    expect(store.findPairByPlayerToken("nobody")).toBeUndefined();
  });

  it("gives back a saved pair exactly, dates and nulls included", () => {
    const pair = waitingPair("1");

    store.savePair(pair);

    expect(store.findPairByInviteCode(pair.inviteCode)).toEqual(pair);
  });

  it("finds a pair by either player's token", () => {
    const pair = { ...waitingPair("1"), status: "paired" as const, playerBToken: "token-b-1" };
    store.savePair(pair);

    expect(store.findPairByPlayerToken("token-a-1")).toEqual(pair);
    expect(store.findPairByPlayerToken("token-b-1")).toEqual(pair);
  });

  it("replaces a pair when it is saved again with the same id", () => {
    store.savePair(waitingPair("1"));
    const ended = { ...waitingPair("1"), status: "ended" as const, endedAt: NOW };

    store.savePair(ended);

    expect(store.findPairByPlayerToken("token-a-1")).toEqual(ended);
  });

  it("keeps different pairs apart", () => {
    store.savePair(waitingPair("1"));
    store.savePair(waitingPair("2"));

    expect(store.findPairByInviteCode("CODE2")?.id).toBe("2");
    expect(store.findPairByPlayerToken("token-a-1")?.id).toBe("1");
  });
});

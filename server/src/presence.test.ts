import { describe, expect, it } from "vitest";
import { createPresence } from "./presence.ts";

/**
 * A stand-in for a real WebSocket. Presence only stores and compares sockets,
 * so any object works, and the tests need no network.
 */
type FakeSocket = { name: string };

describe("presence", () => {
  it("knows nobody before anyone connects", () => {
    const presence = createPresence<FakeSocket>();

    expect(presence.isOnline("token-a")).toBe(false);
    expect(presence.socketsOf("token-a")).toEqual([]);
  });

  it("marks a player online once a socket is added", () => {
    const presence = createPresence<FakeSocket>();
    const phone = { name: "phone" };

    presence.add("token-a", phone);

    expect(presence.isOnline("token-a")).toBe(true);
    expect(presence.socketsOf("token-a")).toEqual([phone]);
  });

  it("keeps every socket of a player with two tabs open", () => {
    const presence = createPresence<FakeSocket>();
    const phone = { name: "phone" };
    const laptop = { name: "laptop" };

    presence.add("token-a", phone);
    presence.add("token-a", laptop);

    expect(presence.socketsOf("token-a")).toEqual([phone, laptop]);
  });

  it("counts the same socket only once if it is added twice", () => {
    const presence = createPresence<FakeSocket>();
    const phone = { name: "phone" };

    presence.add("token-a", phone);
    presence.add("token-a", phone);

    expect(presence.socketsOf("token-a")).toEqual([phone]);
  });

  it("stays online while at least one socket is left", () => {
    const presence = createPresence<FakeSocket>();
    const phone = { name: "phone" };
    const laptop = { name: "laptop" };
    presence.add("token-a", phone);
    presence.add("token-a", laptop);

    presence.remove("token-a", phone);

    expect(presence.isOnline("token-a")).toBe(true);
    expect(presence.socketsOf("token-a")).toEqual([laptop]);
  });

  it("goes offline when the last socket is removed", () => {
    const presence = createPresence<FakeSocket>();
    const phone = { name: "phone" };
    presence.add("token-a", phone);

    presence.remove("token-a", phone);

    expect(presence.isOnline("token-a")).toBe(false);
    expect(presence.socketsOf("token-a")).toEqual([]);
  });

  it("ignores removing a socket that was never added", () => {
    const presence = createPresence<FakeSocket>();
    const phone = { name: "phone" };
    presence.add("token-a", phone);

    presence.remove("token-a", { name: "stranger" });
    presence.remove("token-b", phone);

    expect(presence.socketsOf("token-a")).toEqual([phone]);
    expect(presence.isOnline("token-b")).toBe(false);
  });

  it("keeps each player's sockets separate", () => {
    const presence = createPresence<FakeSocket>();
    const socketA = { name: "a" };
    const socketB = { name: "b" };

    presence.add("token-a", socketA);
    presence.add("token-b", socketB);
    presence.remove("token-a", socketA);

    expect(presence.isOnline("token-a")).toBe(false);
    expect(presence.socketsOf("token-b")).toEqual([socketB]);
  });
});

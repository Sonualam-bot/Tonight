import { describe, expect, it } from "vitest";
import { createHeartbeat } from "./heartbeat.ts";

/** A fake socket that records pings and whether it was terminated. */
function fakeSocket() {
  return {
    pings: 0,
    terminated: false,
    ping() {
      this.pings += 1;
    },
    terminate() {
      this.terminated = true;
    },
  };
}

describe("heartbeat", () => {
  it("gives a new socket a full interval before it must answer", () => {
    const heartbeat = createHeartbeat<ReturnType<typeof fakeSocket>>();
    const socket = fakeSocket();
    heartbeat.track(socket);

    heartbeat.sweep();

    expect(socket).toMatchObject({ pings: 1, terminated: false });
  });

  it("keeps a socket that answers every ping", () => {
    const heartbeat = createHeartbeat<ReturnType<typeof fakeSocket>>();
    const socket = fakeSocket();
    heartbeat.track(socket);

    for (let i = 0; i < 3; i++) {
      heartbeat.sweep();
      heartbeat.heard(socket);
    }

    expect(socket).toMatchObject({ pings: 3, terminated: false });
  });

  it("terminates a socket that stayed silent for a whole interval", () => {
    const heartbeat = createHeartbeat<ReturnType<typeof fakeSocket>>();
    const socket = fakeSocket();
    heartbeat.track(socket);

    heartbeat.sweep(); // pinged
    heartbeat.sweep(); // no answer since: dead

    expect(socket.terminated).toBe(true);
  });

  it("stops checking a socket once it is terminated", () => {
    const heartbeat = createHeartbeat<ReturnType<typeof fakeSocket>>();
    const socket = fakeSocket();
    heartbeat.track(socket);
    heartbeat.sweep();
    heartbeat.sweep();

    heartbeat.sweep();

    expect(socket.pings).toBe(1);
  });

  it("stops checking a socket that was forgotten after it closed", () => {
    const heartbeat = createHeartbeat<ReturnType<typeof fakeSocket>>();
    const socket = fakeSocket();
    heartbeat.track(socket);

    heartbeat.forget(socket);
    heartbeat.sweep();

    expect(socket).toMatchObject({ pings: 0, terminated: false });
  });

  it("judges each socket on its own", () => {
    const heartbeat = createHeartbeat<ReturnType<typeof fakeSocket>>();
    const alive = fakeSocket();
    const silent = fakeSocket();
    heartbeat.track(alive);
    heartbeat.track(silent);

    heartbeat.sweep();
    heartbeat.heard(alive);
    heartbeat.sweep();

    expect(alive.terminated).toBe(false);
    expect(silent.terminated).toBe(true);
  });
});

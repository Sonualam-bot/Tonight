import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PING_AFTER_QUIET_MS, PONG_TIMEOUT_MS, startHeartbeat } from "./heartbeat.ts";

/** A heartbeat with spies for what it does. */
function watched() {
  const sendPing = vi.fn();
  const onDead = vi.fn();
  const heartbeat = startHeartbeat({ sendPing, onDead });
  return { sendPing, onDead, heartbeat };
}

describe("startHeartbeat", () => {
  // Fake timers: the test moves the clock itself, so 25 seconds take no time at all.
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("stays quiet while messages keep arriving", () => {
    const { sendPing, heartbeat } = watched();

    for (let i = 0; i < 5; i++) {
      vi.advanceTimersByTime(PING_AFTER_QUIET_MS - 1);
      heartbeat.heard();
    }

    expect(sendPing).not.toHaveBeenCalled();
  });

  it("pings after a quiet spell", () => {
    const { sendPing } = watched();

    vi.advanceTimersByTime(PING_AFTER_QUIET_MS);

    expect(sendPing).toHaveBeenCalledTimes(1);
  });

  it("declares the connection dead when nothing answers the ping", () => {
    const { onDead } = watched();

    vi.advanceTimersByTime(PING_AFTER_QUIET_MS + PONG_TIMEOUT_MS);

    expect(onDead).toHaveBeenCalledTimes(1);
  });

  it("counts any message after the ping as proof of life, not only pong", () => {
    const { onDead, heartbeat } = watched();
    vi.advanceTimersByTime(PING_AFTER_QUIET_MS);

    heartbeat.heard();
    vi.advanceTimersByTime(PONG_TIMEOUT_MS);

    expect(onDead).not.toHaveBeenCalled();
  });

  it("does nothing at all once stopped", () => {
    const { sendPing, onDead, heartbeat } = watched();

    heartbeat.stop();
    vi.advanceTimersByTime(10 * PING_AFTER_QUIET_MS);

    expect(sendPing).not.toHaveBeenCalled();
    expect(onDead).not.toHaveBeenCalled();
  });
});

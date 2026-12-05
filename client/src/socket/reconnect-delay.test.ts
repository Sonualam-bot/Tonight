import { describe, expect, it } from "vitest";
import { MAX_RECONNECT_DELAY_MS, reconnectDelay } from "./reconnect-delay.ts";

/** A `random` that always returns the same number, so delays are exact. */
const fixed = (value: number) => () => value;

describe("reconnectDelay", () => {
  it("waits between 250 and 500 ms before the first retry", () => {
    expect(reconnectDelay(0, fixed(0))).toBe(250);
    expect(reconnectDelay(0, fixed(0.5))).toBe(375);
    expect(reconnectDelay(0, fixed(0.999))).toBeLessThan(500);
  });

  it("doubles the wait with every failed attempt", () => {
    expect(reconnectDelay(1, fixed(0))).toBe(500);
    expect(reconnectDelay(2, fixed(0))).toBe(1000);
    expect(reconnectDelay(3, fixed(0))).toBe(2000);
  });

  it("never waits longer than the cap, however many attempts failed", () => {
    expect(reconnectDelay(10, fixed(0))).toBe(MAX_RECONNECT_DELAY_MS / 2);
    expect(reconnectDelay(10, fixed(0.999))).toBeLessThan(MAX_RECONNECT_DELAY_MS);
  });

  it("stays a real number even after thousands of attempts", () => {
    // 2 ** 5000 is Infinity in JavaScript; the cap must still win.
    expect(reconnectDelay(5000, fixed(0.5))).toBe(MAX_RECONNECT_DELAY_MS * 0.75);
  });

  it("spreads clients out: different random numbers give different waits", () => {
    const delays = [0.1, 0.4, 0.7].map((value) => reconnectDelay(4, fixed(value)));

    expect(new Set(delays).size).toBe(3);
  });
});

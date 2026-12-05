/** The wait before the first retry, before jitter. */
export const BASE_RECONNECT_DELAY_MS = 500;

/** The longest the client ever waits between retries. */
export const MAX_RECONNECT_DELAY_MS = 10_000;

/**
 * How long to wait before reconnect attempt number `attempt`: exponential backoff with jitter.
 * The ceiling doubles with each failed attempt (500 ms, 1 s, 2 s ...) up to a cap, so a server
 * that is down gets more and more breathing room. The wait is a random point in the upper half
 * of the ceiling, so thousands of phones dropped by the same restart do not all come back in
 * the same millisecond (the "thundering herd").
 *
 * @param attempt - How many attempts have failed so far; 0 for the first retry.
 * @param random - Returns a number in [0, 1). Defaults to Math.random; tests pass their own.
 * @returns The wait in milliseconds.
 */
export function reconnectDelay(attempt: number, random: () => number = Math.random): number {
  // Math.min also tames Infinity: 2 ** 5000 overflows, but the cap still wins.
  const ceiling = Math.min(MAX_RECONNECT_DELAY_MS, BASE_RECONNECT_DELAY_MS * 2 ** attempt);
  const half = ceiling / 2;
  return half + random() * half;
}

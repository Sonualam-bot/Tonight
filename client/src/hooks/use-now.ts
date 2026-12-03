import { useEffect, useState } from "react";

/**
 * The current time, refreshed every `intervalMs` while the calling component is mounted.
 * Callers derive what they need (like seconds left) from this, so a late or skipped
 * tick never makes the result drift.
 *
 * @param intervalMs - How often to refresh, in milliseconds.
 * @returns The current time in milliseconds since 1970 (same as `Date.now()`).
 */
export function useNow(intervalMs: number): number {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(timer);
  }, [intervalMs]);

  return now;
}

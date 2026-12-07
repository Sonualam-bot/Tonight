import { useEffect, useState } from "react";

/** How long a wait looks normal. Past this, the server is probably waking up. */
export const WAKING_HINT_AFTER_MS = 3000;

/**
 * Explains a long wait: the free host sleeps when nobody has played for a while, and waking it
 * takes up to a minute. Shows nothing for the first few seconds, so a normal wait stays quiet.
 *
 * Render it only while waiting. The clock starts when it mounts and stops when it unmounts,
 * so it needs no on/off prop: React's mount and unmount do the job.
 */
export function WakingHint() {
  const [shown, setShown] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setShown(true), WAKING_HINT_AFTER_MS);
    return () => clearTimeout(timer);
  }, []);

  if (!shown) return null;
  return (
    <p className="muted" role="status">
      Waking up the server. After a quiet spell this can take up to a minute.
    </p>
  );
}

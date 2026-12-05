/** After this long with no message from the server, ask whether it is still there. */
export const PING_AFTER_QUIET_MS = 25_000;

/** How long to wait for any answer to that ping before giving the connection up. */
export const PONG_TIMEOUT_MS = 10_000;

/** What the heartbeat needs from the connection. */
export type HeartbeatOptions = {
  /** Sends an app-level `ping` message. */
  sendPing: () => void;
  /** Called once if the server stops answering. */
  onDead: () => void;
};

/** A running heartbeat. */
export type Heartbeat = {
  /** Records that a message arrived: the connection is alive, so the quiet spell starts over. */
  heard: () => void;
  /** Cancels every timer. */
  stop: () => void;
};

/**
 * Notices a connection that died without closing. When a phone loses signal the socket often
 * just goes quiet, and the browser may not fire `close` for minutes. Any message counts as
 * proof of life, so a busy connection never sends a ping at all.
 *
 * @param options - How to ping, and what to do when the server is gone.
 * @returns The heartbeat, to feed with `heard` and end with `stop`.
 */
export function startHeartbeat({ sendPing, onDead }: HeartbeatOptions): Heartbeat {
  let quietTimer: ReturnType<typeof setTimeout> | undefined;
  let deadTimer: ReturnType<typeof setTimeout> | undefined;

  /** Starts (or restarts) the quiet spell; a ping goes out if it runs out. */
  function waitForQuiet(): void {
    clearTimeout(quietTimer);
    quietTimer = setTimeout(checkAlive, PING_AFTER_QUIET_MS);
  }

  /** Pings, and gives the server a short time to answer. */
  function checkAlive(): void {
    sendPing();
    deadTimer = setTimeout(onDead, PONG_TIMEOUT_MS);
  }

  waitForQuiet();

  return {
    heard: () => {
      clearTimeout(deadTimer);
      deadTimer = undefined;
      waitForQuiet();
    },
    stop: () => {
      clearTimeout(quietTimer);
      clearTimeout(deadTimer);
    },
  };
}

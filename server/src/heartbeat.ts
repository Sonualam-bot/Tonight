/** How often the server checks every socket, in milliseconds. */
export const HEARTBEAT_INTERVAL_MS = 30_000;

/** The two things the heartbeat needs from a socket. A `ws` WebSocket has both. */
export type PingableSocket = {
  /** Sends a WebSocket protocol ping. Browsers answer it with a pong automatically. */
  ping(): void;
  /** Drops the connection at once, without the closing handshake a dead peer cannot answer. */
  terminate(): void;
};

/** Finds sockets whose other end has silently gone away. */
export type Heartbeat<Socket extends PingableSocket> = {
  /** Starts checking a new socket. */
  track(socket: Socket): void;
  /** Records a pong: the socket is alive. */
  heard(socket: Socket): void;
  /** Stops checking a socket that has closed. */
  forget(socket: Socket): void;
  /**
   * One round of checks, run every interval: terminates each socket that has not answered
   * since the last round, and pings the rest. A dead socket goes within two intervals.
   */
  sweep(): void;
};

/**
 * Creates a heartbeat. A phone that loses signal often never closes its socket: it just goes
 * quiet, and the server would show it as online forever. Terminating it fires `close`, so the
 * usual close handling (presence, telling the partner) runs with no extra code.
 *
 * @returns An empty heartbeat. Call `sweep` on an interval.
 */
export function createHeartbeat<Socket extends PingableSocket>(): Heartbeat<Socket> {
  // true: heard from since the last sweep.
  const aliveBySocket = new Map<Socket, boolean>();

  return {
    track(socket) {
      aliveBySocket.set(socket, true);
    },
    heard(socket) {
      if (aliveBySocket.has(socket)) aliveBySocket.set(socket, true);
    },
    forget(socket) {
      aliveBySocket.delete(socket);
    },
    sweep() {
      for (const [socket, alive] of aliveBySocket) {
        if (!alive) {
          aliveBySocket.delete(socket);
          socket.terminate();
          continue;
        }
        aliveBySocket.set(socket, false);
        socket.ping();
      }
    },
  };
}

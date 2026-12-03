/**
 * Which sockets are open for each player, so the server can push to them.
 * Generic over the socket type: the server uses real WebSockets, tests use plain objects.
 */
export type Presence<Socket> = {
  /** Records that `socket` belongs to the player with `token`. Adding the same socket twice is harmless. */
  add(token: string, socket: Socket): void;
  /** Forgets `socket` for this player. Does nothing if it was never added. */
  remove(token: string, socket: Socket): void;
  /** Every open socket of this player, as a copy; empty if they have none. */
  socketsOf(token: string): Socket[];
  /** Whether this player has at least one open socket. */
  isOnline(token: string): boolean;
};

/**
 * Creates an empty presence registry, kept in memory.
 *
 * @returns A registry with no players online.
 */
export function createPresence<Socket>(): Presence<Socket> {
  // A Set per player: one player can have several tabs or devices open at once.
  const socketsByToken = new Map<string, Set<Socket>>();

  return {
    add(token, socket) {
      const sockets = socketsByToken.get(token) ?? new Set<Socket>();
      sockets.add(socket);
      socketsByToken.set(token, sockets);
    },

    remove(token, socket) {
      const sockets = socketsByToken.get(token);
      if (sockets === undefined) return;

      sockets.delete(socket);
      // Drop empty Sets, so the Map does not grow forever and "online" means "has a key".
      if (sockets.size === 0) socketsByToken.delete(token);
    },

    socketsOf(token) {
      // A copy, so callers can loop over it even if a socket is removed meanwhile.
      return [...(socketsByToken.get(token) ?? [])];
    },

    isOnline(token) {
      return socketsByToken.has(token);
    },
  };
}

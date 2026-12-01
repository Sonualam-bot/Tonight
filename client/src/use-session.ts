import { useEffect, useState } from "react";
import type { ServerMessage } from "@tonight/shared";
import { SERVER_URL } from "./config.ts";
import { connectToServer } from "./connection.ts";
import { forgetPlayerToken, loadPlayerToken } from "./player-token.ts";

/** The pair state as the server last reported it. */
type PairState = Extract<ServerMessage, { type: "pair_state" }>;

/**
 * What the screen needs to know about this player's connection.
 * - `connecting`: we have a token but no reply from the server yet (or the connection dropped).
 * - `needs_pairing`: no valid token; show the start screen.
 * - `connected`: the server replied with the pair state.
 */
export type Session =
  | { kind: "connecting" }
  | { kind: "needs_pairing" }
  | { kind: "connected"; pairState: PairState };

/**
 * Connects to the server for as long as the calling component is mounted.
 *
 * @returns The current session: connecting, needs pairing, or connected with the pair state.
 */
export function useSession(): Session {
  const [session, setSession] = useState<Session>(() =>
    loadPlayerToken() === null ? { kind: "needs_pairing" } : { kind: "connecting" },
  );

  useEffect(() => {
    const token = loadPlayerToken();
    if (token === null) return; // new player: no connection needed yet

    const connection = connectToServer(SERVER_URL, {
      onOpen: () => connection.send({ type: "hello", playerToken: token }),
      onMessage: (message) => {
        if (message.type === "unknown_player") {
          // The saved token is dead, so this is a new player again.
          forgetPlayerToken();
          setSession({ kind: "needs_pairing" });
        }
        if (message.type === "pair_state") {
          setSession({ kind: "connected", pairState: message });
        }
      },
      // We still know who the player is; reconnecting comes in roadmap step 8.
      onClose: () => setSession({ kind: "connecting" }),
    });

    return () => connection.close();
  }, []);

  return session;
}

import { useCallback, useEffect, useRef, useState } from "react";
import type { ClientMessage, GameView, ServerMessage } from "@tonight/shared";
import { SERVER_URL } from "../config.ts";
import { connectToServer, type Connection } from "../socket/connection.ts";
import {
  forgetPlayerToken,
  loadPlayerToken,
  savePlayerToken,
} from "../storage/player-token.ts";

/** The pair state as the server last reported it. */
type PairState = Extract<ServerMessage, { type: "pair_state" }>;

/**
 * What the screen needs to know about this player's connection.
 * - `connecting`: we have a token but no reply from the server yet (or the connection dropped).
 * - `needs_pairing`: no valid token; show the start screen.
 * - `connected`: the server replied with the pair state, and the game if there is one.
 */
export type Session =
  | { kind: "connecting" }
  | { kind: "needs_pairing" }
  | { kind: "connected"; pairState: PairState; game: GameView | null };

/** What useSession hands to the screens. */
export type SessionHandle = {
  session: Session;
  /** Begins a session with a token from `POST /pairs` or `POST /pairs/join`. */
  startSession: (token: string) => void;
  /**
   * Asks the server to end the pair. The token is forgotten only once the server
   * confirms with `pair_state: ended`, so a lost message never strands the partner.
   * Returns whether the request was sent.
   */
  leave: () => boolean;
  /** Forgets the token and returns to the start screen, e.g. after the partner left. */
  forgetPair: () => void;
  /** Taps Start. Returns whether it was sent; the screen changes when the server confirms. */
  startGame: () => boolean;
  /** Locks in an option (0-3). Returns whether it was sent. */
  submitAnswer: (option: number) => boolean;
};

/**
 * Connects to the server for as long as the calling component is mounted.
 *
 * @returns The current session, and the actions that change it.
 */
export function useSession(): SessionHandle {
  const [session, setSession] = useState<Session>(() =>
    loadPlayerToken() === null ? { kind: "needs_pairing" } : { kind: "connecting" },
  );
  const [token, setToken] = useState(() => loadPlayerToken());

  // Refs, not state: changing them must not re-render or reconnect.
  const connectionRef = useRef<Connection | null>(null);
  // True after this player asked to leave, so their own "ended" means "go to the start".
  const leaveRequestedRef = useRef(false);

  const startSession = (newToken: string) => {
    setSession({ kind: "connecting" });
    setToken(newToken);
    savePlayerToken(newToken);
  };

  const forgetPair = useCallback(() => {
    leaveRequestedRef.current = false;
    forgetPlayerToken();
    setToken(null);
    setSession({ kind: "needs_pairing" });
  }, []);

  /** Sends a message on the open connection, if there is one. */
  const send = (message: ClientMessage): boolean => connectionRef.current?.send(message) ?? false;

  const leave = () => {
    const sent = send({ type: "leave" });
    if (sent) leaveRequestedRef.current = true;
    return sent;
  };

  const startGame = () => send({ type: "start_game" });
  const submitAnswer = (option: number) => send({ type: "submit_answer", option });

  useEffect(() => {
    if (token === null) return; // new player: no connection needed yet

    const connection = connectToServer(SERVER_URL, {
      onOpen: () => connection.send({ type: "hello", playerToken: token }),
      onMessage: (message) => {
        switch (message.type) {
          case "unknown_player":
            // The saved token is dead, so this is a new player again.
            forgetPair();
            return;

          case "pair_state":
            // The server confirmed our own leave: straight to the start screen.
            if (message.status === "ended" && leaveRequestedRef.current) {
              forgetPair();
              return;
            }
            // Functional update: keep the game we already know while the pair changes.
            setSession((previous) => ({
              kind: "connected",
              pairState: message,
              game: previous.kind === "connected" ? previous.game : null,
            }));
            return;

          case "game_state":
            setSession((previous) =>
              previous.kind === "connected" ? { ...previous, game: message.game } : previous,
            );
            return;

          case "error":
            // Mostly late or repeated taps; the next pushed state shows the truth anyway.
            console.warn(`The server refused that: ${message.reason}`);
            return;
        }
      },
      // We still know who the player is; reconnecting comes in roadmap step 8.
      onClose: () => setSession({ kind: "connecting" }),
    });
    connectionRef.current = connection;

    return () => {
      connectionRef.current = null;
      connection.close();
    };
  }, [token, forgetPair]);

  return { session, startSession, leave, forgetPair, startGame, submitAnswer };
}

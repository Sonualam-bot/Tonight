import { useCallback, useEffect, useRef, useState } from "react";
import type { ClientMessage, GameView, ServerMessage } from "@tonight/shared";
import { SERVER_URL } from "../config.ts";
import { connectToServer, type Connection } from "../socket/connection.ts";
import { reconnectDelay } from "../socket/reconnect-delay.ts";
import {
  forgetPlayerToken,
  loadPlayerToken,
  savePlayerToken,
} from "../storage/player-token.ts";

/** The pair state as the server last reported it. */
type PairState = Extract<ServerMessage, { type: "pair_state" }>;

/**
 * What the screen needs to know about this player's connection.
 * - `connecting`: we have a token but no reply from the server yet.
 * - `needs_pairing`: no valid token; show the start screen.
 * - `connected`: the server replied with the pair state, and the game if there is one.
 *   `reconnecting` is true while the socket is down and we are retrying: the last known
 *   screen stays up instead of being replaced, and actions fail gently until it is back.
 */
export type Session =
  | { kind: "connecting" }
  | { kind: "needs_pairing" }
  | { kind: "connected"; pairState: PairState; game: GameView | null; reconnecting: boolean };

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
  // Also resent after a reconnect, in case the drop swallowed it.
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
    // A const after the check, because the functions below are hoisted and lose the narrowing.
    const playerToken: string = token;

    // Local to this effect run: a new token starts a fresh loop with its own counters.
    let connection: Connection | null = null;
    let retryTimer: ReturnType<typeof setTimeout> | undefined;
    let failedAttempts = 0;
    let stopped = false;

    /** Opens a socket and says hello. Every (re)connect goes through here. */
    function connect(): void {
      retryTimer = undefined;
      const current = connectToServer(SERVER_URL, {
        onOpen: () => {
          current.send({ type: "hello", playerToken });
          // A leave sent just before a drop may have been lost. Leaving is idempotent
          // on the server, so sending it again is always safe.
          if (leaveRequestedRef.current) current.send({ type: "leave" });
        },
        onMessage: (message) => {
          // Reset only once the server answers: a server that accepts the socket and then
          // crashes would otherwise be retried at full speed forever.
          failedAttempts = 0;
          handleMessage(message);
        },
        onClose: () => {
          connectionRef.current = null;
          showReconnecting();
          scheduleRetry();
        },
      });
      connection = current;
      connectionRef.current = current;
    }

    /** Waits a little longer after every failure, with jitter, then connects again. */
    function scheduleRetry(): void {
      if (stopped) return;
      retryTimer = setTimeout(connect, reconnectDelay(failedAttempts));
      failedAttempts += 1;
    }

    /** Skips the wait when there is a good reason to think the network is back. */
    function retryNow(): void {
      // Only while waiting: a socket that is open or still opening must not get a twin.
      if (retryTimer === undefined) return;
      clearTimeout(retryTimer);
      connect();
    }

    /** Retries the moment the phone is unlocked or the tab comes back to the front. */
    function handleVisibilityChange(): void {
      if (document.visibilityState === "visible") retryNow();
    }

    /** Keeps the last known screen up and marks it as reconnecting. */
    function showReconnecting(): void {
      setSession((previous) =>
        previous.kind === "connected" ? { ...previous, reconnecting: true } : { kind: "connecting" },
      );
    }

    /** Turns one server message into a session change. */
    function handleMessage(message: ServerMessage): void {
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
          // The hello reply always starts with pair_state, so this also ends "reconnecting".
          setSession((previous) => ({
            kind: "connected",
            pairState: message,
            game: previous.kind === "connected" ? previous.game : null,
            reconnecting: false,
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
    }

    connect();
    window.addEventListener("online", retryNow);
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      // Stop everything this run started, so no stray retry fires after a leave or a new token.
      stopped = true;
      clearTimeout(retryTimer);
      window.removeEventListener("online", retryNow);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      connectionRef.current = null;
      connection?.close();
    };
  }, [token, forgetPair]);

  return { session, startSession, leave, forgetPair, startGame, submitAnswer };
}

/**
 * Messages the client sends to the server.
 * These are intents: requests the server may accept or reject.
 */
export type ClientMessage =
  | {
      type: "hello";
      /** Secret, unguessable token that identifies the player on every (re)connect. */
      playerToken: string;
    }
  | {
      /** End the pair. Carries no token: the server knows who sent it from the earlier hello. */
      type: "leave";
    }
  | { /** Tap Start: begins a game, or joins the partner's lobby. */ type: "start_game" }
  | {
      type: "submit_answer";
      /** The chosen option, 0-3. The server checks the range. */
      option: number;
    }
  | {
      /**
       * "Are you still there?" Sent after a quiet spell; the server replies `pong`.
       * Browsers cannot send WebSocket protocol pings, so this is a normal message.
       */
      type: "ping";
    };

/** Why the game refused an action. Most are harmless retries or taps that arrived late. */
export type GameRefusal = "wrong_phase" | "already_answered" | "invalid_option" | "game_over";

/** Lifecycle of a pair, from invite to ending. */
export type PairStatus = "waiting_for_partner" | "paired" | "ended";

/** An invite code to share, and when it stops working (ISO 8601, because JSON has no date type). */
export type PairInvite = { code: string; expiresAt: string };

/**
 * Messages the server sends to the client.
 * These are facts: the server's view of the truth.
 */
export type ServerMessage =
  | { /** The reply to `ping`: the connection is alive. */ type: "pong" }
  | {
      type: "pair_state";
      status: PairStatus;
      partnerOnline: boolean;
      /** The invite to share. Present only while waiting for a partner; null once paired or ended. */
      invite: PairInvite | null;
    }
  | {
      type: "error";
      /**
       * `invalid_message`: not valid JSON, or not a known message.
       * `not_identified`: a message that needs a player arrived before a successful hello.
       * `server_error`: the server could not handle it (e.g. the database was unreachable).
       *   It may not have been applied; the next pushed state shows what is true.
       */
      reason:
        | "invalid_message"
        | "not_identified"
        | "server_error"
        /** A game action from a pair that is not (or no longer) paired. */
        | "not_paired"
        /** An answer or Next with no game being played. */
        | "no_active_game"
        | GameRefusal;
    }
  | {
      /** The pair's current game from this player's side, or null if there is none. */
      type: "game_state";
      game: GameView | null;
    }
  | {
      /** The token is not known: wiped by a restart, or never valid. The client should forget it. */
      type: "unknown_player";
    };

/**
 * Turns raw socket text into a ClientMessage.
 *
 * Never throws: bad input from a client must not crash the server.
 * Builds a fresh object, so any extra fields the client sent are dropped.
 *
 * @param raw - The text received on the socket.
 * @returns The validated message, or `null` if the input is not a valid ClientMessage.
 */
export function parseClientMessage(raw: string): ClientMessage | null {
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return null;
  }

  if (typeof data !== "object" || data === null) return null;
  const message = data as Record<string, unknown>;

  if (message.type === "hello" && typeof message.playerToken === "string") {
    return { type: "hello", playerToken: message.playerToken };
  }

  if (message.type === "leave") return { type: "leave" };
  if (message.type === "start_game") return { type: "start_game" };
  if (message.type === "ping") return { type: "ping" };

  if (message.type === "submit_answer" && typeof message.option === "number") {
    return { type: "submit_answer", option: message.option };
  }

  return null;
}

/** Why a join was refused. Each one maps to its own message on B's screen. */
export type JoinRefusal =
  | "code_not_found"
  | "code_expired"
  | "code_already_used"
  | "invite_ended"
  | "own_invite"
  | "already_paired";

/** Response body of `POST /pairs`. */
export type CreatePairResponse = {
  playerToken: string;
  inviteCode: string;
  /** ISO 8601 time, e.g. "2026-11-27T21:10:00.000Z". Dates travel as text in JSON. */
  inviteCodeExpiresAt: string;
};

/** Request body of `POST /pairs/join`. */
export type JoinPairRequest = {
  code: string;
  existingToken: string | null;
};

/** Response body of `POST /pairs/join`. */
export type JoinPairResponse =
  | { ok: true; playerToken: string }
  | { ok: false; reason: JoinRefusal | "invalid_request" };

/**
 * Checks that an HTTP body is a valid JoinPairRequest. Never throws.
 *
 * @param data - The parsed JSON body, of unknown shape.
 * @returns The validated request, or `null` if the shape is wrong.
 */
export function parseJoinPairRequest(data: unknown): JoinPairRequest | null {
  if (typeof data !== "object" || data === null) return null;
  const body = data as Record<string, unknown>;

  if (typeof body.code !== "string") return null;
  if (body.existingToken !== null && typeof body.existingToken !== "string") return null;

  return { code: body.code, existingToken: body.existingToken };
}

/** A question as players see it: text and the four options, numbered 0-3 by position. */
export type QuestionView = {
  text: string;
  options: string[];
};

/** One round as shown at the end, from the viewer's side. */
export type RoundView = {
  question: QuestionView;
  yourAnswer: number;
  partnerAnswer: number;
};

/**
 * The game as one player may see it. Built per player by the server, in "you" and
 * "partner" terms. Answers are revealed only when `finished`: before that there is
 * deliberately no field for the partner's answer, so it cannot be sent early, even by mistake.
 */
export type GameView =
  | { phase: "lobby"; youStarted: boolean; partnerStarted: boolean }
  | {
      phase: "answering";
      /** Zero-based; show `round + 1` to people. */
      round: number;
      totalRounds: number;
      question: QuestionView;
      /** Your locked-in option, or null if you have not answered yet. */
      yourAnswer: number | null;
      /** Only whether the partner has answered, never what. */
      partnerLockedIn: boolean;
    }
  | { phase: "finished"; rounds: RoundView[]; matches: number }
  | { phase: "cancelled" };

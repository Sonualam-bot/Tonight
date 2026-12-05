import type { ClientMessage, ServerMessage } from "@tonight/shared";
import { gameStateFor } from "./game/game-state.ts";
import type { GameRecord, GameStore } from "./game/game-store.ts";
import {
  cancelActiveGame,
  latestGame,
  playerAction,
  type PlayDeps,
  type PlayerAction,
} from "./game/play.ts";
import type { Pair } from "./pair.ts";
import { pairStateFor } from "./pair-state.ts";
import type { PairStore } from "./pair-store.ts";
import { leavePair } from "./pairing.ts";
import type { Presence } from "./presence.ts";

/**
 * What the connection should do after a message, described as data so this module
 * stays pure and testable. `connection.ts` carries it out.
 * - `reply`: send `messages` to the sender only, in order.
 * - `pair_changed`: the pair changed (it ended); push both partners a fresh `pair_state`,
 *   and the cancelled game if one was being played.
 * - `game_changed`: push both partners their own view of the game.
 */
export type MessageOutcome =
  | { kind: "reply"; messages: ServerMessage[] }
  | { kind: "pair_changed"; pair: Pair; cancelledGame: GameRecord | undefined }
  | { kind: "game_changed"; pair: Pair; record: GameRecord };

/** Who sent the message and what the server knows, passed in so tests can supply their own. */
export type MessageContext = {
  /** The token from this socket's earlier successful hello, or `null` before that. */
  senderToken: string | null;
  store: PairStore;
  gameStore: GameStore;
  presence: Presence<unknown>;
  now: Date;
  /** Makes an id for a new game. */
  newId: () => string;
  /** Picks the questions for a new game. */
  pickQuestionIds: () => string[];
};

/**
 * Decides what happens for a valid client message.
 * Pure logic: no sockets, so it can be tested with plain function calls.
 *
 * @param message - A message that already passed validation.
 * @param context - The sender and the server's state.
 * @returns What the connection should do next.
 */
export function handleMessage(message: ClientMessage, context: MessageContext): MessageOutcome {
  switch (message.type) {
    case "hello":
      return handleHello(message.playerToken, context);
    case "leave":
      return handleLeave(context);
    case "start_game":
      return handlePlay({ type: "start" }, context);
    case "submit_answer":
      return handlePlay({ type: "answer", option: message.option }, context);
    case "next_round":
      return handlePlay({ type: "next" }, context);
  }
}

/** Replies with the pair, and the game while paired, so a reconnecting player resumes. */
function handleHello(token: string, context: MessageContext): MessageOutcome {
  const pair = context.store.findPairByPlayerToken(token);
  if (pair === undefined) return reply({ type: "unknown_player" });

  const game = pair.status === "paired" ? latestGame(context.gameStore, pair.id) : undefined;
  return reply(pairStateFor(pair, token, context.presence), gameStateFor(pair, game, token));
}

/** Ends the sender's pair and cancels any game, so nothing half-answered is ever revealed. */
function handleLeave(context: MessageContext): MessageOutcome {
  // The socket has not said who it is, so there is nobody to remove from a pair.
  if (context.senderToken === null) return reply({ type: "error", reason: "not_identified" });

  const result = leavePair(context.store, context.senderToken, context.now);
  if (!result.ok) return reply({ type: "unknown_player" });

  const cancelledGame = cancelActiveGame(context.gameStore, result.pair.id);
  return { kind: "pair_changed", pair: result.pair, cancelledGame };
}

/** Applies a game action for the sender. */
function handlePlay(action: PlayerAction, context: MessageContext): MessageOutcome {
  if (context.senderToken === null) return reply({ type: "error", reason: "not_identified" });

  const deps: PlayDeps = {
    pairStore: context.store,
    gameStore: context.gameStore,
    now: context.now,
    newId: context.newId,
    pickQuestionIds: context.pickQuestionIds,
  };
  const result = playerAction(deps, context.senderToken, action);

  if (result.ok) return { kind: "game_changed", pair: result.pair, record: result.record };
  if (result.reason === "unknown_player") return reply({ type: "unknown_player" });
  return reply({ type: "error", reason: result.reason });
}

/** Wraps messages as a reply to the sender only. */
function reply(...messages: ServerMessage[]): MessageOutcome {
  return { kind: "reply", messages };
}

import type { GameRefusal } from "@tonight/shared";
import type { Pair } from "../pair.ts";
import type { PairStore } from "../pair-store.ts";
import { applyEvent, newGame, type GameEvent, type Slot } from "./game.ts";
import type { GameRecord, GameStore } from "./game-store.ts";

/** How many rounds a game has. */
export const GAME_ROUNDS = 5;

/** What a player can do in a game. The server works out which slot they are. */
export type PlayerAction =
  | { type: "start" }
  | { type: "answer"; option: number }
  | { type: "next" };

/** Everything a game action needs, passed in so tests can supply their own. */
export type PlayDeps = {
  pairStore: PairStore;
  gameStore: GameStore;
  now: Date;
  /** Makes an id for a new game. */
  newId: () => string;
  /** Picks the questions for a new game. */
  pickQuestionIds: () => string[];
};

/** Why an action was refused: about the player and pair, or by the game itself. */
export type PlayRefusal = "unknown_player" | "not_paired" | "no_active_game" | GameRefusal;

/** The pair and the game after the action, or why it was refused. */
export type PlayResult =
  | { ok: true; pair: Pair; record: GameRecord }
  | { ok: false; reason: PlayRefusal };

/**
 * Applies one player's action to their pair's active game, and saves the result.
 * "start" with no active game creates one. Find-or-create runs in one synchronous step,
 * so two Starts can never create two games: Node finishes one message before the next.
 *
 * @param deps - Stores, clock and factories.
 * @param token - The acting player's token.
 * @param action - What they did.
 * @returns The pair and updated game, or why the action was refused.
 */
export function playerAction(deps: PlayDeps, token: string, action: PlayerAction): PlayResult {
  const pair = deps.pairStore.findPairByPlayerToken(token);
  if (pair === undefined) return { ok: false, reason: "unknown_player" };
  if (pair.status !== "paired") return { ok: false, reason: "not_paired" };

  const record =
    deps.gameStore.findActiveGame(pair.id) ??
    (action.type === "start" ? newGameRecord(deps, pair) : undefined);
  if (record === undefined) return { ok: false, reason: "no_active_game" };

  const result = applyEvent(record.game, toEvent(action, slotOf(pair, token)));
  if (!result.ok) return { ok: false, reason: result.reason };

  const updated: GameRecord = { ...record, game: result.game };
  deps.gameStore.saveGame(updated);
  return { ok: true, pair, record: updated };
}

/**
 * Cancels the pair's active game, if there is one. Used when the pair ends.
 *
 * @param gameStore - Where games are kept.
 * @param pairId - The pair that ended.
 * @returns The cancelled game, or `undefined` if no game was being played.
 */
export function cancelActiveGame(gameStore: GameStore, pairId: string): GameRecord | undefined {
  const active = gameStore.findActiveGame(pairId);
  if (active === undefined) return undefined;

  const result = applyEvent(active.game, { type: "cancel" });
  // Cancel is accepted in every phase, so a refusal here would be a bug in the game.
  if (!result.ok) throw new Error(`cancel was refused: ${result.reason}`);

  const cancelled: GameRecord = { ...active, game: result.game };
  gameStore.saveGame(cancelled);
  return cancelled;
}

/**
 * The pair's most recent game, active or not, so a player who comes back sees where it ended.
 *
 * @param gameStore - Where games are kept.
 * @param pairId - The pair.
 * @returns The newest game, or `undefined` if the pair never played.
 */
export function latestGame(gameStore: GameStore, pairId: string): GameRecord | undefined {
  return gameStore.findGamesByPair(pairId).at(-1);
}

/**
 * Which slot a player has in their pair: A created the invite, B joined it.
 *
 * @param pair - The pair.
 * @param token - A token that belongs to this pair.
 */
export function slotOf(pair: Pair, token: string): Slot {
  return token === pair.playerAToken ? "a" : "b";
}

/** A new game record for the pair, not saved yet. */
function newGameRecord(deps: PlayDeps, pair: Pair): GameRecord {
  return {
    id: deps.newId(),
    pairId: pair.id,
    createdAt: deps.now,
    game: newGame(deps.pickQuestionIds()),
  };
}

/** Turns a player's action into a game event for their slot. */
function toEvent(action: PlayerAction, slot: Slot): GameEvent {
  switch (action.type) {
    case "start":
      return { type: "start", slot };
    case "answer":
      return { type: "answer", slot, option: action.option };
    case "next":
      return { type: "next", slot };
  }
}

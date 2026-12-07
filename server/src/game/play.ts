import type { GameRefusal } from "@tonight/shared";
import type { Pair } from "../pair.ts";
import type { PairStore } from "../pair-store.ts";
import { applyEvent, newGame, type GameEvent, type Slot } from "./game.ts";
import type { GameRecord, GameStore } from "./game-store.ts";

/** How many rounds a game has. */
export const GAME_ROUNDS = 5;

/** What a player can do in a game. The server works out which slot they are. */
export type PlayerAction = { type: "start" } | { type: "answer"; option: number };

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
 * "start" with no active game creates one. This reads, changes and saves, so it must not
 * interleave with another action for the same pair: the caller runs it through the serial
 * queue. If that ever slips, the unique index still refuses a second active game.
 *
 * @param deps - Stores, clock and factories.
 * @param token - The acting player's token.
 * @param action - What they did.
 * @returns The pair and updated game, or why the action was refused.
 */
export async function playerAction(
  deps: PlayDeps,
  token: string,
  action: PlayerAction,
): Promise<PlayResult> {
  const pair = await deps.pairStore.findPairByPlayerToken(token);
  if (pair === undefined) return { ok: false, reason: "unknown_player" };
  if (pair.status !== "paired") return { ok: false, reason: "not_paired" };

  const record =
    (await deps.gameStore.findActiveGame(pair.id)) ??
    (action.type === "start" ? newGameRecord(deps, pair) : undefined);
  if (record === undefined) return { ok: false, reason: "no_active_game" };

  const result = applyEvent(record.game, toEvent(action, slotOf(pair, token)));
  if (!result.ok) return { ok: false, reason: result.reason };

  const updated: GameRecord = { ...record, game: result.game };
  await deps.gameStore.saveGame(updated);
  return { ok: true, pair, record: updated };
}

/**
 * Cancels the pair's active game, if there is one. Used when the pair ends.
 *
 * @param gameStore - Where games are kept.
 * @param pairId - The pair that ended.
 * @returns The cancelled game, or `undefined` if no game was being played.
 */
export async function cancelActiveGame(
  gameStore: GameStore,
  pairId: string,
): Promise<GameRecord | undefined> {
  const active = await gameStore.findActiveGame(pairId);
  if (active === undefined) return undefined;

  const result = applyEvent(active.game, { type: "cancel" });
  // Cancel is accepted in every phase, so a refusal here would be a bug in the game.
  if (!result.ok) throw new Error(`cancel was refused: ${result.reason}`);

  const cancelled: GameRecord = { ...active, game: result.game };
  await gameStore.saveGame(cancelled);
  return cancelled;
}

/**
 * The pair's most recent game, active or not, so a player who comes back sees where it ended.
 *
 * @param gameStore - Where games are kept.
 * @param pairId - The pair.
 * @returns The newest game, or `undefined` if the pair never played.
 */
export async function latestGame(
  gameStore: GameStore,
  pairId: string,
): Promise<GameRecord | undefined> {
  return (await gameStore.findGamesByPair(pairId)).at(-1);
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
  }
}

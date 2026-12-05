import type { ServerMessage } from "@tonight/shared";
import type { Pair } from "../pair.ts";
import type { GameRecord } from "./game-store.ts";
import { gameViewFor } from "./game-view.ts";
import { slotOf } from "./play.ts";

/** The `game_state` message, as one player receives it. */
export type GameStateMessage = Extract<ServerMessage, { type: "game_state" }>;

/**
 * Builds the `game_state` for one player.
 *
 * @param pair - The player's pair.
 * @param record - The game to show, or `undefined` if there is none.
 * @param token - The player this message is for.
 * @returns The message, built through `gameViewFor`, so it never holds an unrevealed answer.
 */
export function gameStateFor(
  pair: Pair,
  record: GameRecord | undefined,
  token: string,
): GameStateMessage {
  return {
    type: "game_state",
    game: record === undefined ? null : gameViewFor(record.game, slotOf(pair, token)),
  };
}

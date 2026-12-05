import { gameStateFor } from "./game/game-state.ts";
import type { GameRecord } from "./game/game-store.ts";
import type { Pair } from "./pair.ts";
import { pairStateFor, partnerTokenOf } from "./pair-state.ts";
import type { Presence } from "./presence.ts";
import { sendMessage, type MessageSink } from "./send.ts";

/**
 * Pushes the current `pair_state` to every open socket of one player.
 * Does nothing if that player is offline.
 *
 * @param pair - The pair, as stored now.
 * @param token - The player to push to.
 * @param presence - Who is online right now.
 */
export function pushPairStateTo(
  pair: Pair,
  token: string,
  presence: Presence<MessageSink>,
): void {
  const message = pairStateFor(pair, token, presence);
  for (const socket of presence.socketsOf(token)) sendMessage(socket, message);
}

/**
 * Pushes the current `pair_state` to the partner of `token`, if there is one.
 * Used when this player comes online or goes offline: only the partner's view changes.
 *
 * @param pair - The pair, as stored now.
 * @param token - The player whose presence changed.
 * @param presence - Who is online right now.
 */
export function pushPairStateToPartner(
  pair: Pair,
  token: string,
  presence: Presence<MessageSink>,
): void {
  const partnerToken = partnerTokenOf(pair, token);
  if (partnerToken !== null) pushPairStateTo(pair, partnerToken, presence);
}

/**
 * Pushes the current `pair_state` to both players, each with their own view.
 * Used when the pair itself changed, e.g. B joined.
 *
 * @param pair - The pair, as stored now.
 * @param presence - Who is online right now.
 */
export function pushPairStateToBoth(pair: Pair, presence: Presence<MessageSink>): void {
  pushPairStateTo(pair, pair.playerAToken, presence);
  if (pair.playerBToken !== null) pushPairStateTo(pair, pair.playerBToken, presence);
}

/**
 * Pushes the game to both players, each with their own view (never the partner's
 * unrevealed answer).
 *
 * @param pair - The pair playing the game.
 * @param record - The game, as stored now.
 * @param presence - Who is online right now.
 */
export function pushGameStateToBoth(
  pair: Pair,
  record: GameRecord,
  presence: Presence<MessageSink>,
): void {
  for (const token of [pair.playerAToken, pair.playerBToken]) {
    if (token === null) continue;
    const message = gameStateFor(pair, record, token);
    for (const socket of presence.socketsOf(token)) sendMessage(socket, message);
  }
}

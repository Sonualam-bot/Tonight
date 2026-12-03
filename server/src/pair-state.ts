import type { ServerMessage } from "@tonight/shared";
import type { Pair } from "./pair.ts";
import type { Presence } from "./presence.ts";

/** The `pair_state` message, as one player receives it. */
export type PairStateMessage = Extract<ServerMessage, { type: "pair_state" }>;

/**
 * Builds the `pair_state` for one side of a pair.
 * Each partner gets their own: `partnerOnline` is about the *other* player.
 *
 * @param pair - The pair, as stored.
 * @param token - The token of the player this message is for.
 * @param presence - Who is online right now.
 * @returns The message for that player. Never contains any token.
 */
export function pairStateFor(
  pair: Pair,
  token: string,
  presence: Presence<unknown>,
): PairStateMessage {
  const partnerToken = partnerTokenOf(pair, token);

  return {
    type: "pair_state",
    status: pair.status,
    // No partner yet means not online, without asking presence.
    partnerOnline: partnerToken !== null && presence.isOnline(partnerToken),
    invite:
      pair.status === "waiting_for_partner"
        ? { code: pair.inviteCode, expiresAt: pair.inviteCodeExpiresAt.toISOString() }
        : null,
  };
}

/**
 * The other player's token in the pair.
 *
 * @param pair - The pair.
 * @param token - One player's token; must belong to this pair.
 * @returns The partner's token, or `null` while nobody has joined.
 */
export function partnerTokenOf(pair: Pair, token: string): string | null {
  return token === pair.playerAToken ? pair.playerBToken : pair.playerAToken;
}

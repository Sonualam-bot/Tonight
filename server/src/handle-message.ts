import type { ClientMessage, ServerMessage } from "@tonight/shared";
import { pairStateFor } from "./pair-state.ts";
import type { PairStore } from "./pair-store.ts";
import type { Presence } from "./presence.ts";

/**
 * Decides the server's reply to a valid client message.
 * Pure logic: no sockets, so it can be tested with plain function calls.
 *
 * @param message - A message that already passed validation.
 * @param store - Where pairs are kept.
 * @param presence - Who is online right now.
 * @returns The fact to send back to the client.
 */
export function handleMessage(
  message: ClientMessage,
  store: PairStore,
  presence: Presence<unknown>,
): ServerMessage {
  switch (message.type) {
    case "hello": {
      const pair = store.findPairByPlayerToken(message.playerToken);
      if (pair === undefined) return { type: "unknown_player" };

      return pairStateFor(pair, message.playerToken, presence);
    }
  }
}

import type { ClientMessage, ServerMessage } from "@tonight/shared";
import type { PairStore } from "./pair-store.ts";

/**
 * Decides the server's reply to a valid client message.
 * Pure logic: no sockets, so it can be tested with plain function calls.
 *
 * @param message - A message that already passed validation.
 * @param store - Where pairs are kept.
 * @returns The fact to send back to the client.
 */
export function handleMessage(
  message: ClientMessage,
  store: PairStore,
): ServerMessage {
  switch (message.type) {
    case "hello": {
      const pair = store.findPairByPlayerToken(message.playerToken);
      if (pair === undefined) return { type: "unknown_player" };

      return {
        type: "pair_state",
        status: pair.status,
        // Placeholder until presence is tracked (roadmap step 5). Not shown in the UI yet.
        partnerOnline: false,
        invite:
          pair.status === "waiting_for_partner"
            ? {
                code: pair.inviteCode,
                expiresAt: pair.inviteCodeExpiresAt.toISOString(),
              }
            : null,
      };
    }
  }
}

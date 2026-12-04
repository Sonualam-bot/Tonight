import type { ClientMessage, ServerMessage } from "@tonight/shared";
import type { Pair } from "./pair.ts";
import { pairStateFor } from "./pair-state.ts";
import type { PairStore } from "./pair-store.ts";
import { leavePair } from "./pairing.ts";
import type { Presence } from "./presence.ts";

/**
 * What the connection should do after a message, described as data so this module
 * stays pure and testable. `connection.ts` carries it out.
 * - `reply`: send `message` to the sender only.
 * - `pair_changed`: the pair changed for both partners; push each of them a fresh `pair_state`.
 */
export type MessageOutcome =
  | { kind: "reply"; message: ServerMessage }
  | { kind: "pair_changed"; pair: Pair };

/** Who sent the message and what the server knows, passed in so tests can supply their own. */
export type MessageContext = {
  /** The token from this socket's earlier successful hello, or `null` before that. */
  senderToken: string | null;
  store: PairStore;
  presence: Presence<unknown>;
  now: Date;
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
  const { senderToken, store, presence, now } = context;

  switch (message.type) {
    case "hello": {
      const pair = store.findPairByPlayerToken(message.playerToken);
      if (pair === undefined) return reply({ type: "unknown_player" });

      return reply(pairStateFor(pair, message.playerToken, presence));
    }

    case "leave": {
      // The socket has not said who it is, so there is nobody to remove from a pair.
      if (senderToken === null) return reply({ type: "error", reason: "not_identified" });

      const result = leavePair(store, senderToken, now);
      if (!result.ok) return reply({ type: "unknown_player" });

      return { kind: "pair_changed", pair: result.pair };
    }
  }
}

/** Wraps a message as a reply to the sender only. */
function reply(message: ServerMessage): MessageOutcome {
  return { kind: "reply", message };
}

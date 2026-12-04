import type { WebSocket } from "ws";
import { parseClientMessage } from "@tonight/shared";
import { handleMessage } from "./handle-message.ts";
import { pushPairStateToBoth, pushPairStateToPartner } from "./notify-pair.ts";
import type { PairStore } from "./pair-store.ts";
import type { Presence } from "./presence.ts";
import { sendMessage } from "./send.ts";

/**
 * Wires up the events for one client connection.
 *
 * @param socket - The newly connected client.
 * @param store - Where pairs are kept, shared with the HTTP endpoints.
 * @param presence - Which sockets are open for each player, shared by all connections.
 */
export function handleConnection(
  socket: WebSocket,
  store: PairStore,
  presence: Presence<WebSocket>,
): void {
  console.log("client connected");

  // The token this socket said hello with; null until then. One per connection (a closure).
  let playerToken: string | null = null;

  socket.on("message", (raw) => {
    const message = parseClientMessage(raw.toString());

    if (message === null) {
      sendMessage(socket, { type: "error", reason: "invalid_message" });
      return;
    }

    const outcome = handleMessage(message, {
      senderToken: playerToken,
      store,
      presence,
      now: new Date(),
    });

    switch (outcome.kind) {
      case "reply": {
        sendMessage(socket, outcome.message);

        // Only a known player is registered: an unknown token has no partner to tell.
        if (message.type === "hello" && outcome.message.type === "pair_state") {
          identifyAs(message.playerToken);
          tellPartner(message.playerToken);
        }
        return;
      }

      case "pair_changed":
        // Both partners see the change, the sender included, on every open socket.
        pushPairStateToBoth(outcome.pair, presence);
        return;
    }
  });

  socket.on("error", (error) => {
    // One client's error must never crash the server for everyone.
    console.warn(`client error: ${error.message}`);
  });

  socket.on("close", () => {
    if (playerToken !== null) {
      presence.remove(playerToken, socket);
      tellPartner(playerToken);
    }
    console.log("client disconnected");
  });

  /**
   * Records that this socket belongs to `token`, replacing any earlier hello on it,
   * so one socket never counts as two players.
   */
  function identifyAs(token: string): void {
    if (playerToken !== null) presence.remove(playerToken, socket);
    playerToken = token;
    presence.add(token, socket);
  }

  /** Pushes the partner a fresh `pair_state`, because this player's presence just changed. */
  function tellPartner(token: string): void {
    const pair = store.findPairByPlayerToken(token);
    if (pair !== undefined) pushPairStateToPartner(pair, token, presence);
  }
}

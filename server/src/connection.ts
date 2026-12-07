import { randomUUID } from "node:crypto";
import type { WebSocket } from "ws";
import { parseClientMessage } from "@tonight/shared";
import type { GameStore } from "./game/game-store.ts";
import { GAME_ROUNDS } from "./game/play.ts";
import { pickQuestionIds } from "./game/questions.ts";
import { handleMessage } from "./handle-message.ts";
import {
  pushGameStateToBoth,
  pushPairStateToBoth,
  pushPairStateToPartner,
} from "./notify-pair.ts";
import type { PairStore } from "./pair-store.ts";
import type { Presence } from "./presence.ts";
import { sendMessage } from "./send.ts";
import type { SerialQueue } from "./serial-queue.ts";

/** The server state every connection shares, created once in `index.ts`. */
export type ConnectionDeps = {
  /** Where pairs are kept, shared with the HTTP endpoints. */
  store: PairStore;
  /** Where games are kept. */
  gameStore: GameStore;
  /** Which sockets are open for each player. */
  presence: Presence<WebSocket>;
  /** The server's one queue: every message that touches the stores waits its turn here. */
  queue: SerialQueue;
};

/**
 * Wires up the events for one client connection.
 *
 * @param socket - The newly connected client.
 * @param deps - The shared server state.
 */
export function handleConnection(socket: WebSocket, deps: ConnectionDeps): void {
  const { store, gameStore, presence, queue } = deps;
  console.log("client connected");

  // The token this socket said hello with; null until then. One per connection (a closure).
  let playerToken: string | null = null;

  socket.on("message", (raw) => {
    // Queued, so messages run one at a time and in the order they arrived: a hello is
    // finished before the leave sent right after it.
    queue.run(() => respondTo(raw.toString())).catch((error: unknown) => {
      // The database was unreachable, or a bug: tell this client, and keep the server up.
      console.error("message failed:", error);
      sendMessage(socket, { type: "error", reason: "server_error" });
    });
  });

  socket.on("error", (error) => {
    // One client's error must never crash the server for everyone.
    console.warn(`client error: ${error.message}`);
  });

  socket.on("close", () => {
    if (playerToken !== null) {
      const token = playerToken;
      presence.remove(token, socket);
      queue.run(() => tellPartner(token)).catch((error: unknown) => {
        console.error("could not tell the partner about a disconnect:", error);
      });
    }
    console.log("client disconnected");
  });

  /** Handles one raw message from this socket and carries out what should happen. */
  async function respondTo(raw: string): Promise<void> {
    const message = parseClientMessage(raw);

    if (message === null) {
      sendMessage(socket, { type: "error", reason: "invalid_message" });
      return;
    }

    const outcome = await handleMessage(message, {
      senderToken: playerToken,
      store,
      gameStore,
      presence,
      now: new Date(),
      newId: randomUUID,
      pickQuestionIds: () => pickQuestionIds(GAME_ROUNDS),
    });

    switch (outcome.kind) {
      case "reply": {
        for (const reply of outcome.messages) sendMessage(socket, reply);

        // Only a known player is registered: an unknown token has no partner to tell.
        if (message.type === "hello" && outcome.messages[0]?.type === "pair_state") {
          identifyAs(message.playerToken);
          await tellPartner(message.playerToken);
        }
        return;
      }

      case "pair_changed":
        // Both partners see the change, the sender included, on every open socket.
        pushPairStateToBoth(outcome.pair, presence);
        if (outcome.cancelledGame !== undefined) {
          pushGameStateToBoth(outcome.pair, outcome.cancelledGame, presence);
        }
        return;

      case "game_changed":
        pushGameStateToBoth(outcome.pair, outcome.record, presence);
        return;
    }
  }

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
  async function tellPartner(token: string): Promise<void> {
    const pair = await store.findPairByPlayerToken(token);
    if (pair !== undefined) pushPairStateToPartner(pair, token, presence);
  }
}

import type { IncomingMessage, ServerResponse } from "node:http";
import type { PairStore } from "../pair-store.ts";
import { handleCreatePair, handleJoinPair } from "./pair-routes.ts";
import { readJsonBody } from "./read-json-body.ts";
import { sendJson } from "./send-json.ts";

/**
 * Creates the function that answers every HTTP request.
 *
 * @param store - Where pairs are kept, shared with the rest of the server.
 * @param onPlayerJoined - Called with B's new token after a successful join, so the
 *   pair can be told. The HTTP layer does not know about sockets; whoever creates it does.
 * @returns A request listener for `http.createServer`.
 */
export function createRequestHandler(
  store: PairStore,
  onPlayerJoined: (playerToken: string) => void,
) {
  return async (request: IncomingMessage, response: ServerResponse): Promise<void> => {
    try {
      if (request.method === "POST" && request.url === "/pairs") {
        const reply = handleCreatePair(store, new Date());
        return sendJson(response, reply.status, reply.body);
      }

      if (request.method === "POST" && request.url === "/pairs/join") {
        const body = await readJsonBody(request);
        const reply = handleJoinPair(store, body, new Date());
        sendJson(response, reply.status, reply.body);
        if (reply.body.ok) onPlayerJoined(reply.body.playerToken);
        return;
      }

      sendJson(response, 404, { error: "not_found" });
    } catch (error) {
      // An unexpected bug in one request must not crash the server for everyone.
      console.error("request failed:", error);
      sendJson(response, 500, { error: "internal_error" });
    }
  };
}

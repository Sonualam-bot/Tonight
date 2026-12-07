import type { IncomingMessage, ServerResponse } from "node:http";
import type { PairStore } from "../pair-store.ts";
import type { SerialQueue } from "../serial-queue.ts";
import { handleCreatePair, handleJoinPair } from "./pair-routes.ts";
import { readJsonBody } from "./read-json-body.ts";
import { sendJson } from "./send-json.ts";

/**
 * Creates the function that answers every HTTP request.
 *
 * @param store - Where pairs are kept, shared with the rest of the server.
 * @param queue - The server's one queue: store work waits its turn behind WebSocket messages,
 *   so two joins with the same code cannot both succeed.
 * @param onPlayerJoined - Called with B's new token after a successful join, so the
 *   pair can be told. The HTTP layer does not know about sockets; whoever creates it does.
 * @returns A request listener for `http.createServer`.
 */
export function createRequestHandler(
  store: PairStore,
  queue: SerialQueue,
  onPlayerJoined: (playerToken: string) => void,
) {
  return async (request: IncomingMessage, response: ServerResponse): Promise<void> => {
    try {
      // Liveness only: "the process is up". No database, no queue, so it answers at once even
      // when the database is slow. Used by the uptime monitor that keeps the host awake, and by
      // the client to start waking the server. HEAD is answered too; Node drops the body for it.
      if ((request.method === "GET" || request.method === "HEAD") && request.url === "/health") {
        return sendJson(response, 200, { ok: true });
      }

      if (request.method === "POST" && request.url === "/pairs") {
        const reply = await queue.run(() => handleCreatePair(store, new Date()));
        return sendJson(response, reply.status, reply.body);
      }

      if (request.method === "POST" && request.url === "/pairs/join") {
        // Read the body first, outside the queue: a slow upload must not hold up everyone else.
        const body = await readJsonBody(request);
        const reply = await queue.run(() => handleJoinPair(store, body, new Date()));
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

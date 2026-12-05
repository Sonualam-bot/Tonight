import { createServer } from "node:http";
import { WebSocketServer, type WebSocket } from "ws";
import { handleConnection } from "./connection.ts";
import { createRequestHandler } from "./http/request-handler.ts";
import { createInMemoryGameStore } from "./game/in-memory-game-store.ts";
import { createHeartbeat, HEARTBEAT_INTERVAL_MS } from "./heartbeat.ts";
import { createInMemoryPairStore } from "./in-memory-pair-store.ts";
import { pushPairStateToBoth } from "./notify-pair.ts";
import { createPresence } from "./presence.ts";

/** Port to listen on. Hosting platforms set `PORT`; defaults to 3000 locally. */
const PORT = Number(process.env.PORT ?? 3000);

/**
 * Largest WebSocket message a client may send, in bytes.
 * Bigger messages close that client's connection with code 1009.
 */
const MAX_MESSAGE_BYTES = 4096;

const store = createInMemoryPairStore();
const gameStore = createInMemoryGameStore();
const presence = createPresence<WebSocket>();
const heartbeat = createHeartbeat<WebSocket>();

/**
 * After B joins over HTTP, pushes the new pair state to both partners,
 * so A's waiting screen turns into "paired" without a reload.
 *
 * @param playerToken - B's new token.
 */
function tellPairAboutJoin(playerToken: string): void {
  const pair = store.findPairByPlayerToken(playerToken);
  if (pair !== undefined) pushPairStateToBoth(pair, presence);
}

const httpServer = createServer(createRequestHandler(store, tellPairAboutJoin));
const socketServer = new WebSocketServer({
  server: httpServer,
  maxPayload: MAX_MESSAGE_BYTES,
});

// Same store as the HTTP endpoints: a token issued over HTTP is known to the WebSocket.
// One presence for all connections, so each one can see who else is online.
socketServer.on("connection", (socket) => {
  heartbeat.track(socket);
  socket.on("pong", () => heartbeat.heard(socket));
  socket.on("close", () => heartbeat.forget(socket));
  handleConnection(socket, { store, gameStore, presence });
});

// Finds sockets that went quiet without closing (a phone that lost signal) and drops them.
const heartbeatTimer = setInterval(() => heartbeat.sweep(), HEARTBEAT_INTERVAL_MS);
socketServer.on("close", () => clearInterval(heartbeatTimer));

httpServer.on("listening", () => {
  console.log(`Server listening on http://localhost:${PORT}`);
});

httpServer.on("error", (error) => {
  console.error(`Server failed to start: ${error.message}`);
  process.exit(1);
});

httpServer.listen(PORT);

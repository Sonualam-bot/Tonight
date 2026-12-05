import { mkdirSync } from "node:fs";
import { createServer } from "node:http";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { WebSocketServer, type WebSocket } from "ws";
import { handleConnection } from "./connection.ts";
import { createRequestHandler } from "./http/request-handler.ts";
import { openDatabase } from "./database.ts";
import { createSqliteGameStore } from "./game/sqlite-game-store.ts";
import { createHeartbeat, HEARTBEAT_INTERVAL_MS } from "./heartbeat.ts";
import { pushPairStateToBoth } from "./notify-pair.ts";
import { createPresence } from "./presence.ts";
import { createSqlitePairStore } from "./sqlite-pair-store.ts";

/** Port to listen on. Hosting platforms set `PORT`; defaults to 3000 locally. */
const PORT = Number(process.env.PORT ?? 3000);

/**
 * Largest WebSocket message a client may send, in bytes.
 * Bigger messages close that client's connection with code 1009.
 */
const MAX_MESSAGE_BYTES = 4096;

/**
 * Where the database file lives. Hosting platforms set `DATABASE_PATH` (on a persistent disk);
 * locally it is `server/data/tonight.db`, found from this file so the folder you start in does
 * not matter. Never commit it: it holds every player's secret token.
 */
const DATABASE_PATH =
  process.env.DATABASE_PATH ?? fileURLToPath(new URL("../data/tonight.db", import.meta.url));

mkdirSync(dirname(DATABASE_PATH), { recursive: true });
const database = openDatabase(DATABASE_PATH);

// The only lines that know which storage is used: everything else sees PairStore and GameStore.
const store = createSqlitePairStore(database);
const gameStore = createSqliteGameStore(database);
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

/** Closes the database cleanly when the host stops the server (Ctrl+C locally, SIGTERM on deploy). */
function shutDown(): void {
  database.close();
  process.exit(0);
}
process.on("SIGINT", shutDown);
process.on("SIGTERM", shutDown);

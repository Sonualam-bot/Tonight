import { createServer } from "node:http";
import { WebSocketServer } from "ws";
import { handleConnection } from "./connection.ts";
import { createRequestHandler } from "./http/request-handler.ts";
import { createInMemoryPairStore } from "./in-memory-pair-store.ts";

/** Port to listen on. Hosting platforms set `PORT`; defaults to 3000 locally. */
const PORT = Number(process.env.PORT ?? 3000);

/**
 * Largest WebSocket message a client may send, in bytes.
 * Bigger messages close that client's connection with code 1009.
 */
const MAX_MESSAGE_BYTES = 4096;

const store = createInMemoryPairStore();
const httpServer = createServer(createRequestHandler(store));
const socketServer = new WebSocketServer({
  server: httpServer,
  maxPayload: MAX_MESSAGE_BYTES,
});

// Same store as the HTTP endpoints: a token issued over HTTP is known to the WebSocket.
socketServer.on("connection", (socket) => handleConnection(socket, store));

httpServer.on("listening", () => {
  console.log(`Server listening on http://localhost:${PORT}`);
});

httpServer.on("error", (error) => {
  console.error(`Server failed to start: ${error.message}`);
  process.exit(1);
});

httpServer.listen(PORT);

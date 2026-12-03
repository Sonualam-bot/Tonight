import type { ServerMessage } from "@tonight/shared";

/**
 * Anything that can send text to one client. A real `ws` WebSocket fits this,
 * and so does a plain object in tests.
 */
export type MessageSink = { send(data: string): void };

/**
 * Sends a message to one client.
 * The only place that turns a ServerMessage into text, so every message
 * leaving the server is type-checked against the shared contract.
 *
 * @param socket - The client's connection.
 * @param message - The fact to send.
 */
export function sendMessage(socket: MessageSink, message: ServerMessage): void {
  socket.send(JSON.stringify(message));
}

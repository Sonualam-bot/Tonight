import type { ClientMessage, ServerMessage } from "@tonight/shared";
import { startHeartbeat, type Heartbeat } from "./heartbeat.ts";

/** Callbacks the connection uses to report what happens. */
export type ConnectionHandlers = {
  onOpen(): void;
  onMessage(message: ServerMessage): void;
  onClose(): void;
};

/** An open link to the server. */
export type Connection = {
  /** Sends a message if the socket is open. Returns whether it was sent. */
  send(message: ClientMessage): boolean;
  close(): void;
};

/**
 * Opens a WebSocket to the server and reports events through `handlers`.
 * A heartbeat watches the open socket: if the server goes silent, the socket is closed and
 * reported exactly like a dropped connection, so callers handle both the same way.
 *
 * @param url - The server's WebSocket address.
 * @param handlers - Called on open, on each message, and on close.
 * @returns A connection to send messages on and close when done.
 */
export function connectToServer(
  url: string,
  handlers: ConnectionHandlers,
): Connection {
  const socket = new WebSocket(url);
  let closedOnPurpose = false;
  let dropReported = false;
  let heartbeat: Heartbeat | null = null;

  /** Tells the caller the connection is gone, once, unless we closed it ourselves. */
  function reportDrop(): void {
    heartbeat?.stop();
    if (closedOnPurpose || dropReported) return;
    dropReported = true;
    handlers.onClose();
  }

  /** Sends a message if the socket is open. Returns whether it was sent. */
  function send(message: ClientMessage): boolean {
    // The browser throws if a socket is still connecting, and drops data once closed.
    if (socket.readyState !== WebSocket.OPEN) return false;
    socket.send(JSON.stringify(message));
    return true;
  }

  socket.addEventListener("open", () => {
    heartbeat = startHeartbeat({
      sendPing: () => send({ type: "ping" }),
      onDead: () => {
        // Report first: closing a dead socket can take a long time to fire "close".
        reportDrop();
        socket.close();
      },
    });
    handlers.onOpen();
  });
  socket.addEventListener("close", reportDrop);
  socket.addEventListener("message", (event) => {
    heartbeat?.heard();
    // The server is ours and only sends ServerMessage, so a cast is acceptable here.
    const message = JSON.parse(event.data) as ServerMessage;
    // A pong only proves the connection is alive; the app has nothing to do with it.
    if (message.type !== "pong") handlers.onMessage(message);
  });

  return {
    send,
    close: () => {
      closedOnPurpose = true;
      heartbeat?.stop();
      socket.close();
    },
  };
}

import type { ServerResponse } from "node:http";

/**
 * Sends `body` as JSON with the given HTTP status.
 *
 * @param response - The response to write to.
 * @param status - The HTTP status code, e.g. 200 or 404.
 * @param body - Any value that can be turned into JSON.
 */
export function sendJson(response: ServerResponse, status: number, body: unknown): void {
  response.writeHead(status, { "Content-Type": "application/json" });
  response.end(JSON.stringify(body));
}

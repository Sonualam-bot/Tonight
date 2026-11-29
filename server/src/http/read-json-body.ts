import type { IncomingMessage } from "node:http";

/** Largest request body accepted, in bytes. */
const MAX_BODY_BYTES = 4096;

/**
 * Reads a request body and parses it as JSON. Never throws.
 *
 * @param request - The incoming HTTP request.
 * @returns The parsed value, or `undefined` if the body is too big or not JSON.
 */
export async function readJsonBody(request: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  let totalBytes = 0;

  for await (const chunk of request) {
    totalBytes += chunk.length;
    // Keep reading so the connection stays usable, but stop storing.
    if (totalBytes <= MAX_BODY_BYTES) chunks.push(chunk);
  }

  if (totalBytes > MAX_BODY_BYTES) return undefined;

  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    return undefined;
  }
}

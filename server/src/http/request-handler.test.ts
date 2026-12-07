import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, describe, expect, it } from "vitest";
import { createInMemoryPairStore } from "../in-memory-pair-store.ts";
import { createSerialQueue } from "../serial-queue.ts";
import { createRequestHandler } from "./request-handler.ts";

/** The server started by the current test, closed after it. */
let server: Server | undefined;

/**
 * Starts the real request handler on a free port.
 *
 * @returns The base URL to send requests to, and the queue the handler uses.
 */
async function startServer(): Promise<{ baseUrl: string; queue: ReturnType<typeof createSerialQueue> }> {
  const queue = createSerialQueue();
  server = createServer(createRequestHandler(createInMemoryPairStore(), queue, () => {}));
  // Port 0: the operating system picks any free port, so tests never clash.
  await new Promise<void>((resolve) => server!.listen(0, resolve));
  const { port } = server.address() as AddressInfo;
  return { baseUrl: `http://localhost:${port}`, queue };
}

afterEach(async () => {
  await new Promise((resolve) => server?.close(resolve));
  server = undefined;
});

describe("GET /health", () => {
  it("answers 200 with ok: true", async () => {
    const { baseUrl } = await startServer();

    const response = await fetch(`${baseUrl}/health`);

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true });
  });

  it("answers HEAD too, which some uptime monitors send", async () => {
    const { baseUrl } = await startServer();

    const response = await fetch(`${baseUrl}/health`, { method: "HEAD" });

    expect(response.status).toBe(200);
  });

  it("answers at once, even while the queue is stuck behind a slow database call", async () => {
    const { baseUrl, queue } = await startServer();
    let finishSlowTask = () => {};
    const slowTask = queue.run(() => new Promise<void>((resolve) => (finishSlowTask = resolve)));

    const response = await fetch(`${baseUrl}/health`);

    expect(response.status).toBe(200);
    finishSlowTask();
    await slowTask;
  });
});

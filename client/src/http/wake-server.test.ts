import { describe, expect, it } from "vitest";
import { wakeServer } from "./wake-server.ts";

describe("wakeServer", () => {
  it("calls /health once", () => {
    const calls: string[] = [];

    wakeServer(async (url) => {
      calls.push(String(url));
      return new Response("{}");
    });

    expect(calls).toEqual(["/health"]);
  });

  it("returns at once, without waiting for the server to answer", () => {
    // A fetch that never settles, like a server that is still asleep.
    const result = wakeServer(() => new Promise<Response>(() => {}));

    expect(result).toBeUndefined();
  });

  it("swallows a failed request: it is only a nudge, nothing depends on it", async () => {
    // Vitest fails the run on any unhandled rejection, so this test needs no assertion of its
    // own: if wakeServer did not catch, the rejected fetch would surface after this tick.
    wakeServer(async () => {
      throw new TypeError("Failed to fetch");
    });

    await new Promise((resolve) => setTimeout(resolve, 0));
  });
});

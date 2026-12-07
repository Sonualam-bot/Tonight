import { describe, expect, it } from "vitest";
import { createSerialQueue } from "./serial-queue.ts";

/** A promise that resolves after `ms` milliseconds, to stand in for a slow database call. */
function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

describe("createSerialQueue", () => {
  it("runs a task and gives back its result", async () => {
    const queue = createSerialQueue();

    await expect(queue.run(async () => 42)).resolves.toBe(42);
  });

  it("finishes one task before starting the next, even when the first is slower", async () => {
    const queue = createSerialQueue();
    const steps: string[] = [];

    await Promise.all([
      queue.run(async () => {
        steps.push("first starts");
        await wait(20);
        steps.push("first ends");
      }),
      queue.run(async () => {
        steps.push("second starts");
        steps.push("second ends");
      }),
    ]);

    expect(steps).toEqual(["first starts", "first ends", "second starts", "second ends"]);
  });

  it("stops two read-then-write tasks from losing an update", async () => {
    const queue = createSerialQueue();
    let stored = 0;

    // Each task reads, waits (like a database round trip), then writes what it read plus one.
    const addOne = () =>
      queue.run(async () => {
        const read = stored;
        await wait(5);
        stored = read + 1;
      });
    await Promise.all([addOne(), addOne()]);

    expect(stored).toBe(2);
  });

  it("keeps going after a task fails, and the failure reaches only its own caller", async () => {
    const queue = createSerialQueue();

    const failed = queue.run(async () => {
      throw new Error("boom");
    });
    const next = queue.run(async () => "still running");

    await expect(failed).rejects.toThrow("boom");
    await expect(next).resolves.toBe("still running");
  });
});

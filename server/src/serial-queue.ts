/** Runs async tasks one at a time, in the order they were handed in. */
export type SerialQueue = {
  /**
   * Runs `task` once every task handed in before it has finished.
   *
   * @param task - The work to do; it may await the database.
   * @returns What the task returns, or its error. A failed task never blocks the ones after it.
   */
  run<T>(task: () => Promise<T>): Promise<T>;
};

/**
 * Creates a queue that runs one task at a time.
 *
 * Why it exists: with a database on another server, every store call is an `await`, and Node
 * runs other messages while one waits. Two "read, change, save" steps for the same game could
 * then interleave, and the second save would overwrite the first (a lost update). Running every
 * message that touches the stores through one queue brings back the rule the code was built on:
 * one message is finished before the next one starts.
 *
 * It works because this server is a single process. With two servers, each would have its own
 * queue, and we would need the database to refuse conflicting saves instead.
 *
 * @returns An empty queue.
 */
export function createSerialQueue(): SerialQueue {
  // The end of the line: every new task waits for this, then becomes the new end.
  let last: Promise<unknown> = Promise.resolve();

  return {
    run(task) {
      const result = last.then(() => task());
      // The next task waits for this one to settle, whether it worked or failed.
      last = result.catch(() => undefined);
      return result;
    },
  };
}

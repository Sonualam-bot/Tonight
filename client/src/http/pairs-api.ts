import type { CreatePairResponse } from "@tonight/shared";

/**
 * Asks the server to start a new pair with this player as A.
 * Never throws: every failure returns `null`, because the screen reacts the same way to all of them.
 *
 * @returns A's token and the invite code, or `null` if the server could not be reached or refused.
 */
export async function createPair(): Promise<CreatePairResponse | null> {
  try {
    const response = await fetch("/pairs", { method: "POST" });

    // fetch only throws when no response arrives, so a 4xx or 5xx must be checked here.
    if (response.status !== 201) {
      console.warn(`Creating a pair failed with status ${response.status}.`);
      return null;
    }

    // Our own server, so trusting the body's shape is acceptable here.
    return (await response.json()) as CreatePairResponse;
  } catch {
    // No response at all: server down, network lost, or the body was not JSON.
    console.warn("Could not reach the server to create a pair.");
    return null;
  }
}

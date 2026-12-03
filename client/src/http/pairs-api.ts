import type {
  CreatePairResponse,
  JoinPairRequest,
  JoinPairResponse,
} from "@tonight/shared";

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

/**
 * Asks the server to join the pair behind an invite code, as player B.
 * Never throws. A refusal (wrong code, expired, ...) is a normal answer, not a failure.
 *
 * @param code - The code as the player typed it; the server trims it and ignores case.
 * @param existingToken - This player's current token, or `null` if they have none.
 * @returns B's token, a refusal with its reason, or `null` if the server could not be reached or broke.
 */
export async function joinPair(
  code: string,
  existingToken: string | null,
): Promise<JoinPairResponse | null> {
  const body: JoinPairRequest = { code, existingToken };

  try {
    const response = await fetch("/pairs/join", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });

    // 200 and 4xx carry a JoinPairResponse body; 5xx means the server broke.
    if (response.status >= 500) {
      console.warn(`Joining a pair failed with status ${response.status}.`);
      return null;
    }

    // Our own server, so trusting the body's shape is acceptable here.
    return (await response.json()) as JoinPairResponse;
  } catch {
    // No response at all: server down, network lost, or the body was not JSON.
    console.warn("Could not reach the server to join a pair.");
    return null;
  }
}

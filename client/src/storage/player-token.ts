/** localStorage key for the player's token. One constant, so every function uses the same key. */
const PLAYER_TOKEN_KEY = "tonight.playerToken";

/**
 * Reads the player's saved token.
 * If storage is unavailable (private mode, blocked storage), behaves as if nothing is saved.
 *
 * @returns The saved token, or `null` if there is none or storage cannot be read.
 */
export function loadPlayerToken(): string | null {
  try {
    return localStorage.getItem(PLAYER_TOKEN_KEY);
  } catch {
    console.warn("Could not read the player token from storage.");
    return null;
  }
}

/**
 * Saves the player's token so they stay paired across visits.
 * If storage is unavailable, the app still works for this visit; the player would
 * just need to pair again next time.
 *
 * @param token - The token from `POST /pairs` or a successful `POST /pairs/join`.
 */
export function savePlayerToken(token: string): void {
  try {
    localStorage.setItem(PLAYER_TOKEN_KEY, token);
  } catch {
    console.warn("Could not save the player token; pairing will not survive a reload.");
  }
}

/**
 * Deletes the saved token, e.g. after the server replies `unknown_player`.
 * If storage is unavailable, there is nothing saved to delete, so this does nothing.
 */
export function forgetPlayerToken(): void {
  try {
    localStorage.removeItem(PLAYER_TOKEN_KEY);
  } catch {
    console.warn("Could not delete the player token from storage.");
  }
}

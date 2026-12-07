/**
 * Nudges the server awake as soon as the page opens.
 *
 * The free host puts the server to sleep after 15 quiet minutes, and waking takes about a
 * minute. A paired player wakes it anyway by opening the WebSocket, but a new player has no
 * token, so their first request is "Create invite", and they would wait a minute after the tap.
 * Calling `/health` on load starts the wake-up while they are still reading the screen.
 *
 * Fire and forget: nothing waits for the answer, and a failure is ignored.
 *
 * @param fetchJson - The fetch to use; tests pass a fake.
 */
export function wakeServer(fetchJson: typeof fetch = fetch): void {
  fetchJson("/health").catch(() => {
    // Ignored on purpose: if the server is unreachable, the real requests will say so.
  });
}

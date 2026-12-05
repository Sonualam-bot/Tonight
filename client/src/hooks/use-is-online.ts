import { createContext, useContext } from "react";

/**
 * Whether the connection to the server is up right now. Provided once in `App`, read by any
 * component at any depth, so screens that never send anything do not pass it along as a prop.
 * Defaults to `true` so a component rendered outside the provider (e.g. in a test) still works.
 */
export const OnlineContext = createContext(true);

/**
 * Reads the connection status.
 *
 * @returns `false` while the client is reconnecting.
 */
export function useIsOnline(): boolean {
  return useContext(OnlineContext);
}

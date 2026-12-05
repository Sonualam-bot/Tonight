import { useState } from "react";
import type { GameView } from "@tonight/shared";

/** A finished game, as the server sends it. */
export type FinishedGame = Extract<GameView, { phase: "finished" }>;

/**
 * This phone's hold on the results.
 * - `none`: no finished game to show.
 * - `holding`: showing the reveal; kept even if the server has moved on to a new game.
 * - `released`: this player tapped Play again; waiting for the server to leave `finished`.
 */
type Hold =
  | { kind: "none" }
  | { kind: "holding"; game: FinishedGame }
  | { kind: "released" };

/** What the hook gives back. */
export type HeldResults = {
  /** The results to keep showing, or `null` once this player is done with them. */
  results: FinishedGame | null;
  /** Lets go of the results, e.g. after tapping Play again. */
  release: () => void;
};

/**
 * Keeps the last finished game on screen until this player lets go of it, so a partner who
 * taps Play again cannot pull them out of the reveal. Local only: what one phone is still
 * looking at is nobody else's business, so the server never needs to know.
 *
 * @param game - The game as the server last sent it.
 * @returns The results to show, if any, and a way to release them.
 */
export function useHeldResults(game: GameView | null): HeldResults {
  const [hold, setHold] = useState<Hold>({ kind: "none" });
  const finished = game?.phase === "finished" ? game : null;

  // Adjusting state while rendering, React's pattern for state that follows a prop.
  // An effect would work too, but would first paint one frame of the wrong screen.
  if (finished !== null && hold.kind === "none") {
    setHold({ kind: "holding", game: finished });
  }
  if (finished === null && hold.kind === "released") {
    setHold({ kind: "none" });
  }

  return {
    results: hold.kind === "holding" ? hold.game : null,
    release: () => setHold({ kind: "released" }),
  };
}

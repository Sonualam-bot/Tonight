/**
 * The "Guess my answer" game as a state machine: pure functions, no sockets, no clock.
 * Every change goes through `applyEvent`, so there is exactly one place that decides
 * "that's both answers, reveal now".
 */

/** Which player: A created the invite, B joined it. Never a token, so tokens cannot leak into games. */
export type Slot = "a" | "b";

/** Every question has this many options, numbered from 0. */
export const OPTION_COUNT = 4;

/** One revealed round: the question and both players' answers (option numbers). */
export type RoundResult = {
  questionId: string;
  answers: Record<Slot, number>;
};

/** What every phase carries: the questions for this game and the rounds revealed so far. */
type GameBase = {
  questionIds: string[];
  results: RoundResult[];
};

/**
 * The game, in exactly one phase at a time.
 * - `lobby`: waiting until both have tapped Start.
 * - `answering`: the round is open; `answers` holds whoever has locked in.
 * - `revealed`: both answered; the round is in `results`. Waiting until both tap Next.
 * - `finished`: every round was played.
 * - `cancelled`: someone left before the end. A half-answered round is never revealed.
 */
export type Game = GameBase &
  (
    | { phase: "lobby"; startedBy: Slot[] }
    | { phase: "answering"; round: number; answers: Partial<Record<Slot, number>> }
    | { phase: "revealed"; round: number; readyForNext: Slot[] }
    | { phase: "finished" }
    | { phase: "cancelled" }
  );

/** Something a player did (or, for `cancel`, the pair ending). */
export type GameEvent =
  | { type: "start"; slot: Slot }
  | { type: "answer"; slot: Slot; option: number }
  | { type: "next"; slot: Slot }
  | { type: "cancel" };

/** Why an event was refused. */
export type GameRefusal = "wrong_phase" | "already_answered" | "invalid_option" | "game_over";

/** The new game, or why the event was refused. The game passed in is never changed. */
export type GameResult = { ok: true; game: Game } | { ok: false; reason: GameRefusal };

/**
 * Creates a game in the lobby.
 *
 * @param questionIds - The questions for this game, in order; one round each.
 * @returns A game nobody has started yet.
 */
export function newGame(questionIds: string[]): Game {
  return { phase: "lobby", startedBy: [], questionIds, results: [] };
}

/**
 * Applies one event and returns the next game, or refuses it.
 * Retries are harmless: repeating a Start, an identical answer, or a Next changes nothing.
 *
 * @param game - The current game. Never changed.
 * @param event - What happened.
 * @returns The new game, or the reason the event is not allowed now.
 */
export function applyEvent(game: Game, event: GameEvent): GameResult {
  if (event.type === "cancel") return accept(cancel(game));
  if (game.phase === "finished" || game.phase === "cancelled") return refuse("game_over");

  switch (event.type) {
    case "start":
      return start(game, event.slot);
    case "answer":
      return answer(game, event.slot, event.option);
    case "next":
      return next(game, event.slot);
  }
}

/**
 * Whether the game is still being played (lobby, answering or revealed), as opposed to over.
 *
 * @param game - Any game.
 * @returns `true` until the game is finished or cancelled.
 */
export function isGameActive(game: Game): boolean {
  return game.phase !== "finished" && game.phase !== "cancelled";
}

/**
 * Counts the rounds where both players picked the same option.
 *
 * @param results - The revealed rounds.
 * @returns How many matched.
 */
export function matchCount(results: RoundResult[]): number {
  return results.filter((result) => result.answers.a === result.answers.b).length;
}

/** Records a Start; opens round 1 once both are in. */
function start(game: Game, slot: Slot): GameResult {
  if (game.phase !== "lobby") return refuse("wrong_phase");
  if (game.startedBy.includes(slot)) return accept(game); // retry

  const startedBy = [...game.startedBy, slot];
  if (!bothIn(startedBy)) return accept({ ...baseOf(game), phase: "lobby", startedBy });

  return accept({ ...baseOf(game), phase: "answering", round: 0, answers: {} });
}

/** Locks in one answer; reveals the round the moment the second one arrives. */
function answer(game: Game, slot: Slot, option: number): GameResult {
  if (game.phase !== "answering") return refuse("wrong_phase");
  if (!isValidOption(option)) return refuse("invalid_option");

  const lockedIn = game.answers[slot];
  if (lockedIn !== undefined) {
    // The same answer again is a retry after a dropped connection; a different one is a change of mind.
    return lockedIn === option ? accept(game) : refuse("already_answered");
  }

  const answers = { ...game.answers, [slot]: option };
  if (answers.a === undefined || answers.b === undefined) {
    return accept({ ...baseOf(game), phase: "answering", round: game.round, answers });
  }

  // Both are in: this is the only place a round is ever revealed.
  const revealedRound: RoundResult = {
    questionId: game.questionIds[game.round],
    answers: { a: answers.a, b: answers.b },
  };
  return accept({
    questionIds: game.questionIds,
    results: [...game.results, revealedRound],
    phase: "revealed",
    round: game.round,
    readyForNext: [],
  });
}

/** Records a Next; opens the next round, or finishes, once both are ready. */
function next(game: Game, slot: Slot): GameResult {
  if (game.phase !== "revealed") return refuse("wrong_phase");
  if (game.readyForNext.includes(slot)) return accept(game); // retry

  const readyForNext = [...game.readyForNext, slot];
  if (!bothIn(readyForNext)) {
    return accept({ ...baseOf(game), phase: "revealed", round: game.round, readyForNext });
  }

  const nextRound = game.round + 1;
  if (nextRound >= game.questionIds.length) return accept({ ...baseOf(game), phase: "finished" });

  return accept({ ...baseOf(game), phase: "answering", round: nextRound, answers: {} });
}

/** Ends the game early. A finished game stays finished; only revealed rounds are kept. */
function cancel(game: Game): Game {
  if (game.phase === "finished" || game.phase === "cancelled") return game;
  return { ...baseOf(game), phase: "cancelled" };
}

/**
 * The fields every phase shares. New phases are built from this, never by spreading the
 * whole old game, so fields of the old phase (like `answers`) cannot leak into the new one.
 */
function baseOf(game: Game): GameBase {
  return { questionIds: game.questionIds, results: game.results };
}

/** Whether both players are in the list. */
function bothIn(slots: Slot[]): boolean {
  return slots.includes("a") && slots.includes("b");
}

/** Whether `option` is a whole number from 0 to OPTION_COUNT - 1. */
function isValidOption(option: number): boolean {
  return Number.isInteger(option) && option >= 0 && option < OPTION_COUNT;
}

/** Wraps a game as an accepted event. */
function accept(game: Game): GameResult {
  return { ok: true, game };
}

/** Wraps a reason as a refused event. */
function refuse(reason: GameRefusal): GameResult {
  return { ok: false, reason };
}

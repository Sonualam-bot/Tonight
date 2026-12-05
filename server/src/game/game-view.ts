import type { GameView, QuestionView, RoundView } from "@tonight/shared";
import { matchCount, type Game, type RoundResult, type Slot } from "./game.ts";
import { findQuestion } from "./questions.ts";

/**
 * Builds the game as one player may see it. This is the only place a `Game` is turned
 * into something that leaves the server, so it is where "no early reveal" is enforced.
 *
 * @param game - The full game, including any answer the viewer must not see yet.
 * @param viewer - Which player the view is for.
 * @returns The view for that player, in "you" and "partner" terms.
 */
export function gameViewFor(game: Game, viewer: Slot): GameView {
  const partner = partnerOf(viewer);

  switch (game.phase) {
    case "lobby":
      return {
        phase: "lobby",
        youStarted: game.startedBy.includes(viewer),
        partnerStarted: game.startedBy.includes(partner),
      };

    case "answering":
      return {
        phase: "answering",
        round: game.round,
        totalRounds: game.questionIds.length,
        question: questionViewOf(game.questionIds[game.round]),
        yourAnswer: game.answers[viewer] ?? null,
        // Whether the partner answered, never what: the option itself stays on the server.
        partnerLockedIn: game.answers[partner] !== undefined,
      };

    case "revealed": {
      // Both answered, so both answers may now be sent.
      const result = game.results[game.round];
      return {
        phase: "revealed",
        round: game.round,
        totalRounds: game.questionIds.length,
        question: questionViewOf(result.questionId),
        yourAnswer: result.answers[viewer],
        partnerAnswer: result.answers[partner],
        youReady: game.readyForNext.includes(viewer),
        partnerReady: game.readyForNext.includes(partner),
      };
    }

    case "finished":
      return {
        phase: "finished",
        rounds: game.results.map((result) => roundViewOf(result, viewer)),
        matches: matchCount(game.results),
      };

    case "cancelled":
      return { phase: "cancelled" };
  }
}

/** The other player. */
function partnerOf(slot: Slot): Slot {
  return slot === "a" ? "b" : "a";
}

/** One revealed round from the viewer's side. */
function roundViewOf(result: RoundResult, viewer: Slot): RoundView {
  return {
    question: questionViewOf(result.questionId),
    yourAnswer: result.answers[viewer],
    partnerAnswer: result.answers[partnerOf(viewer)],
  };
}

/** The text and options of a question, for sending to players. */
function questionViewOf(questionId: string): QuestionView {
  const question = findQuestion(questionId);
  // Games only ever hold ids from the bank, so a missing one is a bug, not a player action.
  if (question === undefined) throw new Error(`unknown question id: ${questionId}`);
  return { text: question.text, options: [...question.options] };
}

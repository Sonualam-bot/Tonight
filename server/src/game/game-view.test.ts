import { describe, expect, it } from "vitest";
import { applyEvent, newGame, type Game, type GameEvent } from "./game.ts";
import { gameViewFor } from "./game-view.ts";
import { QUESTIONS } from "./questions.ts";

/** The first two questions of the bank, so views can show real text. */
const [FIRST, SECOND] = QUESTIONS;
const QUESTION_IDS = [FIRST.id, SECOND.id];

/** The first question as players see it. */
const FIRST_VIEW = { text: FIRST.text, options: [...FIRST.options] };

/** Applies events that must all succeed. */
function play(game: Game, ...events: GameEvent[]): Game {
  for (const event of events) {
    const result = applyEvent(game, event);
    if (!result.ok) throw new Error(`expected ${event.type} to succeed, got ${result.reason}`);
    game = result.game;
  }
  return game;
}

/** A game where both tapped Start: round 1 is open. */
function startedGame(): Game {
  return play(newGame(QUESTION_IDS), { type: "start", slot: "a" }, { type: "start", slot: "b" });
}

describe("gameViewFor: lobby", () => {
  it("tells each player who has tapped Start, from their own side", () => {
    const game = play(newGame(QUESTION_IDS), { type: "start", slot: "a" });

    expect(gameViewFor(game, "a")).toEqual({ phase: "lobby", youStarted: true, partnerStarted: false });
    expect(gameViewFor(game, "b")).toEqual({ phase: "lobby", youStarted: false, partnerStarted: true });
  });
});

describe("gameViewFor: answering", () => {
  it("shows the question text and options", () => {
    expect(gameViewFor(startedGame(), "a")).toMatchObject({
      phase: "answering",
      round: 0,
      totalRounds: 2,
      question: FIRST_VIEW,
    });
  });

  it("shows A their own locked-in answer", () => {
    const game = play(startedGame(), { type: "answer", slot: "a", option: 2 });

    expect(gameViewFor(game, "a")).toMatchObject({ yourAnswer: 2, partnerLockedIn: false });
  });

  it("tells B only that A locked in, never which option", () => {
    const game = play(startedGame(), { type: "answer", slot: "a", option: 2 });

    // toEqual on the whole view: any extra field, like A's answer, would fail this test.
    expect(gameViewFor(game, "b")).toEqual({
      phase: "answering",
      round: 0,
      totalRounds: 2,
      question: FIRST_VIEW,
      yourAnswer: null,
      partnerLockedIn: true,
    });
  });
});

describe("gameViewFor: answering a later round", () => {
  it("never shows an earlier round's answers before the game is finished", () => {
    const game = play(
      startedGame(),
      { type: "answer", slot: "a", option: 1 },
      { type: "answer", slot: "b", option: 3 },
    );

    // toEqual on the whole view: round 1's answers are stored, but must not appear here.
    expect(gameViewFor(game, "a")).toEqual({
      phase: "answering",
      round: 1,
      totalRounds: 2,
      question: { text: SECOND.text, options: [...SECOND.options] },
      yourAnswer: null,
      partnerLockedIn: false,
    });
  });
});

describe("gameViewFor: finished", () => {
  it("lists every round from the viewer's side, with the match count", () => {
    const game = play(
      startedGame(),
      { type: "answer", slot: "a", option: 1 },
      { type: "answer", slot: "b", option: 1 },
      { type: "answer", slot: "a", option: 0 },
      { type: "answer", slot: "b", option: 2 },
    );

    const view = gameViewFor(game, "b");

    expect(view).toMatchObject({ phase: "finished", matches: 1 });
    if (view.phase !== "finished") throw new Error("expected a finished view");
    expect(view.rounds.map((round) => [round.yourAnswer, round.partnerAnswer])).toEqual([
      [1, 1],
      [2, 0],
    ]);
  });
});

describe("gameViewFor: cancelled", () => {
  it("reveals nothing, even an answer that was already locked in", () => {
    const game = play(startedGame(), { type: "answer", slot: "a", option: 2 }, { type: "cancel" });

    expect(gameViewFor(game, "b")).toEqual({ phase: "cancelled" });
  });
});

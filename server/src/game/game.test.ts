import { describe, expect, it } from "vitest";
import { applyEvent, matchCount, newGame, type Game, type GameEvent } from "./game.ts";

/** Three questions keep the tests short; the real game uses five. */
const QUESTIONS = ["q1", "q2", "q3"];

/** Applies an event that must succeed, failing the test with the reason if it is refused. */
function apply(game: Game, event: GameEvent): Game {
  const result = applyEvent(game, event);
  if (!result.ok) throw new Error(`expected ${event.type} to succeed, got ${result.reason}`);
  return result.game;
}

/** A game where both players have tapped Start: round 1 is open. */
function startedGame(): Game {
  const game = apply(newGame(QUESTIONS), { type: "start", slot: "a" });
  return apply(game, { type: "start", slot: "b" });
}

/** Both players answer the current round. */
function answerBoth(game: Game, optionA: number, optionB: number): Game {
  const afterA = apply(game, { type: "answer", slot: "a", option: optionA });
  return apply(afterA, { type: "answer", slot: "b", option: optionB });
}

describe("newGame", () => {
  it("starts in the lobby with nobody in and nothing answered", () => {
    expect(newGame(QUESTIONS)).toEqual({
      phase: "lobby",
      startedBy: [],
      questionIds: QUESTIONS,
      results: [],
    });
  });
});

describe("start", () => {
  it("waits in the lobby until the partner taps Start too", () => {
    const game = apply(newGame(QUESTIONS), { type: "start", slot: "a" });

    expect(game).toMatchObject({ phase: "lobby", startedBy: ["a"] });
  });

  it("treats a repeated Start from the same player as a harmless retry", () => {
    const once = apply(newGame(QUESTIONS), { type: "start", slot: "a" });

    const twice = apply(once, { type: "start", slot: "a" });

    expect(twice).toEqual(once);
  });

  it("opens round 1 once both have tapped Start", () => {
    expect(startedGame()).toMatchObject({ phase: "answering", round: 0, answers: {} });
  });

  it("is refused once the game is under way", () => {
    const result = applyEvent(startedGame(), { type: "start", slot: "a" });

    expect(result).toEqual({ ok: false, reason: "wrong_phase" });
  });
});

describe("answer", () => {
  it("is refused in the lobby", () => {
    const result = applyEvent(newGame(QUESTIONS), { type: "answer", slot: "a", option: 0 });

    expect(result).toEqual({ ok: false, reason: "wrong_phase" });
  });

  it("locks in one player's answer and keeps waiting for the other", () => {
    const game = apply(startedGame(), { type: "answer", slot: "a", option: 2 });

    expect(game).toMatchObject({ phase: "answering", round: 0, answers: { a: 2 } });
  });

  it("treats the same answer sent twice as a harmless retry", () => {
    const once = apply(startedGame(), { type: "answer", slot: "a", option: 2 });

    const twice = apply(once, { type: "answer", slot: "a", option: 2 });

    expect(twice).toEqual(once);
  });

  it("refuses to change an answer once it is locked in", () => {
    const locked = apply(startedGame(), { type: "answer", slot: "a", option: 2 });

    const result = applyEvent(locked, { type: "answer", slot: "a", option: 3 });

    expect(result).toEqual({ ok: false, reason: "already_answered" });
  });

  it.each([-1, 4, 1.5, Number.NaN])("refuses option %s, which is not one of the four", (option) => {
    const result = applyEvent(startedGame(), { type: "answer", slot: "a", option });

    expect(result).toEqual({ ok: false, reason: "invalid_option" });
  });

  it("saves the round and opens the next one the moment the second answer arrives", () => {
    const game = answerBoth(startedGame(), 1, 3);

    expect(game).toMatchObject({ phase: "answering", round: 1, answers: {} });
    expect(game.results).toEqual([{ questionId: "q1", answers: { a: 1, b: 3 } }]);
  });

  it("saves the round the same way whoever answers first", () => {
    const afterB = apply(startedGame(), { type: "answer", slot: "b", option: 3 });
    const game = apply(afterB, { type: "answer", slot: "a", option: 1 });

    expect(game.results).toEqual([{ questionId: "q1", answers: { a: 1, b: 3 } }]);
  });

  it("does not carry one round's answers into the next", () => {
    const game = answerBoth(startedGame(), 1, 3);

    const result = applyEvent(game, { type: "answer", slot: "a", option: 2 });

    expect(result).toMatchObject({ ok: true, game: { answers: { a: 2 } } });
  });

  it("finishes after the last round, keeping every result in order", () => {
    let game = startedGame();
    for (let round = 0; round < QUESTIONS.length; round++) {
      game = answerBoth(game, round, round);
    }

    expect(game.phase).toBe("finished");
    expect(game.results.map((result) => result.questionId)).toEqual(QUESTIONS);
  });
});

describe("cancel", () => {
  it("ends a round in progress without revealing the answer already locked in", () => {
    const halfAnswered = apply(startedGame(), { type: "answer", slot: "a", option: 2 });

    const game = apply(halfAnswered, { type: "cancel" });

    expect(game.phase).toBe("cancelled");
    expect(game.results).toEqual([]);
  });

  it("ends a game still in the lobby", () => {
    const game = apply(newGame(QUESTIONS), { type: "cancel" });

    expect(game.phase).toBe("cancelled");
  });

  it("leaves a finished game finished", () => {
    let game = startedGame();
    for (let round = 0; round < QUESTIONS.length; round++) {
      game = answerBoth(game, 0, 0);
    }

    expect(apply(game, { type: "cancel" }).phase).toBe("finished");
  });

  it("refuses every other event once the game is over", () => {
    const cancelled = apply(startedGame(), { type: "cancel" });

    expect(applyEvent(cancelled, { type: "answer", slot: "a", option: 0 })).toEqual({
      ok: false,
      reason: "game_over",
    });
    expect(applyEvent(cancelled, { type: "start", slot: "a" })).toEqual({
      ok: false,
      reason: "game_over",
    });
  });
});

describe("applyEvent is pure", () => {
  it("never changes the game it was given", () => {
    const before = apply(startedGame(), { type: "answer", slot: "a", option: 2 });
    const snapshot = structuredClone(before);

    applyEvent(before, { type: "answer", slot: "b", option: 1 });

    expect(before).toEqual(snapshot);
  });
});

describe("matchCount", () => {
  it("counts the rounds where both picked the same option", () => {
    let game = startedGame();
    game = answerBoth(game, 1, 1); // match
    game = answerBoth(game, 0, 2); // no match
    game = answerBoth(game, 3, 3); // match

    expect(matchCount(game.results)).toBe(2);
  });
});

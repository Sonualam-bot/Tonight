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

/** Both players tap Next. */
function nextBoth(game: Game): Game {
  return apply(apply(game, { type: "next", slot: "a" }), { type: "next", slot: "b" });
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

  it("reveals the round the moment the second answer arrives", () => {
    const game = answerBoth(startedGame(), 1, 3);

    expect(game).toMatchObject({ phase: "revealed", round: 0, readyForNext: [] });
    expect(game.results).toEqual([{ questionId: "q1", answers: { a: 1, b: 3 } }]);
  });

  it("reveals the same way whoever answers first", () => {
    const afterB = apply(startedGame(), { type: "answer", slot: "b", option: 3 });
    const game = apply(afterB, { type: "answer", slot: "a", option: 1 });

    expect(game.results).toEqual([{ questionId: "q1", answers: { a: 1, b: 3 } }]);
  });
});

describe("next", () => {
  it("is refused while the round is still being answered", () => {
    const result = applyEvent(startedGame(), { type: "next", slot: "a" });

    expect(result).toEqual({ ok: false, reason: "wrong_phase" });
  });

  it("waits for the slower reader before moving on", () => {
    const revealed = answerBoth(startedGame(), 0, 0);

    const game = apply(revealed, { type: "next", slot: "a" });

    expect(game).toMatchObject({ phase: "revealed", round: 0, readyForNext: ["a"] });
  });

  it("treats a repeated Next from the same player as a harmless retry", () => {
    const once = apply(answerBoth(startedGame(), 0, 0), { type: "next", slot: "a" });

    const twice = apply(once, { type: "next", slot: "a" });

    expect(twice).toEqual(once);
  });

  it("opens the next round, with no answers, once both tap Next", () => {
    const game = nextBoth(answerBoth(startedGame(), 0, 0));

    expect(game).toMatchObject({ phase: "answering", round: 1, answers: {} });
  });

  it("finishes after the last round, keeping every result", () => {
    let game = startedGame();
    for (let round = 0; round < QUESTIONS.length; round++) {
      game = nextBoth(answerBoth(game, round, round));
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
      game = nextBoth(answerBoth(game, 0, 0));
    }

    expect(apply(game, { type: "cancel" }).phase).toBe("finished");
  });

  it("refuses every other event once the game is over", () => {
    const cancelled = apply(startedGame(), { type: "cancel" });

    expect(applyEvent(cancelled, { type: "answer", slot: "a", option: 0 })).toEqual({
      ok: false,
      reason: "game_over",
    });
    expect(applyEvent(cancelled, { type: "next", slot: "a" })).toEqual({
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
    game = nextBoth(answerBoth(game, 1, 1)); // match
    game = nextBoth(answerBoth(game, 0, 2)); // no match
    game = nextBoth(answerBoth(game, 3, 3)); // match

    expect(matchCount(game.results)).toBe(2);
  });
});

import { describe, expect, it } from "vitest";
import { OPTION_COUNT } from "./game.ts";
import { findQuestion, pickQuestionIds, QUESTIONS } from "./questions.ts";

describe("the question bank", () => {
  it("has a unique id for every question", () => {
    const ids = QUESTIONS.map((question) => question.id);

    expect(new Set(ids).size).toBe(ids.length);
  });

  it("gives every question four different options", () => {
    for (const question of QUESTIONS) {
      expect(new Set(question.options).size, question.id).toBe(OPTION_COUNT);
    }
  });
});

describe("pickQuestionIds", () => {
  it("picks the requested number of different questions", () => {
    const ids = pickQuestionIds(5);

    expect(ids).toHaveLength(5);
    expect(new Set(ids).size).toBe(5);
    for (const id of ids) expect(findQuestion(id)).toBeDefined();
  });

  it("is repeatable when given the same random numbers", () => {
    const alwaysZero = () => 0;

    expect(pickQuestionIds(5, alwaysZero)).toEqual(pickQuestionIds(5, alwaysZero));
  });

  it("refuses to pick more questions than the bank holds", () => {
    expect(() => pickQuestionIds(QUESTIONS.length + 1)).toThrow();
  });
});

describe("findQuestion", () => {
  it("returns undefined for an unknown id", () => {
    expect(findQuestion("no-such-question")).toBeUndefined();
  });
});

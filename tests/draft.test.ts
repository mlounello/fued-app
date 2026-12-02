import { describe, expect, it } from "vitest";

import { hasProblems, move, toSaveInput, validateDraft, type Draft } from "@/components/editor/draft";

const base = (): Draft => ({
  settings: { title: "T", team1Name: "A", team2Name: "B", showTeamNames: true, showScores: true,
    primary: "#112233", secondary: "#445566", accent: "#ffffff", background: "#000000" },
  boards: [{ key: "b1", id: "x", question: "Q?", answers: [{ key: "a1", id: "y", text: "Yes", points: "10" }] }],
});

describe("editor draft", () => {
  it("accepts a valid draft and keeps ids for the API", () => {
    const d = base();
    expect(hasProblems(validateDraft(d))).toBe(false);
    const out = toSaveInput(d);
    expect(out.boards[0].id).toBe("x");
    expect(out.boards[0].answers[0]).toEqual({ id: "y", answer_text: "Yes", point_value: 10 });
  });
  it("flags blanks, bad points, and bad colors", () => {
    const d = base();
    d.settings.primary = "red";
    d.boards[0].question = " ";
    d.boards[0].answers[0].points = "-3";
    const p = validateDraft(d);
    expect(p.settings.join()).toMatch(/Main color/);
    expect(p.boards.b1.join()).toMatch(/Question can’t be blank/);
    expect(p.boards.b1.join()).toMatch(/points from 0 to 1000/);
  });
  it("requires at least one answer", () => {
    const d = base();
    d.boards[0].answers = [];
    expect(validateDraft(d).boards.b1.join()).toMatch(/at least one answer/);
  });
  it("moves items without mutating or going out of range", () => {
    expect(move([1, 2, 3], 0, 1)).toEqual([2, 1, 3]);
    const src = [1, 2];
    expect(move(src, 0, -1)).toBe(src);
  });
});

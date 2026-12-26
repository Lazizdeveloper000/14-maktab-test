import { describe, expect, it } from "vitest";
import {
  buildQaydnomaReport,
  codeMatches,
  fromTashkentInput,
  parseQuestionsText,
  scoreAnswers,
  testStatus,
} from "@/lib/exam-logic";

describe("test opening window", () => {
  const t = { alwaysOpen: false, opensAt: "2026-12-20T04:00:00.000Z", closesAt: "2026-12-20T05:00:00.000Z" };
  it("is closed before the start time", () => {
    expect(testStatus(t, new Date("2026-12-20T03:59:00Z"))).toBe("upcoming");
  });
  it("is open between start and end", () => {
    expect(testStatus(t, new Date("2026-12-20T04:30:00Z"))).toBe("open");
  });
  it("is closed after the end time", () => {
    expect(testStatus(t, new Date("2026-12-20T05:00:00Z"))).toBe("closed");
  });
  it("stays closed while no time is set", () => {
    expect(testStatus({ alwaysOpen: false, opensAt: null, closesAt: null }, new Date())).toBe("unscheduled");
  });
  it("teacher enters time in Uzbekistan time (UTC+5)", () => {
    expect(fromTashkentInput("2026-12-20T09:00")).toBe("2026-12-20T04:00:00.000Z");
  });
});

describe("access code", () => {
  it("must match when set", () => {
    expect(codeMatches("INF9", "inf9 ")).toBe(true);
    expect(codeMatches("INF9", "1234")).toBe(false);
  });
  it("is not asked when empty", () => {
    expect(codeMatches(null, "")).toBe(true);
  });
});

describe("scoring", () => {
  it("gives 2 / 2.4 / 5 points per level and 40 in total", () => {
    const qs = [
      ...Array.from({ length: 3 }, (_, i) => ({ id: `b${i}`, points: 2, correct: "A" })),
      ...Array.from({ length: 10 }, (_, i) => ({ id: `q${i}`, points: 2.4, correct: "B" })),
      ...Array.from({ length: 2 }, (_, i) => ({ id: `m${i}`, points: 5, correct: "C" })),
    ];
    const all: Record<string, string> = {};
    for (const q of qs) all[q.id] = q.correct;
    expect(scoreAnswers(qs, all)).toMatchObject({ score: 40, max: 40, correctCount: 15, wrongCount: 0 });
    expect(scoreAnswers(qs, { b0: "A", q0: "B", m0: "C", m1: "D" })).toMatchObject({
      score: 9.4,
      correctCount: 3,
      wrongCount: 12,
    });
    expect(scoreAnswers(qs, all, 50)).toMatchObject({ score: 50, max: 50, correctCount: 15, wrongCount: 0 });
    expect(scoreAnswers(qs, { b0: "A", q0: "B", m0: "C", m1: "D" }, 50)).toMatchObject({
      score: 11.8,
      max: 50,
      correctCount: 3,
      wrongCount: 12,
    });
  });
});

describe("pasted questions", () => {
  it("reads question, level, options and the starred answer", () => {
    const r = parseQuestionsText("1. (B) Poytaxt qaysi?\nA) Buxoro B) Xiva\n*C) Toshkent D) Qarshi\n2. Ikki karra ikki?\nA) 3\nB) 4\nC) 5\nD) 6\nJavob: B");
    expect(r).toHaveLength(2);
    expect(r[0]).toMatchObject({ number: 1, level: "B", text: "Poytaxt qaysi?", correct: "C" });
    expect(r[0]?.options.map((o) => o.text)).toEqual(["Buxoro", "Xiva", "Toshkent", "Qarshi"]);
    expect(r[1]).toMatchObject({ number: 2, level: "Q", correct: "B" });
  });
});

describe("qaydnoma report", () => {
  it("computes per-question scores and B/Q/M level totals", () => {
    const qs = [
      { id: "q1", number: 1, level: "B", points: 2, correct: "A" },
      { id: "q2", number: 2, level: "Q", points: 2.4, correct: "B" },
      { id: "q3", number: 3, level: "M", points: 5, correct: "C" },
    ];
    const report = buildQaydnomaReport(qs, [
      {
        id: "a1",
        firstName: "Naima",
        lastName: "Nabiyeva",
        className: "11-B",
        answers: { q1: "A", q2: "D", q3: "C" },
      },
    ]);
    expect(report.maxScore).toBe(9.4);
    expect(report.levelMax).toEqual({ B: 2, Q: 2.4, M: 5 });
    expect(report.rows[0]).toMatchObject({
      index: 1,
      fullName: "Nabiyeva Naima",
      questionScores: [2, 0, 5],
      levelScores: { B: 2, Q: 0, M: 5 },
      totalScore: 7,
    });
  });
});

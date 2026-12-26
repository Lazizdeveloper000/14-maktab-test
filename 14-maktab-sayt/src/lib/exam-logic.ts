// Pure exam rules shared by server and browser. No I/O here so it stays testable.

export type Level = "B" | "Q" | "M";
export type OptionKey = "A" | "B" | "C" | "D";
export type QuestionOption = { key: string; text: string };
export type TestStatus = "open" | "upcoming" | "closed" | "unscheduled";

export const LEVEL_POINTS: Record<Level, number> = { B: 2, Q: 2.4, M: 5 };
export const LEVEL_NAMES: Record<Level, string> = { B: "Bilish", Q: "Qo‘llash", M: "Mulohaza" };
export const OPTION_KEYS: OptionKey[] = ["A", "B", "C", "D"];
export const GRADES = [5, 6, 7, 8, 9, 10, 11];

/** A test is open when it is always open, or now is inside [opensAt, closesAt). */
export function testStatus(
  t: { alwaysOpen: boolean; opensAt: string | null; closesAt: string | null },
  now: Date,
): TestStatus {
  if (t.alwaysOpen) return "open";
  if (!t.opensAt) return "unscheduled";
  if (now.getTime() < new Date(t.opensAt).getTime()) return "upcoming";
  if (t.closesAt && now.getTime() >= new Date(t.closesAt).getTime()) return "closed";
  return "open";
}

/** No code set means anyone may enter; otherwise it must match ignoring case and spaces. */
export function codeMatches(expected: string | null, given: string): boolean {
  const e = (expected ?? "").trim().toLowerCase();
  if (!e) return true;
  return e === given.trim().toLowerCase();
}

export function scoreAnswers(
  questions: { id: string; points: number; correct: string | null }[],
  answers: Record<string, string>,
  targetMax?: number | null,
) {
  let rawScore = 0;
  let rawMax = 0;
  let correctCount = 0;
  const marks: boolean[] = [];
  for (const q of questions) {
    rawMax += Number(q.points);
    const ok = !!q.correct && answers[q.id] === q.correct;
    if (ok) {
      rawScore += Number(q.points);
      correctCount += 1;
    }
    marks.push(ok);
  }
  const round = (n: number) => Math.round(n * 10) / 10;
  const useTarget = typeof targetMax === "number" && Number.isFinite(targetMax) && targetMax > 0 && rawMax > 0;
  const max = useTarget ? round(targetMax) : round(rawMax);
  const score = useTarget ? round((rawScore / rawMax) * targetMax) : round(rawScore);
  return {
    score,
    max,
    correctCount,
    wrongCount: questions.length - correctCount,
    total: questions.length,
    marks,
  };
}

export function percent(score: number, max: number): number {
  return max > 0 ? Math.round((score / max) * 100) : 0;
}

export type ParsedQuestion = {
  number: number;
  level: Level;
  text: string;
  options: QuestionOption[];
  correct: OptionKey | null;
};

/**
 * Parses pasted text such as:
 *   1. (B) Savol matni?
 *   A) bir  B) ikki  *C) uch  D) to‘rt
 * A "*" before a letter, or a "Javob: C" line, marks the right answer.
 */
export function parseQuestionsText(input: string): ParsedQuestion[] {
  const text = input.replace(/\r/g, "");
  const starts = [...text.matchAll(/^[ \t]*(\d{1,3})\s*[.)]\s*(?:\(([BQM])\))?/gm)];
  const out: ParsedQuestion[] = [];
  starts.forEach((m, i) => {
    const from = (m.index ?? 0) + m[0].length;
    const next = starts[i + 1];
    let body = text.slice(from, next ? next.index : text.length);
    let correct: OptionKey | null = null;
    const ans = body.match(/^[ \t]*Javob\s*[:\-]\s*([ABCD])\s*$/im);
    if (ans) {
      correct = (ans[1] ?? "").toUpperCase() as OptionKey;
      body = body.replace(ans[0], "");
    }
    const marks = [...body.matchAll(/(?:^|\s)(\*?)([ABCD])\)\s*/g)];
    const last = new Map<string, RegExpMatchArray>();
    for (const mk of marks) last.set(mk[2] ?? "", mk);
    if (last.size !== 4) return;
    const order = [...last.values()].sort((a, b) => (a.index ?? 0) - (b.index ?? 0));
    const first = order[0];
    if (!first) return;
    const stem = body.slice(0, first.index).trim();
    const options: QuestionOption[] = order.map((mk, j) => {
      const s = (mk.index ?? 0) + mk[0].length;
      const nx = order[j + 1];
      if (mk[1] === "*") correct = mk[2] as OptionKey;
      return {
        key: mk[2] ?? "",
        text: body.slice(s, nx ? nx.index : body.length).replace(/\s+/g, " ").trim(),
      };
    });
    options.sort((a, b) => a.key.localeCompare(b.key));
    out.push({
      number: Number(m[1]),
      level: ((m[2] as Level | undefined) ?? "Q"),
      text: stem.replace(/[ \t]+\n/g, "\n"),
      options,
      correct,
    });
  });
  return out;
}

// The school is in Uzbekistan (UTC+5, no daylight saving), so times are shown and entered in that zone
// regardless of the device, and formatted by hand so server and browser render the same text.
const TZ_MS = 5 * 60 * 60 * 1000;
const p2 = (n: number) => String(n).padStart(2, "0");

export function formatTashkent(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(new Date(iso).getTime() + TZ_MS);
  return `${p2(d.getUTCDate())}.${p2(d.getUTCMonth() + 1)}.${d.getUTCFullYear()} ${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}`;
}

export function toTashkentInput(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(new Date(iso).getTime() + TZ_MS);
  return `${d.getUTCFullYear()}-${p2(d.getUTCMonth() + 1)}-${p2(d.getUTCDate())}T${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}`;
}

export function fromTashkentInput(value: string): string | null {
  if (!value) return null;
  const d = new Date(`${value.length === 16 ? value + ":00" : value}+05:00`);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

export type QaydnomaQuestion = {
  number: number;
  level: string;
  points: number;
};

export type QaydnomaRow = {
  index: number;
  id: string;
  fullName: string;
  className: string;
  questionScores: number[];
  levelScores: { B: number; Q: number; M: number };
  totalScore: number;
};

export type QaydnomaReport = {
  questions: QaydnomaQuestion[];
  totalQuestions: number;
  maxScore: number;
  levelMax: { B: number; Q: number; M: number };
  rows: QaydnomaRow[];
};

const round1 = (n: number) => Math.round(n * 10) / 10;

export function buildQaydnomaReport(
  questions: { id: string; number: number; level: string; points: number; correct: string | null }[],
  attempts: {
    id: string;
    firstName: string;
    lastName: string;
    className: string;
    answers: Record<string, string>;
  }[],
  targetMax?: number | null,
): QaydnomaReport {
  const sortedQs = [...questions].sort((a, b) => a.number - b.number);
  const rawMax = sortedQs.reduce((s, q) => s + Number(q.points), 0);
  const useTarget = typeof targetMax === "number" && Number.isFinite(targetMax) && targetMax > 0 && rawMax > 0;
  const scale = useTarget ? targetMax / rawMax : 1;
  const maxScore = useTarget ? round1(targetMax) : round1(rawMax);

  const scaledQs: QaydnomaQuestion[] = sortedQs.map((q) => ({
    number: q.number,
    level: q.level,
    points: round1(Number(q.points) * scale),
  }));

  let rawB = 0;
  let rawQ = 0;
  let rawM = 0;
  for (const q of sortedQs) {
    const pts = Number(q.points);
    if (q.level === "B") rawB += pts;
    else if (q.level === "Q") rawQ += pts;
    else if (q.level === "M") rawM += pts;
  }

  const levelMax = {
    B: round1(rawB * scale),
    Q: round1(rawQ * scale),
    M: round1(rawM * scale),
  };

  const sortedAttempts = [...attempts].sort((a, b) =>
    `${a.lastName} ${a.firstName}`.localeCompare(`${b.lastName} ${b.firstName}`),
  );

  const rows: QaydnomaRow[] = sortedAttempts.map((a, idx) => {
    let earnedB = 0;
    let earnedQ = 0;
    let earnedM = 0;
    let earnedTotal = 0;

    const questionScores = sortedQs.map((q) => {
      const ok = !!q.correct && a.answers[q.id] === q.correct;
      if (!ok) return 0;
      const pts = Number(q.points);
      earnedTotal += pts;
      if (q.level === "B") earnedB += pts;
      else if (q.level === "Q") earnedQ += pts;
      else if (q.level === "M") earnedM += pts;
      return round1(pts * scale);
    });

    return {
      index: idx + 1,
      id: a.id,
      fullName: `${a.lastName} ${a.firstName}`.trim(),
      className: a.className,
      questionScores,
      levelScores: {
        B: round1(earnedB * scale),
        Q: round1(earnedQ * scale),
        M: round1(earnedM * scale),
      },
      totalScore: round1(earnedTotal * scale),
    };
  });

  return {
    questions: scaledQs,
    totalQuestions: sortedQs.length,
    maxScore,
    levelMax,
    rows,
  };
}

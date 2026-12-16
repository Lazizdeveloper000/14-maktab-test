import { createHash, timingSafeEqual } from "node:crypto";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import type { Database, Json } from "@/integrations/supabase/types";
import {
  codeMatches,
  formatTashkent,
  percent,
  scoreAnswers,
  testStatus,
  type QuestionOption,
} from "./exam-logic";

type TestRow = Database["public"]["Tables"]["tests"]["Row"];
type QuestionRow = Database["public"]["Tables"]["questions"]["Row"];
type AttemptRow = Database["public"]["Tables"]["attempts"]["Row"];

const GRACE_MS = 90 * 1000;
export const IMAGE_BUCKET = "question-images";

export class UserError extends Error {}

function fail(error: { message: string } | null): asserts error is null {
  if (error) {
    console.error("Database error:", error.message);
    throw new Error("Ma’lumotlar bazasida xatolik yuz berdi");
  }
}

/** The panel has no accounts: every panel call carries the shared password, checked here. */
export function assertTeacher(password: string) {
  const expected = process.env["TEACHER_PASSWORD"];
  if (!expected) throw new UserError("PAROL_YOQ");
  const a = createHash("sha256").update(password).digest();
  const b = createHash("sha256").update(expected).digest();
  if (!timingSafeEqual(a, b)) throw new UserError("UNAUTHORIZED");
}

const asOptions = (v: Json): QuestionOption[] => (Array.isArray(v) ? (v as unknown as QuestionOption[]) : []);
const asStrings = (v: Json): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);
const asAnswers = (v: Json): Record<string, string> =>
  v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, string>) : {};

function shape(t: TestRow) {
  return { alwaysOpen: t.always_open, opensAt: t.opens_at, closesAt: t.closes_at };
}

export async function listPublicTests() {
  const [tests, missing, counts] = await Promise.all([
    supabaseAdmin.from("tests").select("*").order("grade").order("variant").order("created_at"),
    supabaseAdmin.from("questions").select("test_id").is("correct", null).limit(1000),
    supabaseAdmin.from("tests").select("id, questions(count)"),
  ]);
  fail(tests.error);
  fail(missing.error);
  fail(counts.error);
  const notReady = new Set((missing.data ?? []).map((r) => r.test_id));
  const countMap = new Map<string, number>();
  for (const r of (counts.data ?? []) as unknown as { id: string; questions: { count: number }[] }[]) {
    countMap.set(r.id, r.questions[0]?.count ?? 0);
  }
  const now = new Date();
  return (tests.data ?? []).map((t) => {
    const questionCount = countMap.get(t.id) ?? 0;
    return {
      id: t.id,
      grade: t.grade,
      subject: t.subject,
      kind: t.kind,
      variant: t.variant,
      title: t.title,
      durationMinutes: t.duration_minutes,
      opensAt: t.opens_at,
      closesAt: t.closes_at,
      alwaysOpen: t.always_open,
      needsCode: !!t.access_code?.trim(),
      questionCount,
      ready: questionCount > 0 && !notReady.has(t.id),
      status: testStatus(shape(t), now),
    };
  });
}

export async function startAttempt(input: {
  testId: string;
  firstName: string;
  lastName: string;
  className: string;
  code: string;
}) {
  const { data: t, error } = await supabaseAdmin.from("tests").select("*").eq("id", input.testId).maybeSingle();
  fail(error);
  if (!t) throw new UserError("Test topilmadi");
  const status = testStatus(shape(t), new Date());
  if (status === "upcoming") throw new UserError(`Test hali ochilmagan. Ochilish vaqti: ${formatTashkent(t.opens_at)}`);
  if (status === "closed") throw new UserError("Test vaqti tugagan");
  if (status === "unscheduled") throw new UserError("Bu test uchun vaqt hali belgilanmagan");
  if (!codeMatches(t.access_code, input.code)) throw new UserError("Kirish kodi noto‘g‘ri");

  const { data: qs, error: qe } = await supabaseAdmin.from("questions").select("correct").eq("test_id", t.id);
  fail(qe);
  if (!qs?.length || qs.some((q) => !q.correct)) {
    throw new UserError("Bu testga javoblar kaliti hali kiritilmagan");
  }

  // A real (non-demo) test may be taken once per student; the teacher can delete a result to allow a retake.
  if (t.variant !== "demo") {
    const { data: prev, error: pe } = await supabaseAdmin
      .from("attempts")
      .select("id")
      .eq("test_id", t.id)
      .ilike("first_name", input.firstName)
      .ilike("last_name", input.lastName)
      .ilike("class_name", input.className)
      .not("submitted_at", "is", null)
      .limit(1);
    fail(pe);
    if (prev?.length) throw new UserError("Siz bu testni allaqachon topshirgansiz");
  }

  const { data: a, error: ae } = await supabaseAdmin
    .from("attempts")
    .insert({
      test_id: t.id,
      first_name: input.firstName,
      last_name: input.lastName,
      class_name: input.className,
    })
    .select("id")
    .single();
  fail(ae);
  return { attemptId: a.id };
}

async function loadAttempt(id: string) {
  const { data: a, error } = await supabaseAdmin.from("attempts").select("*").eq("id", id).maybeSingle();
  fail(error);
  if (!a) return null;
  const [t, q] = await Promise.all([
    supabaseAdmin.from("tests").select("*").eq("id", a.test_id).single(),
    supabaseAdmin.from("questions").select("*").eq("test_id", a.test_id).order("number"),
  ]);
  fail(t.error);
  fail(q.error);
  return { attempt: a, test: t.data, questions: q.data ?? [] };
}

const deadlineOf = (a: AttemptRow, t: TestRow) =>
  new Date(a.started_at).getTime() + t.duration_minutes * 60 * 1000;

async function finalize(a: AttemptRow, t: TestRow, questions: QuestionRow[], answers: Record<string, string>) {
  const r = scoreAnswers(
    questions.map((q) => ({ id: q.id, points: Number(q.points), correct: q.correct })),
    answers,
  );
  const { data, error } = await supabaseAdmin
    .from("attempts")
    .update({
      answers,
      submitted_at: new Date().toISOString(),
      score: r.score,
      max_score: r.max,
      correct_count: r.correctCount,
      total_count: r.total,
    })
    .eq("id", a.id)
    .is("submitted_at", null)
    .select("*")
    .maybeSingle();
  fail(error);
  if (data) {
    await notifyTelegram(
      [
        "📝 <b>Yangi natija</b>",
        `👤 ${esc(a.last_name)} ${esc(a.first_name)}`,
        `🏫 ${esc(a.class_name)} sinf`,
        `📚 ${esc(t.title)}`,
        `✅ Ball: <b>${r.score} / ${r.max}</b> (${percent(r.score, r.max)}%)`,
        `🎯 To‘g‘ri javoblar: ${r.correctCount} / ${r.total}`,
        `🕒 ${formatTashkent(new Date().toISOString())}`,
      ].join("\n"),
    );
  }
  return data;
}

function view(a: AttemptRow, t: TestRow, questions: QuestionRow[]) {
  const base = {
    id: a.id,
    firstName: a.first_name,
    lastName: a.last_name,
    className: a.class_name,
    testTitle: t.title,
    grade: t.grade,
    kind: t.kind,
  };
  if (a.submitted_at) {
    const answers = asAnswers(a.answers);
    return {
      ...base,
      state: "done" as const,
      score: Number(a.score ?? 0),
      max: Number(a.max_score ?? 0),
      correctCount: a.correct_count ?? 0,
      total: a.total_count ?? questions.length,
      // Which questions were right, without revealing the right answers.
      marks: questions.map((q) => ({ number: q.number, ok: !!q.correct && answers[q.id] === q.correct })),
    };
  }
  return {
    ...base,
    state: "running" as const,
    deadline: new Date(deadlineOf(a, t)).toISOString(),
    serverNow: new Date().toISOString(),
    answers: asAnswers(a.answers),
    questions: questions.map((q) => ({
      id: q.id,
      number: q.number,
      level: q.level,
      points: Number(q.points),
      text: q.text,
      options: asOptions(q.options),
      images: asStrings(q.images),
    })),
  };
}

export async function getAttemptView(id: string) {
  const l = await loadAttempt(id);
  if (!l) return null;
  let a = l.attempt;
  // Time ran out and nothing was submitted: grade what was saved so far.
  if (!a.submitted_at && Date.now() > deadlineOf(a, l.test) + GRACE_MS) {
    a = (await finalize(a, l.test, l.questions, asAnswers(a.answers))) ?? (await loadAttempt(id))?.attempt ?? a;
  }
  return view(a, l.test, l.questions);
}

function cleanAnswers(questions: QuestionRow[], answers: Record<string, string>) {
  const ids = new Set(questions.map((q) => q.id));
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(answers)) if (ids.has(k) && /^[A-D]$/.test(v)) out[k] = v;
  return out;
}

export async function saveProgress(id: string, answers: Record<string, string>) {
  const l = await loadAttempt(id);
  if (!l || l.attempt.submitted_at) return { ok: false };
  if (Date.now() > deadlineOf(l.attempt, l.test) + GRACE_MS) return { ok: false };
  const { error } = await supabaseAdmin
    .from("attempts")
    .update({ answers: cleanAnswers(l.questions, answers) })
    .eq("id", id)
    .is("submitted_at", null);
  fail(error);
  return { ok: true };
}

export async function submitAttempt(id: string, answers: Record<string, string>) {
  const l = await loadAttempt(id);
  if (!l) throw new UserError("Urinish topilmadi");
  if (!l.attempt.submitted_at) {
    // Answers that arrive after the time limit are ignored; the last saved ones count.
    const late = Date.now() > deadlineOf(l.attempt, l.test) + GRACE_MS;
    const final = late ? asAnswers(l.attempt.answers) : cleanAnswers(l.questions, answers);
    await finalize(l.attempt, l.test, l.questions, final);
  }
  return { ok: true };
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export async function getChatIds(): Promise<string[]> {
  const { data, error } = await supabaseAdmin.from("app_settings").select("value").eq("key", "telegram_chat_ids").maybeSingle();
  fail(error);
  const ids = data ? asStrings(data.value) : [];
  return [0, 1, 2, 3].map((i) => ids[i] ?? "");
}

/** Sends to every saved chat. Never throws: a Telegram problem must not lose a student's result. */
export async function notifyTelegram(text: string): Promise<{ id: string; ok: boolean; error?: string }[]> {
  const token = process.env["TELEGRAM_BOT_TOKEN"];
  if (!token) return [{ id: "", ok: false, error: "Bot tokeni saqlanmagan" }];
  let ids: string[] = [];
  try {
    ids = (await getChatIds()).filter((x) => x.trim());
  } catch {
    return [];
  }
  return Promise.all(
    ids.map(async (id) => {
      try {
        const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ chat_id: id.trim(), text, parse_mode: "HTML" }),
        });
        if (!res.ok) {
          const body = await res.text();
          console.error(`Telegram sendMessage failed [${res.status}] for chat ${id}: ${body}`);
          let description = `Xatolik ${res.status}`;
          try {
            description = (JSON.parse(body) as { description?: string }).description ?? description;
          } catch {
            /* keep status */
          }
          return { id, ok: false, error: description };
        }
        return { id, ok: true };
      } catch (e) {
        console.error("Telegram request failed:", e instanceof Error ? e.name : "unknown");
        return { id, ok: false, error: "Telegramga ulanib bo‘lmadi" };
      }
    }),
  );
}

// ---------- Panel ----------

export async function teacherOverview() {
  const [t, q, chatIds] = await Promise.all([
    supabaseAdmin.from("tests").select("*").order("grade").order("variant").order("created_at"),
    supabaseAdmin.from("questions").select("*").order("number").limit(5000),
    getChatIds(),
  ]);
  fail(t.error);
  fail(q.error);
  const now = new Date();
  return {
    chatIds,
    botReady: !!process.env["TELEGRAM_BOT_TOKEN"],
    tests: (t.data ?? []).map((x) => ({
      id: x.id,
      grade: x.grade,
      subject: x.subject,
      kind: x.kind,
      variant: x.variant,
      title: x.title,
      durationMinutes: x.duration_minutes,
      alwaysOpen: x.always_open,
      opensAt: x.opens_at,
      closesAt: x.closes_at,
      accessCode: x.access_code ?? "",
      status: testStatus(shape(x), now),
      questions: (q.data ?? [])
        .filter((y) => y.test_id === x.id)
        .map((y) => ({
          id: y.id,
          number: y.number,
          level: y.level,
          points: Number(y.points),
          text: y.text,
          options: asOptions(y.options),
          images: asStrings(y.images),
          correct: y.correct ?? "",
        })),
    })),
  };
}

export async function listResults(testId: string | null) {
  let query = supabaseAdmin
    .from("attempts")
    .select("id, test_id, first_name, last_name, class_name, started_at, submitted_at, score, max_score, correct_count, total_count, tests(title)")
    .not("submitted_at", "is", null)
    .order("submitted_at", { ascending: false })
    .limit(500);
  if (testId) query = query.eq("test_id", testId);
  const { data, error } = await query;
  fail(error);
  return ((data ?? []) as unknown as (AttemptRow & { tests: { title: string } | null })[]).map((a) => ({
    id: a.id,
    name: `${a.last_name} ${a.first_name}`,
    className: a.class_name,
    testTitle: a.tests?.title ?? "",
    submittedAt: a.submitted_at,
    score: Number(a.score ?? 0),
    max: Number(a.max_score ?? 0),
    correctCount: a.correct_count ?? 0,
    total: a.total_count ?? 0,
  }));
}

export const db = supabaseAdmin;
export { fail };

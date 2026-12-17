import { db, fail, getTestMaxScores, hasSupabaseAdminEnv, IMAGE_BUCKET, UserError } from "./exam.server";
import type { Json } from "@/integrations/supabase/types";
import { LEVEL_POINTS, type Level, type ParsedQuestion, type QuestionOption } from "./exam-logic";
import {
  localDeleteQuestion,
  localDeleteResult,
  localDeleteTest,
  localImportQuestions,
  localSaveAnswerKey,
  localSaveImage,
  localSaveQuestion,
  localSaveTest,
  localSetSetting,
} from "./local-store.server";

export type TestInput = {
  id?: string | undefined;
  grade: number;
  subject: string;
  kind: string;
  variant: string;
  title: string;
  durationMinutes: number;
  maxScore?: number | null | undefined;
  alwaysOpen: boolean;
  opensAt: string | null;
  closesAt: string | null;
  accessCode: string;
};

async function setSettingValue(key: string, value: NonNullable<Json>) {
  if (!hasSupabaseAdminEnv()) return localSetSetting(key, value);
  const { error } = await db
    .from("app_settings")
    .upsert({ key, value, updated_at: new Date().toISOString() });
  fail(error);
}

async function setTestMaxScore(testId: string, maxScore: number | null | undefined) {
  if (maxScore === undefined) return;
  const map = await getTestMaxScores();
  if (maxScore === null) {
    if (!(testId in map)) return;
    delete map[testId];
  } else {
    map[testId] = Math.round(maxScore * 10) / 10;
  }
  await setSettingValue("test_max_scores", map);
}

export async function saveTest(t: TestInput) {
  const row = {
    grade: t.grade,
    subject: t.subject,
    kind: t.kind,
    variant: t.variant,
    title: t.title,
    duration_minutes: t.durationMinutes,
    always_open: t.alwaysOpen,
    opens_at: t.opensAt,
    closes_at: t.closesAt,
    access_code: t.accessCode.trim() || null,
  };
  if (t.opensAt && t.closesAt && new Date(t.closesAt) <= new Date(t.opensAt)) {
    throw new UserError("Yopilish vaqti ochilish vaqtidan keyin bo‘lishi kerak");
  }
  if (!hasSupabaseAdminEnv()) {
    const res = await localSaveTest(t.id, row);
    await setTestMaxScore(res.id, t.maxScore);
    return res;
  }
  if (t.id) {
    const { error } = await db.from("tests").update(row).eq("id", t.id);
    fail(error);
    await setTestMaxScore(t.id, t.maxScore);
    return { id: t.id };
  }
  const { data, error } = await db.from("tests").insert(row).select("id").single();
  fail(error);
  await setTestMaxScore(data.id, t.maxScore);
  return { id: data.id };
}

export async function deleteTest(id: string) {
  if (!hasSupabaseAdminEnv()) {
    await localDeleteTest(id);
  } else {
    const { error } = await db.from("tests").delete().eq("id", id);
    fail(error);
  }
  await setTestMaxScore(id, null);
}

export async function saveAnswerKey(testId: string, key: Record<string, string>) {
  if (!hasSupabaseAdminEnv()) return localSaveAnswerKey(testId, key);
  for (const [id, correct] of Object.entries(key)) {
    const { error } = await db.from("questions").update({ correct: correct || null }).eq("id", id).eq("test_id", testId);
    fail(error);
  }
}

export type QuestionInput = {
  id?: string | undefined;
  testId: string;
  number: number;
  level: Level;
  text: string;
  options: QuestionOption[];
  images: string[];
  correct: string;
};

export async function saveQuestion(q: QuestionInput) {
  const row = {
    test_id: q.testId,
    number: q.number,
    level: q.level,
    points: LEVEL_POINTS[q.level],
    text: q.text,
    options: q.options,
    images: q.images,
    correct: q.correct || null,
  };
  if (!hasSupabaseAdminEnv()) return localSaveQuestion(q.id, row);
  if (q.id) {
    const { error } = await db.from("questions").update(row).eq("id", q.id);
    fail(error);
  } else {
    const { error } = await db.from("questions").insert(row);
    fail(error);
  }
}

export async function deleteQuestion(id: string) {
  if (!hasSupabaseAdminEnv()) return localDeleteQuestion(id);
  const { error } = await db.from("questions").delete().eq("id", id);
  fail(error);
}

export async function importQuestions(testId: string, items: ParsedQuestion[], replace: boolean) {
  const rows = items.map((q) => ({
    test_id: testId,
    number: q.number,
    level: q.level,
    points: LEVEL_POINTS[q.level],
    text: q.text,
    options: q.options,
    correct: q.correct,
  }));
  if (!hasSupabaseAdminEnv()) return localImportQuestions(testId, rows, replace);
  if (replace) {
    const { error } = await db.from("questions").delete().eq("test_id", testId);
    fail(error);
  }
  const { error } = await db.from("questions").insert(rows);
  fail(error);
}

export async function uploadImage(contentType: string, base64: string) {
  const ext = contentType.split("/")[1]?.replace(/[^a-z0-9]/g, "") || "png";
  const name = `${crypto.randomUUID()}.${ext}`;
  const bytes = Buffer.from(base64, "base64");
  if (!hasSupabaseAdminEnv()) {
    await localSaveImage(name, bytes);
    return { url: `/api/qimg/${name}` };
  }
  const { error } = await db.storage.from(IMAGE_BUCKET).upload(name, bytes, { contentType });
  if (error) {
    console.error("Image upload failed:", error.message);
    throw new UserError("Rasmni yuklab bo‘lmadi");
  }
  return { url: `/api/qimg/${name}` };
}

export async function deleteResult(id: string) {
  if (!hasSupabaseAdminEnv()) return localDeleteResult(id);
  const { error } = await db.from("attempts").delete().eq("id", id);
  fail(error);
}

export async function saveChatIds(ids: string[]) {
  await setSettingValue("telegram_chat_ids", ids);
}

export async function saveBotToken(token: string) {
  await setSettingValue("telegram_bot_token", token.trim());
}

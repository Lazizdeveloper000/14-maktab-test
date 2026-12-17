import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import type { Database } from "@/integrations/supabase/types";

export type TestRow = Database["public"]["Tables"]["tests"]["Row"];
export type QuestionRow = Database["public"]["Tables"]["questions"]["Row"];
export type AttemptRow = Database["public"]["Tables"]["attempts"]["Row"];

type LocalDb = {
  tests: TestRow[];
  questions: QuestionRow[];
  attempts: AttemptRow[];
  app_settings: Record<string, unknown>;
};

const DATA_DIR = process.env["VERCEL"]
  ? path.join(os.tmpdir(), "14-maktab-local-data")
  : path.resolve(process.cwd(), ".local-data");
const FALLBACK_DIR = path.join(os.tmpdir(), "14-maktab-local-data");

let activeDir: string | null = null;
let memoryDb: LocalDb | null = null;
const memoryImages = new Map<string, Buffer>();
let writeQueue = Promise.resolve();

function createSeedDb(): LocalDb {
  const now = new Date().toISOString();
  const mathTestId = "11111111-1111-4111-8111-111111111101";
  const infoTestId = "11111111-1111-4111-8111-111111111102";

  return {
    tests: [
      {
        id: mathTestId,
        grade: 9,
        subject: "Matematika",
        kind: "BSB",
        variant: "demo",
        title: "9-sinf Matematika — 1-BSB (Namuna)",
        duration_minutes: 30,
        always_open: true,
        opens_at: null,
        closes_at: null,
        access_code: null,
        created_at: now,
      },
      {
        id: infoTestId,
        grade: 9,
        subject: "Informatika",
        kind: "CHSB",
        variant: "demo",
        title: "9-sinf Informatika — 1-CHSB (Namuna)",
        duration_minutes: 25,
        always_open: true,
        opens_at: null,
        closes_at: null,
        access_code: null,
        created_at: now,
      },
    ],
    questions: [
      {
        id: "22222222-2222-4222-8222-222222222201",
        test_id: mathTestId,
        number: 1,
        level: "B",
        points: 2,
        text: "Kvadratning tomoni 6 sm ga teng. Uning yuzini toping.",
        options: [
          { key: "A", text: "24 sm²" },
          { key: "B", text: "36 sm²" },
          { key: "C", text: "12 sm²" },
          { key: "D", text: "18 sm²" },
        ],
        images: [],
        correct: "B",
        created_at: now,
      },
      {
        id: "22222222-2222-4222-8222-222222222202",
        test_id: mathTestId,
        number: 2,
        level: "B",
        points: 2,
        text: "3x - 7 = 14 tenglamani yeching.",
        options: [
          { key: "A", text: "5" },
          { key: "B", text: "6" },
          { key: "C", text: "7" },
          { key: "D", text: "8" },
        ],
        images: [],
        correct: "C",
        created_at: now,
      },
      {
        id: "22222222-2222-4222-8222-222222222203",
        test_id: mathTestId,
        number: 3,
        level: "Q",
        points: 2.4,
        text: "To‘g‘ri burchakli uchburchakning katetlari 6 sm va 8 sm. Gipotenuzani toping.",
        options: [
          { key: "A", text: "10 sm" },
          { key: "B", text: "12 sm" },
          { key: "C", text: "14 sm" },
          { key: "D", text: "9 sm" },
        ],
        images: [],
        correct: "A",
        created_at: now,
      },
      {
        id: "22222222-2222-4222-8222-222222222204",
        test_id: mathTestId,
        number: 4,
        level: "Q",
        points: 2.4,
        text: "Narxi 80 000 so‘m bo‘lgan kitobga 15% chegirma berildi. Kitob necha so‘m bo‘ldi?",
        options: [
          { key: "A", text: "64 000 so‘m" },
          { key: "B", text: "68 000 so‘m" },
          { key: "C", text: "70 000 so‘m" },
          { key: "D", text: "72 000 so‘m" },
        ],
        images: [],
        correct: "B",
        created_at: now,
      },
      {
        id: "22222222-2222-4222-8222-222222222205",
        test_id: mathTestId,
        number: 5,
        level: "M",
        points: 5,
        text: "Arifmetik progressiyada a₁ = 4 va d = 3 bo‘lsa, dastlabki 5 ta hadining yig‘indisini toping.",
        options: [
          { key: "A", text: "45" },
          { key: "B", text: "55" },
          { key: "C", text: "50" },
          { key: "D", text: "60" },
        ],
        images: [],
        correct: "C",
        created_at: now,
      },
      {
        id: "22222222-2222-4222-8222-222222222206",
        test_id: infoTestId,
        number: 1,
        level: "B",
        points: 2,
        text: "1 bayt necha bitga teng?",
        options: [
          { key: "A", text: "4 bit" },
          { key: "B", text: "8 bit" },
          { key: "C", text: "16 bit" },
          { key: "D", text: "32 bit" },
        ],
        images: [],
        correct: "B",
        created_at: now,
      },
      {
        id: "22222222-2222-4222-8222-222222222207",
        test_id: infoTestId,
        number: 2,
        level: "Q",
        points: 2.4,
        text: "Ikkilik sanoq sistemasidagi 1011₂ soni o‘nlik sanoq sistemasida nechaga teng?",
        options: [
          { key: "A", text: "9" },
          { key: "B", text: "10" },
          { key: "C", text: "11" },
          { key: "D", text: "13" },
        ],
        images: [],
        correct: "C",
        created_at: now,
      },
      {
        id: "22222222-2222-4222-8222-222222222208",
        test_id: infoTestId,
        number: 3,
        level: "M",
        points: 5,
        text: "Python dasturlash tilida `print(len('Maktab'))` buyrug‘i ekranga nimani chiqaradi?",
        options: [
          { key: "A", text: "5" },
          { key: "B", text: "6" },
          { key: "C", text: "7" },
          { key: "D", text: "Maktab" },
        ],
        images: [],
        correct: "B",
        created_at: now,
      },
    ],
    attempts: [],
    app_settings: {
      telegram_chat_ids: [],
      test_max_scores: {
        [mathTestId]: 50,
        [infoTestId]: 40,
      },
    },
  };
}

async function resolveWritableDir(): Promise<string | null> {
  if (activeDir) return activeDir;
  for (const dir of [DATA_DIR, FALLBACK_DIR]) {
    try {
      await mkdir(dir, { recursive: true });
      activeDir = dir;
      return dir;
    } catch {
      /* try fallback directory */
    }
  }
  return null;
}

async function readDb(): Promise<LocalDb> {
  const dir = await resolveWritableDir();
  if (!dir) {
    if (!memoryDb) memoryDb = createSeedDb();
    return memoryDb;
  }
  const dbFile = path.join(dir, "db.json");
  try {
    const raw = await readFile(dbFile, "utf8");
    const parsed = JSON.parse(raw) as Partial<LocalDb>;
    const loaded: LocalDb = {
      tests: Array.isArray(parsed.tests) ? parsed.tests : [],
      questions: Array.isArray(parsed.questions) ? parsed.questions : [],
      attempts: Array.isArray(parsed.attempts) ? parsed.attempts : [],
      app_settings: parsed.app_settings && typeof parsed.app_settings === "object" ? parsed.app_settings : {},
    };
    memoryDb = loaded;
    return loaded;
  } catch {
    const seed = memoryDb ?? createSeedDb();
    memoryDb = seed;
    await persistDb(seed);
    return seed;
  }
}

async function persistDb(db: LocalDb): Promise<void> {
  memoryDb = db;
  const dir = await resolveWritableDir();
  if (!dir) return;
  try {
    const dbFile = path.join(dir, "db.json");
    const tmp = `${dbFile}.${randomUUID()}.tmp`;
    await writeFile(tmp, JSON.stringify(db, null, 2), "utf8");
    await rename(tmp, dbFile);
  } catch {
    /* keep in-memory copy if disk is read-only */
  }
}

function mutateDb<T>(fn: (db: LocalDb) => Promise<T> | T): Promise<T> {
  const run = writeQueue.then(async () => {
    const db = await readDb();
    const res = await fn(db);
    await persistDb(db);
    return res;
  });
  writeQueue = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

function sortTests(tests: TestRow[]): TestRow[] {
  return [...tests].sort(
    (a, b) => a.grade - b.grade || a.variant.localeCompare(b.variant) || a.created_at.localeCompare(b.created_at),
  );
}

export async function localListTestsWithStats() {
  const db = await readDb();
  const notReady = new Set(db.questions.filter((q) => !q.correct).map((q) => q.test_id));
  const countMap = new Map<string, number>();
  const rawMaxMap = new Map<string, number>();
  for (const q of db.questions) {
    countMap.set(q.test_id, (countMap.get(q.test_id) ?? 0) + 1);
    rawMaxMap.set(q.test_id, (rawMaxMap.get(q.test_id) ?? 0) + Number(q.points));
  }
  return { tests: sortTests(db.tests), notReady, countMap, rawMaxMap };
}

export async function localFindTest(testId: string) {
  const db = await readDb();
  return db.tests.find((t) => t.id === testId) ?? null;
}

export async function localQuestionsForTest(testId: string) {
  const db = await readDb();
  return db.questions.filter((q) => q.test_id === testId).sort((a, b) => a.number - b.number);
}

export async function localHasSubmittedAttempt(input: {
  testId: string;
  firstName: string;
  lastName: string;
  className: string;
}) {
  const db = await readDb();
  const fn = input.firstName.trim().toLowerCase();
  const ln = input.lastName.trim().toLowerCase();
  const cn = input.className.trim().toLowerCase();
  return db.attempts.some(
    (a) =>
      a.test_id === input.testId &&
      a.submitted_at !== null &&
      a.first_name.trim().toLowerCase() === fn &&
      a.last_name.trim().toLowerCase() === ln &&
      a.class_name.trim().toLowerCase() === cn,
  );
}

export async function localCreateAttempt(input: {
  testId: string;
  firstName: string;
  lastName: string;
  className: string;
}) {
  return mutateDb((db) => {
    const id = randomUUID();
    db.attempts.push({
      id,
      test_id: input.testId,
      first_name: input.firstName,
      last_name: input.lastName,
      class_name: input.className,
      answers: {},
      started_at: new Date().toISOString(),
      submitted_at: null,
      score: null,
      max_score: null,
      correct_count: null,
      total_count: null,
    });
    return { id };
  });
}

export async function localLoadAttempt(id: string) {
  const db = await readDb();
  const attempt = db.attempts.find((a) => a.id === id);
  if (!attempt) return null;
  const test = db.tests.find((t) => t.id === attempt.test_id);
  if (!test) return null;
  const questions = db.questions.filter((q) => q.test_id === attempt.test_id).sort((a, b) => a.number - b.number);
  return { attempt, test, questions };
}

export async function localUpdateAttemptAnswers(id: string, answers: Record<string, string>) {
  return mutateDb((db) => {
    const attempt = db.attempts.find((a) => a.id === id && a.submitted_at === null);
    if (attempt) attempt.answers = answers;
  });
}

export async function localFinalizeAttempt(
  id: string,
  patch: Pick<AttemptRow, "answers" | "submitted_at" | "score" | "max_score" | "correct_count" | "total_count">,
): Promise<AttemptRow | null> {
  return mutateDb((db) => {
    const attempt = db.attempts.find((a) => a.id === id && a.submitted_at === null);
    if (!attempt) return null;
    Object.assign(attempt, patch);
    return attempt;
  });
}

export async function localGetSetting(key: string): Promise<unknown> {
  const db = await readDb();
  return db.app_settings[key];
}

export async function localSetSetting(key: string, value: unknown): Promise<void> {
  await mutateDb((db) => {
    db.app_settings[key] = value;
  });
}

export async function localTeacherOverviewData() {
  const db = await readDb();
  return {
    tests: sortTests(db.tests),
    questions: [...db.questions].sort((a, b) => a.number - b.number),
    chatIdsValue: db.app_settings["telegram_chat_ids"],
  };
}

export async function localListResults(testId: string | null) {
  const db = await readDb();
  const titleByTest = new Map(db.tests.map((t) => [t.id, t.title]));
  return db.attempts
    .filter((a) => a.submitted_at !== null && (!testId || a.test_id === testId))
    .sort((a, b) => (b.submitted_at ?? "").localeCompare(a.submitted_at ?? ""))
    .slice(0, 500)
    .map((a) => ({
      ...a,
      tests: { title: titleByTest.get(a.test_id) ?? "" },
    }));
}

export async function localSaveTest(
  id: string | undefined,
  row: Omit<TestRow, "id" | "created_at">,
): Promise<{ id: string }> {
  return mutateDb((db) => {
    if (id) {
      const existing = db.tests.find((t) => t.id === id);
      if (existing) Object.assign(existing, row);
      return { id };
    }
    const newId = randomUUID();
    db.tests.push({
      ...row,
      id: newId,
      created_at: new Date().toISOString(),
    });
    return { id: newId };
  });
}

export async function localDeleteTest(id: string) {
  await mutateDb((db) => {
    db.tests = db.tests.filter((t) => t.id !== id);
    db.questions = db.questions.filter((q) => q.test_id !== id);
    db.attempts = db.attempts.filter((a) => a.test_id !== id);
  });
}

export async function localSaveAnswerKey(testId: string, key: Record<string, string>) {
  await mutateDb((db) => {
    for (const [id, correct] of Object.entries(key)) {
      const q = db.questions.find((x) => x.id === id && x.test_id === testId);
      if (q) q.correct = correct || null;
    }
  });
}

export async function localSaveQuestion(
  id: string | undefined,
  row: Omit<QuestionRow, "id" | "created_at">,
) {
  await mutateDb((db) => {
    if (id) {
      const existing = db.questions.find((q) => q.id === id);
      if (existing) Object.assign(existing, row);
    } else {
      db.questions.push({
        ...row,
        id: randomUUID(),
        created_at: new Date().toISOString(),
      });
    }
  });
}

export async function localDeleteQuestion(id: string) {
  await mutateDb((db) => {
    db.questions = db.questions.filter((q) => q.id !== id);
  });
}

export async function localImportQuestions(
  testId: string,
  rows: Omit<QuestionRow, "id" | "created_at" | "images">[],
  replace: boolean,
) {
  await mutateDb((db) => {
    if (replace) db.questions = db.questions.filter((q) => q.test_id !== testId);
    const now = new Date().toISOString();
    for (const r of rows) {
      db.questions.push({
        ...r,
        id: randomUUID(),
        images: [],
        created_at: now,
      });
    }
  });
}

export async function localDeleteResult(id: string) {
  await mutateDb((db) => {
    db.attempts = db.attempts.filter((a) => a.id !== id);
  });
}

export async function localSaveImage(name: string, bytes: Buffer) {
  memoryImages.set(name, bytes);
  const dir = await resolveWritableDir();
  if (!dir) return;
  try {
    const imgDir = path.join(dir, "images");
    await mkdir(imgDir, { recursive: true });
    await writeFile(path.join(imgDir, name), bytes);
  } catch {
    /* keep in-memory copy if disk is read-only */
  }
}

export async function localReadImage(name: string): Promise<Buffer | null> {
  const mem = memoryImages.get(name);
  if (mem) return mem;
  const dir = await resolveWritableDir();
  if (!dir) return null;
  try {
    return await readFile(path.join(dir, "images", name));
  } catch {
    return null;
  }
}

import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { assertTeacher, getQaydnomaReport, listResults, notifyTelegram, teacherOverview, UserError } from "./exam.server";
import * as t from "./teacher.server";

const pw = z.string().min(1).max(200);
const uuid = z.string().uuid();
const letter = z.union([z.enum(["A", "B", "C", "D"]), z.literal("")]);
const level = z.enum(["B", "Q", "M"]);
const option = z.object({ key: z.enum(["A", "B", "C", "D"]), text: z.string().max(2000) });
const iso = z.string().datetime().nullable();

type Result<T> = { data: T; error: null } | { data: null; error: string };

// Every panel call checks the password first; expected problems return as { error }.
async function guarded<T>(password: string, fn: () => Promise<T>): Promise<Result<T>> {
  try {
    await assertTeacher(password);
    return { data: await fn(), error: null };
  } catch (e) {
    if (e instanceof UserError) return { data: null, error: e.message };
    throw e;
  }
}

export const panelOverview = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ pw }).parse(d))
  .handler(async ({ data }) => guarded(data.pw, () => teacherOverview()));

export const panelResults = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ pw, testId: uuid.nullable() }).parse(d))
  .handler(async ({ data }) => guarded(data.pw, () => listResults(data.testId)));

export const panelQaydnoma = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ pw, testId: uuid, className: z.string().max(20).nullable() }).parse(d))
  .handler(async ({ data }) => guarded(data.pw, () => getQaydnomaReport(data.testId, data.className)));

export const panelSaveTest = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z
      .object({
        pw,
        test: z.object({
          id: uuid.optional(),
          grade: z.number().int().min(1).max(11),
          subject: z.string().trim().min(1).max(60),
          kind: z.enum(["BSB", "CHSB"]),
          variant: z.enum(["demo", "original"]),
          title: z.string().trim().min(2).max(120),
          durationMinutes: z.number().int().min(1).max(300),
          maxScore: z.number().min(1).max(1000).nullable().optional(),
          alwaysOpen: z.boolean(),
          opensAt: iso,
          closesAt: iso,
          accessCode: z.string().max(40),
        }),
      })
      .parse(d),
  )
  .handler(async ({ data }) => guarded(data.pw, () => t.saveTest(data.test)));

export const panelDeleteTest = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ pw, id: uuid }).parse(d))
  .handler(async ({ data }) => guarded(data.pw, () => t.deleteTest(data.id)));

export const panelSaveKey = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ pw, testId: uuid, key: z.record(uuid, letter) }).parse(d))
  .handler(async ({ data }) => guarded(data.pw, () => t.saveAnswerKey(data.testId, data.key)));

export const panelSaveQuestion = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z
      .object({
        pw,
        question: z.object({
          id: uuid.optional(),
          testId: uuid,
          number: z.number().int().min(1).max(200),
          level,
          text: z.string().max(6000),
          options: z.array(option).length(4),
          images: z.array(z.string().max(500)).max(6),
          correct: letter,
        }),
      })
      .parse(d),
  )
  .handler(async ({ data }) => guarded(data.pw, () => t.saveQuestion(data.question)));

export const panelDeleteQuestion = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ pw, id: uuid }).parse(d))
  .handler(async ({ data }) => guarded(data.pw, () => t.deleteQuestion(data.id)));

export const panelImport = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z
      .object({
        pw,
        testId: uuid,
        replace: z.boolean(),
        items: z
          .array(
            z.object({
              number: z.number().int().min(1).max(200),
              level,
              text: z.string().max(6000),
              options: z.array(option).length(4),
              correct: z.enum(["A", "B", "C", "D"]).nullable(),
            }),
          )
          .min(1)
          .max(100),
      })
      .parse(d),
  )
  .handler(async ({ data }) => guarded(data.pw, () => t.importQuestions(data.testId, data.items, data.replace)));

export const panelUploadImage = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z
      .object({
        pw,
        contentType: z.string().regex(/^image\/(png|jpeg|webp|gif)$/),
        base64: z.string().min(10).max(4_200_000),
      })
      .parse(d),
  )
  .handler(async ({ data }) => guarded(data.pw, () => t.uploadImage(data.contentType, data.base64)));

export const panelDeleteResult = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ pw, id: uuid }).parse(d))
  .handler(async ({ data }) => guarded(data.pw, () => t.deleteResult(data.id)));

export const panelSaveChatIds = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z.object({ pw, ids: z.array(z.string().trim().regex(/^(-?\d{4,20})?$/)).length(4) }).parse(d),
  )
  .handler(async ({ data }) => guarded(data.pw, () => t.saveChatIds(data.ids)));

export const panelSaveBotToken = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ pw, token: z.string().trim().max(200) }).parse(d))
  .handler(async ({ data }) => guarded(data.pw, () => t.saveBotToken(data.token)));

export const panelTestTelegram = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ pw }).parse(d))
  .handler(async ({ data }) =>
    guarded(data.pw, () => notifyTelegram("✅ 14-Maktab test sayti: bot ulandi. Natijalar shu yerga keladi.")),
  );

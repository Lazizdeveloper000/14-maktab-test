import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { getAttemptView, listPublicTests, saveProgress, startAttempt, submitAttempt, UserError } from "./exam.server";

const name = z.string().trim().min(2).max(40);
const answers = z.record(z.string().uuid(), z.string().max(1));

// Expected problems (wrong code, closed test) come back as { error } so the page can show them.
async function safe<T>(fn: () => Promise<T>): Promise<{ data: T; error: null } | { data: null; error: string }> {
  try {
    return { data: await fn(), error: null };
  } catch (e) {
    if (e instanceof UserError) return { data: null, error: e.message };
    throw e;
  }
}

export const getTests = createServerFn({ method: "GET" }).handler(async () => listPublicTests());

export const beginTest = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z
      .object({
        testId: z.string().uuid(),
        firstName: name,
        lastName: name,
        className: z.string().trim().min(1).max(10),
        code: z.string().max(40),
      })
      .parse(d),
  )
  .handler(async ({ data }) => safe(() => startAttempt(data)));

export const getAttempt = createServerFn({ method: "GET" })
  .inputValidator((d) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data }) => getAttemptView(data.id));

export const saveAnswers = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ id: z.string().uuid(), answers }).parse(d))
  .handler(async ({ data }) => saveProgress(data.id, data.answers));

export const finishTest = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ id: z.string().uuid(), answers }).parse(d))
  .handler(async ({ data }) => safe(() => submitAttempt(data.id, data.answers)));

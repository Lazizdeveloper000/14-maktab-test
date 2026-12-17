import { queryOptions, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { CheckCircle2, Clock, Home, Send, Trophy, XCircle } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { Brand } from "@/components/brand";
import { finishTest, getAttempt, saveAnswers } from "@/lib/exam.functions";
import { LEVEL_NAMES, OPTION_KEYS, percent, type Level } from "@/lib/exam-logic";

const attemptQuery = (id: string) =>
  queryOptions({
    queryKey: ["attempt", id],
    queryFn: async () => {
      const a = await getAttempt({ data: { id } });
      if (!a) throw notFound();
      return a;
    },
    staleTime: Infinity,
  });

export const Route = createFileRoute("/test/$attemptId")({
  head: () => ({
    meta: [
      { title: "Test — 14-Maktab" },
      { name: "description", content: "14-maktab BSB va CHSB testi." },
      { name: "robots", content: "noindex" },
      { property: "og:title", content: "Test — 14-Maktab" },
      { property: "og:description", content: "14-maktab BSB va CHSB testi." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  loader: ({ context, params }) => context.queryClient.ensureQueryData(attemptQuery(params.attemptId)),
  component: TestPage,
  errorComponent: () => <Message text="Testni yuklab bo‘lmadi. Sahifani yangilab ko‘ring." />,
  notFoundComponent: () => <Message text="Bunday test topilmadi." />,
});

function Message({ text }: { text: string }) {
  return (
    <div className="grid min-h-screen place-items-center p-6">
      <div className="card-soft max-w-md p-8 text-center">
        <p className="text-lg font-extrabold">{text}</p>
        <Link to="/" className="btn-primary mt-5">
          <Home className="h-5 w-5" /> Bosh sahifa
        </Link>
      </div>
    </div>
  );
}

type Attempt = NonNullable<Awaited<ReturnType<typeof getAttempt>>>;

function TestPage() {
  const { attemptId } = Route.useParams();
  const { data } = useSuspenseQuery(attemptQuery(attemptId));
  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-4 sm:py-6">
      <header className="card-soft mb-4 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-3">
        <Brand />
        <div className="text-right leading-tight">
          <p className="text-sm font-extrabold">
            {data.lastName} {data.firstName}
          </p>
          <p className="text-xs font-bold text-muted-foreground">{data.className} sinf</p>
        </div>
      </header>
      {data.state === "done" ? <Result a={data} /> : <Running a={data} />}
    </div>
  );
}

function Running({ a }: { a: Extract<Attempt, { state: "running" }> }) {
  const qc = useQueryClient();
  const save = useServerFn(saveAnswers);
  const finish = useServerFn(finishTest);
  const [answers, setAnswers] = useState<Record<string, string>>(a.answers);
  const [left, setLeft] = useState<number | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [sending, setSending] = useState(false);
  const answersRef = useRef(answers);
  answersRef.current = answers;
  const sentRef = useRef(false);

  const submit = useCallback(async () => {
    if (sentRef.current) return;
    sentRef.current = true;
    setSending(true);
    try {
      const r = await finish({ data: { id: a.id, answers: answersRef.current } });
      if (r.error !== null) throw new Error(r.error);
      await qc.invalidateQueries({ queryKey: ["attempt", a.id] });
      window.scrollTo({ top: 0 });
    } catch {
      sentRef.current = false;
      setSending(false);
      toast.error("Javoblarni yuborib bo‘lmadi. Internetni tekshirib, qayta bosing.");
    }
  }, [a.id, finish, qc]);

  // The countdown follows the server's clock, so changing the device time does not add minutes.
  useEffect(() => {
    const skew = new Date(a.serverNow).getTime() - Date.now();
    const end = new Date(a.deadline).getTime();
    const tick = () => {
      const ms = end - (Date.now() + skew);
      setLeft(Math.max(0, Math.floor(ms / 1000)));
      if (ms <= 0) void submit();
    };
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, [a.deadline, a.serverNow, submit]);

  // Each choice is saved shortly after it is made, so a closed tab or dead battery loses nothing.
  useEffect(() => {
    if (answers === a.answers) return;
    const t = setTimeout(() => {
      void save({ data: { id: a.id, answers } }).catch(() => undefined);
    }, 1200);
    return () => clearTimeout(t);
  }, [answers, a.answers, a.id, save]);

  const done = a.questions.filter((q) => answers[q.id]).length;
  const mm = left === null ? "--" : String(Math.floor(left / 60)).padStart(2, "0");
  const ss = left === null ? "--" : String(left % 60).padStart(2, "0");
  const low = left !== null && left < 300;

  return (
    <>
      <div className="sticky top-2 z-20 mb-4 rounded-3xl bg-navy px-4 py-3 text-navy-foreground shadow-(--shadow-card)">
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
          <p className="truncate text-sm font-extrabold sm:text-base">{a.testTitle}</p>
          <p className={`flex items-center gap-1.5 rounded-full px-3 py-1 text-lg font-black tabular-nums ${low ? "bg-destructive text-destructive-foreground" : "bg-navy-foreground/15"}`}>
            <Clock className="h-4 w-4" />
            <span data-testid="timer">
              {mm}:{ss}
            </span>
          </p>
        </div>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {a.questions.map((q) => (
            <a
              key={q.id}
              href={`#q${q.number}`}
              className={`grid h-7 w-7 place-items-center rounded-lg text-xs font-extrabold ${answers[q.id] ? "bg-gold text-gold-foreground" : "bg-navy-foreground/15"}`}
            >
              {q.number}
            </a>
          ))}
        </div>
      </div>

      <div className="grid gap-4">
        {a.questions.map((q) => (
          <section key={q.id} id={`q${q.number}`} data-testid="question" className="card-soft scroll-mt-32 p-4 sm:p-6">
            <div className="mb-2 flex flex-wrap items-center gap-2 text-xs font-extrabold">
              <span className="rounded-full bg-primary px-3 py-1 text-primary-foreground">{q.number}-savol</span>
              <span className="rounded-full bg-secondary px-3 py-1 text-secondary-foreground">
                {LEVEL_NAMES[q.level as Level] ?? q.level} · {q.points} ball
              </span>
            </div>
            {q.text && <p className="text-base leading-relaxed font-bold whitespace-pre-line sm:text-lg">{q.text}</p>}
            {q.images.map((src) => (
              <img key={src} src={src} alt={`${q.number}-savol rasmi`} loading="lazy" className="mt-3 max-h-[36rem] max-w-full rounded-xl border border-border" />
            ))}
            <div role="radiogroup" aria-label={`${q.number}-savol javobi`} className={`mt-4 grid gap-2 ${q.options.every((o) => !o.text) ? "grid-cols-4" : ""}`}>
              {OPTION_KEYS.map((k) => {
                const o = q.options.find((x) => x.key === k);
                const on = answers[q.id] === k;
                return (
                  <button
                    key={k}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    aria-label={`${q.number}-savol, ${k} variant`}
                    onClick={() => setAnswers((p) => ({ ...p, [q.id]: k }))}
                    className={`flex items-center gap-3 rounded-2xl border-2 px-3 py-2.5 text-left font-semibold transition ${
                      on ? "border-primary bg-primary-soft" : "border-border bg-card hover:border-ring"
                    }`}
                  >
                    <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-xl text-sm font-black ${on ? "bg-primary text-primary-foreground" : "bg-secondary text-secondary-foreground"}`}>
                      {k}
                    </span>
                    {o?.text && <span className="min-w-0 break-words">{o.text}</span>}
                  </button>
                );
              })}
            </div>
          </section>
        ))}
      </div>

      <div className="card-soft mt-4 p-5 text-center">
        <p className="font-bold text-muted-foreground">
          Belgilangan javoblar: <span className="text-foreground">{done}</span> / {a.questions.length}
        </p>
        {!confirm ? (
          <button type="button" className="btn-primary mt-3 w-full sm:w-auto" onClick={() => setConfirm(true)}>
            <Send className="h-5 w-5" /> Testni yakunlash
          </button>
        ) : (
          <div className="mt-3 flex flex-wrap justify-center gap-2">
            <button type="button" className="btn-primary" disabled={sending} onClick={() => void submit()}>
              Ha, yakunlayman
            </button>
            <button type="button" className="btn-ghost" disabled={sending} onClick={() => setConfirm(false)}>
              Yo‘q, davom etaman
            </button>
          </div>
        )}
      </div>
    </>
  );
}

function Result({ a }: { a: Extract<Attempt, { state: "done" }> }) {
  const pct = percent(a.score, a.max);
  return (
    <div className="card-soft overflow-hidden">
      <div className="bg-linear-to-br from-primary to-navy px-6 py-10 text-center text-primary-foreground">
        <Trophy className="mx-auto h-14 w-14 text-gold" />
        <p className="mt-2 text-sm font-bold opacity-90">{a.testTitle}</p>
        <p className="mt-3 text-6xl font-black" data-testid="score">
          {a.score} <span className="text-3xl opacity-80">/ {a.max}</span>
        </p>
        <p className="mt-1 text-xl font-extrabold text-gold">{pct}%</p>
      </div>
      <div className="p-6">
        <div className="flex flex-wrap justify-center gap-3 text-base font-extrabold">
          <span className="rounded-xl bg-success-soft px-3.5 py-1.5 text-success">
            To‘g‘ri: {a.correctCount} ta
          </span>
          <span className="rounded-xl bg-destructive/10 px-3.5 py-1.5 text-destructive">
            Noto‘g‘ri: {Math.max(0, a.total - a.correctCount)} ta
          </span>
        </div>
        <div className="mt-4 flex flex-wrap justify-center gap-2">
          {a.marks.map((m) => (
            <span
              key={m.number}
              className={`flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-sm font-extrabold ${m.ok ? "bg-success-soft text-success" : "bg-destructive/10 text-destructive"}`}
            >
              {m.ok ? <CheckCircle2 className="h-4 w-4" /> : <XCircle className="h-4 w-4" />} {m.number}
            </span>
          ))}
        </div>
        <p className="mt-4 text-center text-sm font-semibold text-muted-foreground">Natijangiz ustozingizga yuborildi.</p>
        <div className="mt-5 text-center">
          <Link to="/" className="btn-primary">
            <Home className="h-5 w-5" /> Bosh sahifa
          </Link>
        </div>
      </div>
    </div>
  );
}

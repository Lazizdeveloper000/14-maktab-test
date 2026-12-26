import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { ChevronDown, FileDown, ImagePlus, LogOut, Pencil, Plus, Printer, Save, Send, Trash2 } from "lucide-react";
import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { toast } from "sonner";

import { Brand } from "@/components/brand";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  formatTashkent,
  fromTashkentInput,
  GRADES,
  LEVEL_NAMES,
  OPTION_KEYS,
  parseQuestionsText,
  percent,
  toTashkentInput,
  type Level,
} from "@/lib/exam-logic";
import { downloadQaydnomaPdf, printQaydnomaHtml, type QaydnomaMeta } from "@/lib/qaydnoma-pdf";
import {
  panelDeleteQuestion,
  panelDeleteResult,
  panelDeleteTest,
  panelImport,
  panelOverview,
  panelQaydnoma,
  panelResults,
  panelSaveBotToken,
  panelSaveChatIds,
  panelSaveKey,
  panelSaveQuestion,
  panelSaveTest,
  panelTestTelegram,
  panelUploadImage,
} from "@/lib/teacher.functions";

export const Route = createFileRoute("/ustoz")({
  head: () => ({
    meta: [
      { title: "Ustoz paneli — 14-Maktab" },
      { name: "description", content: "Testlar vaqti, savollar va natijalarni boshqarish paneli." },
      { name: "robots", content: "noindex" },
      { property: "og:title", content: "Ustoz paneli — 14-Maktab" },
      { property: "og:description", content: "Testlar vaqti, savollar va natijalarni boshqarish paneli." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Panel,
});

const PW_KEY = "m14_panel_pw";
type Res<T> = { data: T; error: null } | { data: null; error: string };
type Overview = NonNullable<Awaited<ReturnType<typeof panelOverview>>["data"]>;
type PTest = Overview["tests"][number];
type PQuestion = PTest["questions"][number];

const ERRORS: Record<string, string> = {
  UNAUTHORIZED: "Parol noto‘g‘ri",
  PAROL_YOQ: "Panel paroli hali o‘rnatilmagan",
};

function Panel() {
  const [pw, setPw] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    setPw(sessionStorage.getItem(PW_KEY));
    setReady(true);
  }, []);
  const logout = () => {
    sessionStorage.removeItem(PW_KEY);
    setPw(null);
  };

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-4 sm:py-6">
      <header className="card-soft mb-4 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-3">
        <Brand />
        {pw && (
          <button type="button" className="btn-ghost" onClick={logout}>
            <LogOut className="h-4 w-4" /> Chiqish
          </button>
        )}
      </header>
      {!ready ? null : pw ? (
        <Dashboard pw={pw} onLogout={logout} />
      ) : (
        <Login
          onLogin={(p) => {
            sessionStorage.setItem(PW_KEY, p);
            setPw(p);
          }}
        />
      )}
    </div>
  );
}

function Login({ onLogin }: { onLogin: (pw: string) => void }) {
  const check = useServerFn(panelOverview);
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const r = await check({ data: { pw: value } });
      if (r.error !== null) toast.error(ERRORS[r.error] ?? r.error);
      else onLogin(value);
    } catch {
      toast.error("Kirib bo‘lmadi. Qayta urinib ko‘ring.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <form onSubmit={submit} className="card-soft mx-auto mt-10 grid max-w-sm gap-4 p-6">
      <div>
        <h1 className="text-2xl font-black">Ustoz paneli</h1>
        <p className="text-sm font-semibold text-muted-foreground">Kirish uchun panel parolini yozing.</p>
      </div>
      <label className="grid gap-1 text-sm font-bold">
        Parol
        <input type="password" className="field" value={value} onChange={(e) => setValue(e.target.value)} autoFocus />
      </label>
      <button type="submit" className="btn-primary" disabled={busy || !value}>
        Kirish
      </button>
    </form>
  );
}

/** Wraps a panel call: adds the password, shows problems, and refreshes the lists afterwards. */
function useRun(pw: string, onLogout: () => void) {
  const qc = useQueryClient();
  return async <T,>(call: () => Promise<Res<T>>, okText?: string): Promise<T | null> => {
    try {
      const r = await call();
      if (r.error !== null) {
        toast.error(ERRORS[r.error] ?? r.error);
        if (r.error === "UNAUTHORIZED") onLogout();
        return null;
      }
      if (okText) toast.success(okText);
      await qc.invalidateQueries({ queryKey: ["panel", pw] });
      return r.data ?? (true as T);
    } catch {
      toast.error("Saqlab bo‘lmadi. Ma’lumotlarni tekshirib, qayta urinib ko‘ring.");
      return null;
    }
  };
}

const TABS = ["Testlar", "Natijalar", "Telegram", "Yo‘riqnoma"] as const;

function Dashboard({ pw, onLogout }: { pw: string; onLogout: () => void }) {
  const overview = useServerFn(panelOverview);
  const [tab, setTab] = useState<(typeof TABS)[number]>("Testlar");
  const q = useQuery({
    queryKey: ["panel", pw, "overview"],
    queryFn: async () => {
      const r = await overview({ data: { pw } });
      if (r.error !== null) {
        if (r.error === "UNAUTHORIZED") onLogout();
        throw new Error(r.error);
      }
      return r.data;
    },
  });

  return (
    <>
      <nav className="mb-4 flex flex-wrap gap-2">
        {TABS.map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            aria-pressed={tab === t}
            className={`rounded-full px-5 py-2 font-extrabold ${tab === t ? "bg-primary text-primary-foreground shadow-(--shadow-glow)" : "bg-card text-secondary-foreground"}`}
          >
            {t}
          </button>
        ))}
      </nav>
      {q.isPending && <div className="card-soft h-40 animate-pulse" />}
      {q.isError && <p className="card-soft p-6 font-bold">Ma’lumotlarni yuklab bo‘lmadi.</p>}
      {q.data && q.data.storageMode === "local" && typeof window !== "undefined" && !/^(localhost|127\.0\.0\.1)$/.test(window.location.hostname) && (
        <div className="mb-4 rounded-2xl border border-destructive/30 bg-destructive/10 p-4 text-sm font-bold text-destructive">
          Diqqat: Sayt hozir vaqtinchalik xotira rejimida ishlayapti — Vercel muhitida Supabase ulanmagan
          {q.data.dbError ? ` (${q.data.dbError})` : " (SUPABASE_SERVICE_ROLE_KEY tekshiring)"}. Doimiy saqlash uchun Vercel Environment Variables ga to‘g‘ri SUPABASE_URL va SUPABASE_SERVICE_ROLE_KEY kiriting.
        </div>
      )}
      {q.data && tab === "Testlar" && <Tests data={q.data} pw={pw} onLogout={onLogout} />}
      {q.data && tab === "Natijalar" && <Results tests={q.data.tests} pw={pw} onLogout={onLogout} />}
      {q.data && tab === "Telegram" && <Telegram data={q.data} pw={pw} onLogout={onLogout} />}
      {tab === "Yo‘riqnoma" && <Guide />}
    </>
  );
}

function Field({ label, children, className = "" }: { label: string; children: ReactNode; className?: string }) {
  return (
    <label className={`grid gap-1 text-sm font-bold ${className}`}>
      {label}
      {children}
    </label>
  );
}

const blankTest = (grade: number) => ({
  grade,
  subject: "Informatika",
  kind: "CHSB" as "BSB" | "CHSB",
  variant: "original" as "demo" | "original",
  title: `${grade}-sinf Informatika — CHSB`,
  durationMinutes: 40,
  maxScore: 40 as number | null,
  alwaysOpen: false,
  opensAt: null as string | null,
  closesAt: null as string | null,
  accessCode: "",
});

const STATUS: Record<string, string> = {
  open: "Ochiq",
  upcoming: "Hali ochilmagan",
  closed: "Yopilgan",
  unscheduled: "Vaqti belgilanmagan",
};

function Tests({ data, pw, onLogout }: { data: Overview; pw: string; onLogout: () => void }) {
  const [grade, setGrade] = useState(9);
  const [openId, setOpenId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const list = data.tests.filter((t) => t.grade === grade);
  return (
    <div className="grid gap-4">
      <div className="card-soft flex flex-wrap items-center gap-2 p-4">
        {GRADES.map((g) => (
          <button
            key={g}
            type="button"
            onClick={() => setGrade(g)}
            aria-pressed={g === grade}
            className={`rounded-full px-4 py-1.5 text-sm font-extrabold ${g === grade ? "bg-navy text-navy-foreground" : "bg-secondary text-secondary-foreground"}`}
          >
            {g}-sinf
          </button>
        ))}
        <button type="button" className="btn-primary ml-auto py-2 text-sm" onClick={() => setAdding((v) => !v)}>
          <Plus className="h-4 w-4" /> Yangi test
        </button>
      </div>
      {adding && (
        <div className="card-soft p-5">
          <h3 className="mb-3 text-lg font-black">Yangi test</h3>
          <TestForm pw={pw} onLogout={onLogout} initial={blankTest(grade)} onDone={() => setAdding(false)} />
        </div>
      )}
      {list.length === 0 && <p className="card-soft p-6 text-center font-bold text-muted-foreground">Bu sinf uchun test yo‘q.</p>}
      {list.map((t) => {
        const missing = t.questions.filter((q) => !q.correct).length;
        const open = openId === t.id;
        return (
          <div key={t.id} className="card-soft overflow-hidden" data-testid="panel-test">
            <button type="button" onClick={() => setOpenId(open ? null : t.id)} className="grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-3 p-4 text-left">
              <span className="min-w-0">
                <span className="block truncate text-lg font-black">{t.title}</span>
                <span className="mt-1 flex flex-wrap gap-1.5 text-xs font-extrabold">
                  <span className={`rounded-full px-2.5 py-0.5 ${t.status === "open" ? "bg-success-soft text-success" : "bg-muted text-muted-foreground"}`}>
                    {t.alwaysOpen ? "Doim ochiq" : STATUS[t.status]}
                  </span>
                  <span className="rounded-full bg-secondary px-2.5 py-0.5">{t.questions.length} ta savol</span>
                  {t.maxScore && <span className="rounded-full bg-primary-soft px-2.5 py-0.5 text-primary">Max: {t.maxScore} ball</span>}
                  {missing > 0 && <span className="rounded-full bg-destructive/10 px-2.5 py-0.5 text-destructive">Javoblar kaliti: {missing} ta yetishmaydi</span>}
                  {t.accessCode && <span className="rounded-full bg-gold/30 px-2.5 py-0.5 text-gold-foreground">Kod: {t.accessCode}</span>}
                </span>
              </span>
              <ChevronDown className={`h-5 w-5 transition ${open ? "rotate-180" : ""}`} />
            </button>
            {open && (
              <div className="grid gap-6 border-t border-border p-4 sm:p-5">
                <section>
                  <h4 className="mb-3 text-base font-black">1. Vaqt va kirish kodi</h4>
                  <TestForm pw={pw} onLogout={onLogout} initial={t} />
                </section>
                <AnswerKey test={t} pw={pw} onLogout={onLogout} />
                <Questions test={t} pw={pw} onLogout={onLogout} />
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

function TestForm(props: { pw: string; onLogout: () => void; initial: Omit<ReturnType<typeof blankTest>, "kind" | "variant"> & { kind: string; variant: string; id?: string }; onDone?: () => void }) {
  const { pw, onLogout, initial, onDone } = props;
  const run = useRun(pw, onLogout);
  const saveFn = useServerFn(panelSaveTest);
  const delFn = useServerFn(panelDeleteTest);
  const [f, setF] = useState({
    title: initial.title,
    grade: initial.grade,
    kind: initial.kind as "BSB" | "CHSB",
    variant: initial.variant as "demo" | "original",
    durationMinutes: initial.durationMinutes,
    maxScore: initial.maxScore !== null && initial.maxScore !== undefined ? String(initial.maxScore) : "",
    alwaysOpen: initial.alwaysOpen,
    opens: toTashkentInput(initial.opensAt),
    closes: toTashkentInput(initial.closesAt),
    accessCode: initial.accessCode,
  });
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((p) => ({ ...p, [k]: v }));

  const save = async (over: Partial<typeof f> = {}, okText = "Saqlandi") => {
    const v = { ...f, ...over };
    setF(v);
    const parsedMax = v.maxScore.trim() ? Number(v.maxScore) : null;
    if (parsedMax !== null && (!Number.isFinite(parsedMax) || parsedMax < 1 || parsedMax > 1000)) {
      toast.error("Maksimal ball 1 dan 1000 gacha bo‘lishi kerak");
      return;
    }
    setBusy(true);
    const r = await run(
      () =>
        saveFn({
          data: {
            pw,
            test: {
              ...(initial.id ? { id: initial.id } : {}),
              grade: v.grade,
              subject: initial.subject,
              kind: v.kind,
              variant: v.variant,
              title: v.title,
              durationMinutes: v.durationMinutes,
              maxScore: parsedMax,
              alwaysOpen: v.alwaysOpen,
              opensAt: fromTashkentInput(v.opens),
              closesAt: fromTashkentInput(v.closes),
              accessCode: v.accessCode,
            },
          },
        }),
      okText,
    );
    setBusy(false);
    if (r) onDone?.();
  };

  const openNow = () => {
    const now = Date.now();
    void save(
      {
        alwaysOpen: false,
        opens: toTashkentInput(new Date(now).toISOString()),
        closes: toTashkentInput(new Date(now + (f.durationMinutes + 20) * 60000).toISOString()),
      },
      "Test hozir ochildi",
    );
  };
  const closeNow = () => void save({ alwaysOpen: false, closes: toTashkentInput(new Date().toISOString()) }, "Test yopildi");

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
      className="grid gap-3"
    >
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Field label="Test nomi" className="sm:col-span-2">
          <input className="field" value={f.title} onChange={(e) => set("title", e.target.value)} maxLength={120} />
        </Field>
        <Field label="Sinf">
          <select className="field" value={f.grade} onChange={(e) => set("grade", Number(e.target.value))}>
            {GRADES.map((g) => (
              <option key={g} value={g}>
                {g}-sinf
              </option>
            ))}
          </select>
        </Field>
        <Field label="Davomiyligi (daqiqa)">
          <input type="number" min={1} max={300} className="field" value={f.durationMinutes} onChange={(e) => set("durationMinutes", Number(e.target.value))} />
        </Field>
        <Field label="Turi">
          <select
            className="field"
            value={f.kind}
            onChange={(e) => {
              const nextKind = e.target.value as "BSB" | "CHSB";
              setF((p) => ({
                ...p,
                kind: nextKind,
                ...(!initial.id && (p.maxScore === "" || p.maxScore === "40" || p.maxScore === "50")
                  ? { maxScore: nextKind === "BSB" ? "50" : "40" }
                  : {}),
              }));
            }}
          >
            <option value="BSB">BSB</option>
            <option value="CHSB">CHSB</option>
          </select>
        </Field>
        <Field label="Maksimal ball (masalan: BSB 50)">
          <input
            type="number"
            min={1}
            max={1000}
            step="any"
            className="field"
            value={f.maxScore}
            onChange={(e) => set("maxScore", e.target.value)}
            placeholder="Avtomatik (savollar yig‘indisi)"
          />
        </Field>
        <Field label="Ko‘rinishi" className="sm:col-span-2">
          <select className="field" value={f.variant} onChange={(e) => set("variant", e.target.value as "demo" | "original")}>
            <option value="original">Asosiy test (1 marta topshiriladi)</option>
            <option value="demo">Demo — mashq (qayta yechsa bo‘ladi)</option>
          </select>
        </Field>
        <Field label="Ochilish vaqti">
          <input type="datetime-local" className="field" value={f.opens} disabled={f.alwaysOpen} onChange={(e) => set("opens", e.target.value)} />
        </Field>
        <Field label="Yopilish vaqti">
          <input type="datetime-local" className="field" value={f.closes} disabled={f.alwaysOpen} onChange={(e) => set("closes", e.target.value)} />
        </Field>
        <Field label="Kirish kodi (bo‘sh bo‘lsa so‘ralmaydi)" className="sm:col-span-2">
          <input className="field" value={f.accessCode} onChange={(e) => set("accessCode", e.target.value)} maxLength={40} placeholder="masalan: INF9" />
        </Field>
        <label className="flex items-center gap-2 self-end pb-2 text-sm font-bold sm:col-span-2">
          <input type="checkbox" className="h-5 w-5 accent-primary" checked={f.alwaysOpen} onChange={(e) => set("alwaysOpen", e.target.checked)} />
          Doim ochiq tursin (vaqtga qaramaydi)
        </label>
      </div>
      <p className="text-xs font-semibold text-muted-foreground">Vaqtlar O‘zbekiston vaqti bilan kiritiladi.</p>
      <div className="flex flex-wrap gap-2">
        <button type="submit" className="btn-primary py-2 text-sm" disabled={busy}>
          <Save className="h-4 w-4" /> Saqlash
        </button>
        {initial.id && (
          <>
            <button type="button" className="btn-ghost" disabled={busy} onClick={openNow}>
              Hozir ochish
            </button>
            <button type="button" className="btn-ghost" disabled={busy} onClick={closeNow}>
              Hozir yopish
            </button>
            <button
              type="button"
              className="btn-ghost ml-auto text-destructive"
              disabled={busy}
              onClick={() => {
                if (window.confirm("Bu test, uning savollari va natijalari butunlay o‘chiriladi. Davom etasizmi?")) {
                  void run(() => delFn({ data: { pw, id: initial.id ?? "" } }), "Test o‘chirildi");
                }
              }}
            >
              <Trash2 className="h-4 w-4" /> Testni o‘chirish
            </button>
          </>
        )}
      </div>
    </form>
  );
}

function AnswerKey({ test, pw, onLogout }: { test: PTest; pw: string; onLogout: () => void }) {
  const run = useRun(pw, onLogout);
  const saveFn = useServerFn(panelSaveKey);
  const initial = useMemo(() => test.questions.map((q) => q.correct || "-").join(""), [test.questions]);
  const [key, setKey] = useState(initial);
  useEffect(() => setKey(initial), [initial]);
  const n = test.questions.length;
  const clean = (s: string) => s.toUpperCase().replace(/[^ABCD-]/g, "").slice(0, n);
  const filled = key.replace(/-/g, "").length;

  const save = () => {
    const map: Record<string, "" | "A" | "B" | "C" | "D"> = {};
    test.questions.forEach((q, i) => {
      const c = key[i] ?? "-";
      map[q.id] = c === "-" ? "" : (c as "A" | "B" | "C" | "D");
    });
    void run(() => saveFn({ data: { pw, testId: test.id, key: map } }), "Javoblar kaliti saqlandi");
  };

  if (n === 0) return null;
  return (
    <section>
      <h4 className="text-base font-black">2. Javoblar kaliti</h4>
      <p className="mb-2 text-sm font-semibold text-muted-foreground">
        To‘g‘ri javob harflarini ketma-ket yozing (1-savoldan boshlab) yoki pastdagi katakchalarni bosing. Kalit to‘liq bo‘lmaguncha o‘quvchilar testni boshlay olmaydi.
      </p>
      <input
        className="field font-mono text-lg tracking-[0.35em]"
        value={key}
        onChange={(e) => setKey(clean(e.target.value))}
        aria-label="Javoblar kaliti"
        placeholder={"ABCD".repeat(4).slice(0, n)}
      />
      <div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-5">
        {test.questions.map((q, i) => (
          <div key={q.id} className="rounded-xl border border-border p-1.5">
            <p className="mb-1 text-center text-xs font-extrabold text-muted-foreground">{q.number}</p>
            <div className="grid grid-cols-4 gap-1">
              {OPTION_KEYS.map((k) => (
                <button
                  key={k}
                  type="button"
                  aria-label={`${q.number}-savol javobi ${k}`}
                  aria-pressed={key[i] === k}
                  onClick={() => setKey((p) => (p.padEnd(n, "-").slice(0, i) + k + p.padEnd(n, "-").slice(i + 1)))}
                  className={`rounded-md py-1 text-xs font-black ${key[i] === k ? "bg-success text-primary-foreground" : "bg-secondary"}`}
                >
                  {k}
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
      <div className="mt-3 flex items-center gap-3">
        <button type="button" className="btn-primary py-2 text-sm" onClick={save}>
          <Save className="h-4 w-4" /> Kalitni saqlash
        </button>
        <span className="text-sm font-bold text-muted-foreground">
          {filled} / {n} ta kiritildi
        </span>
      </div>
    </section>
  );
}

const SAMPLE = `1. (B) O‘zbekiston poytaxti qaysi shahar?
A) Buxoro
B) Samarqand
*C) Toshkent
D) Xiva

2. (Q) 2 + 2 * 2 nechaga teng?
A) 8  B) 6  C) 4  D) 2
Javob: B`;

function Questions({ test, pw, onLogout }: { test: PTest; pw: string; onLogout: () => void }) {
  const run = useRun(pw, onLogout);
  const delFn = useServerFn(panelDeleteQuestion);
  const importFn = useServerFn(panelImport);
  const [editing, setEditing] = useState<string | null>(null);
  const [paste, setPaste] = useState(false);
  const [text, setText] = useState("");
  const [replace, setReplace] = useState(false);
  const parsed = useMemo(() => parseQuestionsText(text), [text]);
  const nextNumber = Math.max(0, ...test.questions.map((q) => q.number)) + 1;

  return (
    <section>
      <h4 className="text-base font-black">3. Savollar</h4>
      <div className="mt-2 grid gap-2">
        {test.questions.map((q) =>
          editing === q.id ? (
            <QuestionForm key={q.id} pw={pw} onLogout={onLogout} testId={test.id} initial={q} onDone={() => setEditing(null)} />
          ) : (
            <div key={q.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 rounded-xl border border-border px-3 py-2">
              <p className="min-w-0 truncate text-sm font-semibold">
                <span className="font-black">{q.number}.</span> <span className="text-muted-foreground">({q.level})</span>{" "}
                {q.text || (q.images.length ? "Rasmli savol" : "—")}
              </p>
              <div className="flex items-center gap-1">
                <span className={`grid h-7 w-7 place-items-center rounded-lg text-xs font-black ${q.correct ? "bg-success-soft text-success" : "bg-destructive/10 text-destructive"}`}>
                  {q.correct || "?"}
                </span>
                <button type="button" className="btn-ghost px-2 py-1.5" aria-label={`${q.number}-savolni tahrirlash`} onClick={() => setEditing(q.id)}>
                  <Pencil className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  className="btn-ghost px-2 py-1.5 text-destructive"
                  aria-label={`${q.number}-savolni o‘chirish`}
                  onClick={() => {
                    if (window.confirm(`${q.number}-savol o‘chirilsinmi?`)) void run(() => delFn({ data: { pw, id: q.id } }), "Savol o‘chirildi");
                  }}
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          ),
        )}
      </div>

      {editing === "new" ? (
        <div className="mt-3">
          <QuestionForm
            pw={pw}
            onLogout={onLogout}
            testId={test.id}
            initial={{ number: nextNumber, level: "Q", text: "", options: OPTION_KEYS.map((key) => ({ key, text: "" })), images: [], correct: "" }}
            onDone={() => setEditing(null)}
          />
        </div>
      ) : (
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" className="btn-ghost" onClick={() => setEditing("new")}>
            <Plus className="h-4 w-4" /> Bitta savol qo‘shish
          </button>
          <button type="button" className="btn-ghost" onClick={() => setPaste((v) => !v)}>
            <Plus className="h-4 w-4" /> Ko‘p savolni matndan qo‘shish
          </button>
        </div>
      )}

      {paste && (
        <div className="mt-3 rounded-2xl border border-border p-3">
          <p className="text-sm font-semibold text-muted-foreground">
            Savollarni Word yoki PDF dan nusxalab shu yerga tashlang. To‘g‘ri javob oldiga <b>*</b> qo‘ying yoki savol ostiga <b>Javob: B</b> deb yozing. Daraja: (B), (Q) yoki (M).
          </p>
          <textarea className="field mt-2 min-h-56 font-mono text-sm" value={text} onChange={(e) => setText(e.target.value)} placeholder={SAMPLE} aria-label="Savollar matni" />
          <label className="mt-2 flex items-center gap-2 text-sm font-bold">
            <input type="checkbox" className="h-5 w-5 accent-primary" checked={replace} onChange={(e) => setReplace(e.target.checked)} />
            Eski savollarni o‘chirib, o‘rniga shularni qo‘yish
          </label>
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <button
              type="button"
              className="btn-primary py-2 text-sm"
              disabled={parsed.length === 0}
              onClick={async () => {
                const r = await run(() => importFn({ data: { pw, testId: test.id, replace, items: parsed.map((p) => ({ ...p, options: p.options as { key: "A" | "B" | "C" | "D"; text: string }[] })) } }), `${parsed.length} ta savol qo‘shildi`);
                if (r) {
                  setText("");
                  setPaste(false);
                }
              }}
            >
              <Save className="h-4 w-4" /> {parsed.length} ta savolni qo‘shish
            </button>
            <span className="text-sm font-bold text-muted-foreground">
              Topildi: {parsed.length} ta savol, {parsed.filter((p) => p.correct).length} tasida javob belgilangan
            </span>
          </div>
        </div>
      )}
    </section>
  );
}

function QuestionForm(props: { pw: string; onLogout: () => void; testId: string; initial: Omit<PQuestion, "id" | "points"> & { id?: string }; onDone: () => void }) {
  const { pw, onLogout, testId, initial, onDone } = props;
  const run = useRun(pw, onLogout);
  const saveFn = useServerFn(panelSaveQuestion);
  const uploadFn = useServerFn(panelUploadImage);
  const [number, setNumber] = useState(initial.number);
  const [level, setLevel] = useState<Level>((initial.level as Level) ?? "Q");
  const [text, setText] = useState(initial.text);
  const [options, setOptions] = useState(OPTION_KEYS.map((k) => initial.options.find((o) => o.key === k)?.text ?? ""));
  const [images, setImages] = useState(initial.images);
  const [correct, setCorrect] = useState(initial.correct);
  const [busy, setBusy] = useState(false);

  const upload = async (file: File) => {
    if (file.size > 3 * 1024 * 1024) {
      toast.error("Rasm 3 MB dan kichik bo‘lishi kerak");
      return;
    }
    setBusy(true);
    const base64 = await new Promise<string>((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(String(r.result).split(",")[1] ?? "");
      r.onerror = () => reject(new Error("read"));
      r.readAsDataURL(file);
    }).catch(() => "");
    const res = base64 ? await run(() => uploadFn({ data: { pw, contentType: file.type, base64 } })) : null;
    if (res) setImages((p) => [...p, res.url]);
    setBusy(false);
  };

  const save = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const r = await run(
      () =>
        saveFn({
          data: {
            pw,
            question: {
              ...(initial.id ? { id: initial.id } : {}),
              testId,
              number,
              level,
              text,
              options: OPTION_KEYS.map((key, i) => ({ key, text: options[i] ?? "" })),
              images,
              correct: correct as "" | "A" | "B" | "C" | "D",
            },
          },
        }),
      "Savol saqlandi",
    );
    setBusy(false);
    if (r) onDone();
  };

  return (
    <form onSubmit={save} className="grid gap-3 rounded-2xl border-2 border-primary bg-primary-soft/40 p-3">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Field label="Savol raqami">
          <input type="number" min={1} className="field" value={number} onChange={(e) => setNumber(Number(e.target.value))} />
        </Field>
        <Field label="Daraja (ball)" className="sm:col-span-2">
          <select className="field" value={level} onChange={(e) => setLevel(e.target.value as Level)}>
            <option value="B">(B) {LEVEL_NAMES.B} — 2 ball</option>
            <option value="Q">(Q) {LEVEL_NAMES.Q} — 2,4 ball</option>
            <option value="M">(M) {LEVEL_NAMES.M} — 5 ball</option>
          </select>
        </Field>
      </div>
      <Field label="Savol matni">
        <textarea className="field min-h-24" value={text} onChange={(e) => setText(e.target.value)} />
      </Field>
      <div className="grid gap-2">
        <p className="text-sm font-bold">Variantlar (to‘g‘ri javobni doiracha bilan belgilang)</p>
        {OPTION_KEYS.map((k, i) => (
          <div key={k} className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-2">
            <label className="flex items-center gap-1.5 text-sm font-black">
              <input type="radio" name={`correct-${initial.id ?? "new"}`} className="h-5 w-5 accent-success" checked={correct === k} onChange={() => setCorrect(k)} aria-label={`${k} to‘g‘ri javob`} />
              {k})
            </label>
            <input className="field" value={options[i] ?? ""} onChange={(e) => setOptions((p) => p.map((x, j) => (j === i ? e.target.value : x)))} aria-label={`${k} variant matni`} />
          </div>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {images.map((src) => (
          <span key={src} className="relative">
            <img src={src} alt="Savol rasmi" className="h-20 rounded-lg border border-border bg-card" />
            <button type="button" aria-label="Rasmni olib tashlash" onClick={() => setImages((p) => p.filter((x) => x !== src))} className="absolute -top-2 -right-2 grid h-6 w-6 place-items-center rounded-full bg-destructive text-destructive-foreground">
              <Trash2 className="h-3 w-3" />
            </button>
          </span>
        ))}
        <label className="btn-ghost cursor-pointer">
          <ImagePlus className="h-4 w-4" /> Rasm qo‘shish
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void upload(f);
              e.target.value = "";
            }}
          />
        </label>
      </div>
      <div className="flex gap-2">
        <button type="submit" className="btn-primary py-2 text-sm" disabled={busy}>
          <Save className="h-4 w-4" /> Savolni saqlash
        </button>
        <button type="button" className="btn-ghost" onClick={onDone}>
          Bekor qilish
        </button>
      </div>
    </form>
  );
}

const META_KEY = "m14_qaydnoma_meta";
type QaydnomaReportData = NonNullable<Awaited<ReturnType<typeof panelQaydnoma>>["data"]>;

function sortClassNames(list: string[]): string[] {
  return [...list].sort((a, b) => {
    const ma = a.match(/^(\d+)(.*)$/);
    const mb = b.match(/^(\d+)(.*)$/);
    if (ma && mb) {
      const na = Number(ma[1]);
      const nb = Number(mb[1]);
      if (na !== nb) return na - nb;
      return ma[2]!.localeCompare(mb[2]!);
    }
    return a.localeCompare(b);
  });
}

function Results({ tests, pw, onLogout }: { tests: PTest[]; pw: string; onLogout: () => void }) {
  const run = useRun(pw, onLogout);
  const listFn = useServerFn(panelResults);
  const delFn = useServerFn(panelDeleteResult);
  const qaydnomaFn = useServerFn(panelQaydnoma);
  const [testId, setTestId] = useState("");
  const [classFilter, setClassFilter] = useState("");
  const [report, setReport] = useState<QaydnomaReportData | null>(null);
  const [pdfBusy, setPdfBusy] = useState(false);
  const [meta, setMeta] = useState<QaydnomaMeta>({
    schoolName: "Xovos tumani 14-umumta'lim maktabi",
    classLabel: "",
    subjectName: "informatika va AT",
    termLabel: "1-Chorak CHSB-1",
    groupLabel: "1-GURUH",
    teacherName: "D.To'rayev",
    oibdoName: "B.Alimov",
    metodName: "D.To'rayev",
  });

  useEffect(() => {
    try {
      const raw = localStorage.getItem(META_KEY);
      if (raw) {
        const saved = JSON.parse(raw) as Partial<QaydnomaMeta>;
        setMeta((p) => ({ ...p, ...saved }));
      }
    } catch {
      /* ignore broken saved meta */
    }
  }, []);

  const updateMeta = <K extends keyof QaydnomaMeta>(k: K, v: QaydnomaMeta[K]) => {
    setMeta((p) => {
      const next = { ...p, [k]: v };
      try {
        localStorage.setItem(META_KEY, JSON.stringify({
          schoolName: next.schoolName,
          groupLabel: next.groupLabel,
          teacherName: next.teacherName,
          oibdoName: next.oibdoName,
          metodName: next.metodName,
        }));
      } catch {
        /* ignore storage quota */
      }
      return next;
    });
  };

  const q = useQuery({
    queryKey: ["panel", pw, "results", testId],
    queryFn: async () => {
      const r = await listFn({ data: { pw, testId: testId || null } });
      if (r.error !== null) throw new Error(r.error);
      return r.data;
    },
    refetchInterval: 20_000,
  });

  const classes = useMemo(() => {
    const s = new Set<string>();
    for (const r of q.data ?? []) {
      const c = r.className.trim();
      if (c) s.add(c);
    }
    return sortClassNames([...s]);
  }, [q.data]);

  const filtered = useMemo(() => {
    const list = q.data ?? [];
    if (!classFilter) return list;
    return list.filter((r) => r.className.trim().toLowerCase() === classFilter.toLowerCase());
  }, [q.data, classFilter]);

  const openQaydnoma = async () => {
    let targetTestId = testId;
    if (!targetTestId) {
      if (tests.length === 1 && tests[0]) {
        targetTestId = tests[0].id;
        setTestId(targetTestId);
      } else {
        toast.error("Qaydnoma chiqarish uchun avval yuqoridan testni tanlang");
        return;
      }
    }
    setPdfBusy(true);
    const data = await run(() => qaydnomaFn({ data: { pw, testId: targetTestId, className: classFilter || null } }));
    setPdfBusy(false);
    if (!data) return;
    if (data.rows.length === 0) {
      toast.error("Tanlangan test va sinf bo‘yicha natijalar topilmadi");
      return;
    }
    setMeta((p) => ({
      ...p,
      classLabel: classFilter || data.className,
      subjectName: data.subject || p.subjectName,
      termLabel: data.testTitle || `${data.kind}`,
    }));
    setReport(data);
  };

  return (
    <div className="card-soft p-4 sm:p-5">
      <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(140px,200px)_auto] sm:items-end">
        <Field label="Test">
          <select className="field" value={testId} onChange={(e) => setTestId(e.target.value)}>
            <option value="">Barcha testlar</option>
            {tests.map((t) => (
              <option key={t.id} value={t.id}>
                {t.title}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Sinf">
          <select className="field" value={classFilter} onChange={(e) => setClassFilter(e.target.value)}>
            <option value="">Barcha sinflar</option>
            {classes.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </Field>
        <button type="button" className="btn-primary py-2.5 text-sm" disabled={pdfBusy} onClick={() => void openQaydnoma()}>
          <FileDown className="h-4 w-4" /> PDF (Qaydnoma)
        </button>
      </div>
      <p className="mt-2 text-sm font-bold text-muted-foreground">Jami: {filtered.length} ta natija</p>
      <div className="mt-4 overflow-x-auto">
        <table className="w-full min-w-[640px] text-left text-sm">
          <thead>
            <tr className="border-b border-border text-xs text-muted-foreground uppercase">
              <th className="py-2 pr-3">O‘quvchi</th>
              <th className="py-2 pr-3">Sinf</th>
              <th className="py-2 pr-3">Test</th>
              <th className="py-2 pr-3">Ball</th>
              <th className="py-2 pr-3">To‘g‘ri</th>
              <th className="py-2 pr-3">Vaqt</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {filtered.map((r) => (
              <tr key={r.id} className="border-b border-border/60 font-semibold">
                <td className="py-2 pr-3 font-extrabold">{r.name}</td>
                <td className="py-2 pr-3">{r.className}</td>
                <td className="py-2 pr-3">{r.testTitle}</td>
                <td className="py-2 pr-3 whitespace-nowrap">
                  <span className="font-black">{r.score}</span> / {r.max} <span className="text-muted-foreground">({percent(r.score, r.max)}%)</span>
                </td>
                <td className="py-2 pr-3">
                  {r.correctCount}/{r.total}
                </td>
                <td className="py-2 pr-3 whitespace-nowrap">{formatTashkent(r.submittedAt)}</td>
                <td className="py-2 text-right">
                  <button
                    type="button"
                    className="btn-ghost px-2 py-1.5 text-destructive"
                    aria-label={`${r.name} natijasini o‘chirish`}
                    onClick={() => {
                      if (window.confirm(`${r.name} natijasi o‘chirilsinmi? Shundan keyin u testni qayta topshira oladi.`)) {
                        void run(() => delFn({ data: { pw, id: r.id } }), "Natija o‘chirildi");
                      }
                    }}
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {filtered.length === 0 && <p className="py-8 text-center font-bold text-muted-foreground">Hozircha natija yo‘q.</p>}
      </div>

      <Dialog open={!!report} onOpenChange={(o) => !o && setReport(null)}>
        <DialogContent className="max-h-[92vh] max-w-5xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Qaydnoma (PDF ko‘rinish)</DialogTitle>
            <DialogDescription>
              Ma’lumotlarni tekshiring va kerak bo‘lsa tahrirlab, PDF yuklab oling yoki chop eting.
            </DialogDescription>
          </DialogHeader>
          {report && (
            <div className="grid gap-4">
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                <Field label="Maktab nomi" className="sm:col-span-2">
                  <input className="field" value={meta.schoolName} onChange={(e) => updateMeta("schoolName", e.target.value)} />
                </Field>
                <Field label="Sinf">
                  <input className="field" value={meta.classLabel} onChange={(e) => updateMeta("classLabel", e.target.value)} />
                </Field>
                <Field label="Guruh (ixtiyoriy)">
                  <input className="field" value={meta.groupLabel} onChange={(e) => updateMeta("groupLabel", e.target.value)} placeholder="1-GURUH" />
                </Field>
                <Field label="Fan nomi">
                  <input className="field" value={meta.subjectName} onChange={(e) => updateMeta("subjectName", e.target.value)} />
                </Field>
                <Field label="Chorak / Test" className="sm:col-span-2">
                  <input className="field" value={meta.termLabel} onChange={(e) => updateMeta("termLabel", e.target.value)} />
                </Field>
                <Field label="Fan o‘qituvchisi">
                  <input className="field" value={meta.teacherName} onChange={(e) => updateMeta("teacherName", e.target.value)} />
                </Field>
                <Field label="O‘IBDO‘">
                  <input className="field" value={meta.oibdoName} onChange={(e) => updateMeta("oibdoName", e.target.value)} />
                </Field>
                <Field label="Metod birlashma rahbari">
                  <input className="field" value={meta.metodName} onChange={(e) => updateMeta("metodName", e.target.value)} />
                </Field>
              </div>

              <div className="overflow-x-auto rounded-xl border border-border bg-white p-2 text-xs text-black">
                <table className="w-full border-collapse text-center">
                  <thead>
                    <tr className="bg-gray-100 font-bold">
                      <th rowSpan={2} className="border border-black px-1 py-1">№</th>
                      <th rowSpan={2} className="border border-black px-2 py-1 text-left">O‘quvchining ismi familiyasi</th>
                      <th rowSpan={2} className="border border-black bg-yellow-400 px-1.5 py-1">JAMI</th>
                      {report.questions.map((qn) => (
                        <th key={qn.number} className="border border-black px-1 py-0.5">
                          {qn.number}-{qn.level}
                        </th>
                      ))}
                      <th rowSpan={2} className="border border-black px-1 py-1">Bilish<br />{report.levelMax.B}-ball</th>
                      <th rowSpan={2} className="border border-black px-1 py-1">Qo‘llash<br />{report.levelMax.Q}-ball</th>
                      <th rowSpan={2} className="border border-black px-1 py-1">Mulohaza<br />{report.levelMax.M}-ball</th>
                      <th rowSpan={2} className="border border-black px-1 py-1">Jami {report.maxScore} ball</th>
                    </tr>
                    <tr className="bg-gray-50 font-bold">
                      {report.questions.map((qn) => (
                        <th key={qn.number} className="border border-black px-1 py-0.5">{qn.points}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {report.rows.map((r) => (
                      <tr key={r.id}>
                        <td className="border border-black px-1 py-0.5">{r.index}</td>
                        <td className="border border-black px-2 py-0.5 text-left whitespace-nowrap">{r.fullName}</td>
                        <td className="border border-black bg-yellow-200 px-1.5 py-0.5 font-bold">{r.totalScore}</td>
                        {r.questionScores.map((s, i) => (
                          <td key={i} className="border border-black px-1 py-0.5">{s}</td>
                        ))}
                        <td className="border border-black px-1 py-0.5 font-bold">{r.levelScores.B}</td>
                        <td className="border border-black px-1 py-0.5 font-bold">{r.levelScores.Q}</td>
                        <td className="border border-black px-1 py-0.5 font-bold">{r.levelScores.M}</td>
                        <td className="border border-black px-1 py-0.5 font-bold">{r.totalScore}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex flex-wrap justify-end gap-2">
                <button
                  type="button"
                  className="btn-ghost"
                  onClick={() => {
                    try {
                      printQaydnomaHtml(report, meta);
                    } catch (e) {
                      toast.error(e instanceof Error ? e.message : "Chop etib bo‘lmadi");
                    }
                  }}
                >
                  <Printer className="h-4 w-4" /> Chop etish
                </button>
                <button
                  type="button"
                  className="btn-primary py-2 text-sm"
                  disabled={pdfBusy}
                  onClick={async () => {
                    setPdfBusy(true);
                    try {
                      await downloadQaydnomaPdf(report, meta);
                      toast.success("PDF yuklab olindi");
                    } catch (e) {
                      toast.error(e instanceof Error ? e.message : "PDF yaratib bo‘lmadi");
                    } finally {
                      setPdfBusy(false);
                    }
                  }}
                >
                  <FileDown className="h-4 w-4" /> PDF yuklab olish
                </button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Telegram({ data, pw, onLogout }: { data: Overview; pw: string; onLogout: () => void }) {
  const run = useRun(pw, onLogout);
  const saveFn = useServerFn(panelSaveChatIds);
  const saveTokenFn = useServerFn(panelSaveBotToken);
  const testFn = useServerFn(panelTestTelegram);
  const [ids, setIds] = useState(data.chatIds);
  const [token, setToken] = useState("");
  const [busy, setBusy] = useState(false);
  const labels = ["1-ID (o‘zingiz)", "2-ID (ustoz)", "3-ID", "4-ID"];

  const saveAll = async (silent = false) => {
    setBusy(true);
    try {
      if (token.trim()) {
        const okToken = await run(() => saveTokenFn({ data: { pw, token } }), silent ? undefined : "Bot tokeni saqlandi");
        if (!okToken) return false;
        setToken("");
      }
      const okIds = await run(() => saveFn({ data: { pw, ids } }), silent ? undefined : "Telegram sozlamalari saqlandi");
      return Boolean(okIds);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="card-soft grid gap-4 p-5">
      <div>
        <h3 className="text-lg font-black">Telegram bot va ID lar</h3>
        <p className="text-sm font-semibold text-muted-foreground">
          Har bir o‘quvchi testni tugatganda natija (to‘g‘ri/noto‘g‘ri soni va balli) shu ID larga botdan keladi. ID egasi avval botga kirib <b>/start</b> bosgan bo‘lishi shart. O‘z ID raqamini Telegramdagi <b>@userinfobot</b> orqali bilish mumkin.
        </p>
        {data.botReady ? (
          <p className="mt-2 rounded-xl bg-success-soft p-3 text-sm font-bold text-success">
            Bot tokeni saqlangan ({data.botTokenMasked}) — natijalar yuboriladi.
          </p>
        ) : (
          <p className="mt-2 rounded-xl bg-destructive/10 p-3 text-sm font-bold text-destructive">Bot tokeni saqlanmagan — quyiga @BotFather tokenini kiriting.</p>
        )}
      </div>
      <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
        <Field label="Telegram bot tokeni (@BotFather dan)">
          <input
            type="password"
            className="field"
            value={token}
            onChange={(e) => setToken(e.target.value)}
            placeholder={data.botReady ? `Saqlangan: ${data.botTokenMasked} (almashtirish uchun yangisini yozing)` : "123456789:ABCdef..."}
          />
        </Field>
        <button
          type="button"
          className="btn-ghost py-2.5"
          disabled={busy || !token.trim()}
          onClick={async () => {
            const ok = await run(() => saveTokenFn({ data: { pw, token } }), "Bot tokeni saqlandi");
            if (ok) setToken("");
          }}
        >
          <Save className="h-4 w-4" /> Tokenni saqlash
        </button>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        {labels.map((l, i) => (
          <Field key={l} label={l}>
            <input className="field" inputMode="numeric" value={ids[i] ?? ""} onChange={(e) => setIds((p) => p.map((x, j) => (j === i ? e.target.value.replace(/[^\d-]/g, "") : x)))} placeholder="masalan: 123456789" />
          </Field>
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn-primary py-2 text-sm" disabled={busy} onClick={() => void saveAll(false)}>
          <Save className="h-4 w-4" /> Saqlash
        </button>
        <button
          type="button"
          className="btn-ghost"
          disabled={busy}
          onClick={async () => {
            const saved = await saveAll(true);
            if (!saved) return;
            const r = await run(() => testFn({ data: { pw } }));
            if (!r) return;
            if (r.length === 0) toast.error("Hech qanday ID saqlanmagan");
            for (const x of r) {
              if (x.ok) toast.success(`${x.id}: xabar yuborildi`);
              else toast.error(`${x.id || "Bot"}: ${x.error ?? "yuborilmadi"}`);
            }
          }}
        >
          <Send className="h-4 w-4" /> Sinov xabarini yuborish
        </button>
      </div>
    </div>
  );
}

function Guide() {
  const steps = [
    ["Testni ochish", "«Testlar» bo‘limida sinfni tanlang, testni bosing. Ochilish va yopilish vaqtini, xohlasangiz kirish kodini yozib «Saqlash»ni bosing. Darhol ochish uchun «Hozir ochish» tugmasi bor."],
    ["Javoblar kaliti", "Har bir testda to‘g‘ri javob harflarini ketma-ket yozing (masalan: ABCDA...). Kalit to‘liq bo‘lmasa, o‘quvchilar testni boshlay olmaydi."],
    ["Savol qo‘shish", "«Yangi test» bilan test yarating, so‘ng «Ko‘p savolni matndan qo‘shish»ga savollarni nusxalab tashlang yoki bittalab qo‘shing. Rasm ham biriktirsa bo‘ladi."],
    ["Natijalar", "«Natijalar» bo‘limida barcha o‘quvchilarning ballari turadi. Natijani o‘chirsangiz, o‘quvchi testni qayta topshira oladi."],
    ["Telegram", "«Telegram» bo‘limiga 4 tagacha ID yozing. ID egasi botga /start bosgan bo‘lishi kerak."],
  ];
  return (
    <div className="card-soft p-5">
      <h3 className="text-lg font-black">Qisqa yo‘riqnoma</h3>
      <ol className="mt-3 grid gap-3">
        {steps.map(([t, d], i) => (
          <li key={t} className="grid grid-cols-[auto_minmax(0,1fr)] gap-3">
            <span className="grid h-8 w-8 place-items-center rounded-full bg-primary font-black text-primary-foreground">{i + 1}</span>
            <span>
              <span className="block font-extrabold">{t}</span>
              <span className="text-sm font-semibold text-muted-foreground">{d}</span>
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}

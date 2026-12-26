import { queryOptions, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import {
  BarChart3,
  CalendarClock,
  Clock,
  GraduationCap,
  KeyRound,
  ListChecks,
  Lock,
  LogOut,
  Play,
  ShieldCheck,
  UserRound,
  Zap,
} from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";

import { Brand } from "@/components/brand";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { beginTest, getTests } from "@/lib/exam.functions";
import { formatTashkent, GRADES } from "@/lib/exam-logic";

const testsQuery = queryOptions({
  queryKey: ["tests"],
  queryFn: () => getTests(),
  refetchInterval: 30_000,
});

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "14-Maktab — BSB va CHSB testlar sayti" },
      { name: "description", content: "14-maktab o‘quvchilari uchun BSB va CHSB testlari: sinfingizni tanlang, testni yeching va ballingizni darhol ko‘ring." },
      { property: "og:title", content: "14-Maktab — BSB va CHSB testlar sayti" },
      { property: "og:description", content: "Sinfingizni tanlang, testni yeching va ballingizni darhol ko‘ring." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  loader: ({ context }) => context.queryClient.ensureQueryData(testsQuery),
  component: Index,
  errorComponent: () => (
    <p className="p-10 text-center font-bold">Sahifani yuklab bo‘lmadi. Iltimos, qayta urinib ko‘ring.</p>
  ),
  notFoundComponent: () => <p className="p-10 text-center font-bold">Sahifa topilmadi.</p>,
});

type Profile = { firstName: string; lastName: string; grade: number; letter: string };
type TestItem = Awaited<ReturnType<typeof getTests>>[number];
const PROFILE_KEY = "m14_profile";

function Index() {
  const { data: tests } = useSuspenseQuery(testsQuery);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [grade, setGrade] = useState(9);

  // The student's name lives on this device only, so it is read after the page loads.
  useEffect(() => {
    try {
      const raw = localStorage.getItem(PROFILE_KEY);
      if (raw) {
        const p = JSON.parse(raw) as Profile;
        setProfile(p);
        setGrade(p.grade);
      }
    } catch {
      /* ignore a broken saved value */
    }
    setLoaded(true);
  }, []);

  const save = (p: Profile) => {
    localStorage.setItem(PROFILE_KEY, JSON.stringify(p));
    setProfile(p);
    setGrade(p.grade);
  };
  const logout = () => {
    localStorage.removeItem(PROFILE_KEY);
    setProfile(null);
  };

  return (
    <div className="mx-auto flex min-h-screen w-full max-w-6xl flex-col gap-5 px-4 py-4 sm:px-6 sm:py-6">
      <header className="card-soft grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-3">
        <Brand />
        {profile && (
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-2 rounded-full bg-primary-soft py-1 pr-3 pl-1">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground">
                <UserRound className="h-5 w-5" />
              </span>
              <span className="min-w-0 leading-tight">
                <span data-testid="profile-name" className="block max-w-[9rem] truncate text-sm font-extrabold sm:max-w-none">
                  {profile.lastName} {profile.firstName}
                </span>
                <span className="block text-xs font-bold text-muted-foreground">
                  {profile.grade}-{profile.letter} sinf
                </span>
              </span>
            </div>
            <button type="button" onClick={logout} className="btn-ghost px-2.5" aria-label="Chiqish">
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        )}
      </header>

      <section className="relative isolate overflow-hidden rounded-[2rem] bg-navy text-navy-foreground shadow-(--shadow-card)">
        <img
          src="/hero.png"
          alt="14-Maktab"
          width={1792}
          height={1008}
          fetchPriority="high"
          className="absolute inset-0 -z-10 h-full w-full object-cover object-right"
        />
        <div className="absolute inset-0 -z-10 bg-linear-to-r from-navy via-navy/80 to-transparent sm:via-navy/50" />
        <div className="max-w-xl px-6 py-10 sm:px-12 sm:py-16">
          <h1 className="text-4xl leading-[1.05] font-black sm:text-6xl">
            BSB va CHSB
            <span className="block text-gold">Testlar Sayti</span>
          </h1>
          <p className="mt-4 max-w-xs text-lg font-semibold text-navy-foreground/90 sm:text-xl">
            Bilimingizni sinang va yuqori natijaga erishing!
          </p>
          <span className="mt-4 block h-1 w-40 rounded-full bg-gold" />
        </div>
      </section>

      {!loaded ? (
        <div className="card-soft h-56 animate-pulse" />
      ) : !profile ? (
        <LoginCard onSave={save} />
      ) : (
        <TestsSection tests={tests} grade={grade} setGrade={setGrade} profile={profile} />
      )}

      <section className="grid gap-4 sm:grid-cols-3">
        {[
          { icon: Zap, title: "Tez va qulay", text: "Testlarni telefon yoki kompyuterda oson bajaring", tone: "text-violet bg-violet/10" },
          { icon: BarChart3, title: "Natijani ko‘ring", text: "Testni tugatishingiz bilan ballingiz chiqadi", tone: "text-success bg-success-soft" },
          { icon: ShieldCheck, title: "Ishonchli", text: "Har bir test belgilangan vaqtda va kod bilan ochiladi", tone: "text-gold-foreground bg-gold/30" },
        ].map((f) => (
          <div key={f.title} className="card-soft p-5">
            <span className={`grid h-11 w-11 place-items-center rounded-2xl ${f.tone}`}>
              <f.icon className="h-5 w-5" />
            </span>
            <h3 className="mt-3 text-lg font-extrabold">{f.title}</h3>
            <p className="text-sm font-semibold text-muted-foreground">{f.text}</p>
          </div>
        ))}
      </section>

      <footer className="mt-auto flex flex-wrap items-center justify-between gap-2 rounded-3xl bg-navy px-5 py-4 text-sm font-bold text-navy-foreground">
        <span>14-Maktab | Bilim – kelajak kaliti!</span>
        <Link to="/ustoz" className="rounded-full bg-navy-foreground/10 px-3 py-1.5 hover:bg-navy-foreground/20">
          Ustoz paneli
        </Link>
      </footer>
    </div>
  );
}

function LoginCard({ onSave }: { onSave: (p: Profile) => void }) {
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [grade, setGrade] = useState(9);
  const [letter, setLetter] = useState("A");

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (firstName.trim().length < 2 || lastName.trim().length < 2) {
      toast.error("Ism va familiyangizni to‘liq yozing");
      return;
    }
    const cleanLetter = letter.trim().toUpperCase();
    if (!cleanLetter) {
      toast.error("Sinf harfini kiriting (masalan: A, B, V)");
      return;
    }
    onSave({ firstName: firstName.trim(), lastName: lastName.trim(), grade, letter: cleanLetter });
  };

  return (
    <form onSubmit={submit} className="card-soft p-5 sm:p-7">
      <div className="flex items-center gap-3">
        <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-primary text-primary-foreground">
          <UserRound className="h-6 w-6" />
        </span>
        <div>
          <h2 className="text-xl font-black">Saytga kirish</h2>
          <p className="text-sm font-semibold text-muted-foreground">Ism, familiya va sinfingizni kiriting</p>
        </div>
      </div>
      <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_auto_auto_auto] lg:items-end">
        <label className="grid gap-1 text-sm font-bold">
          Ism
          <input className="field" value={firstName} onChange={(e) => setFirstName(e.target.value)} maxLength={40} placeholder="Azizbek" autoComplete="given-name" />
        </label>
        <label className="grid gap-1 text-sm font-bold">
          Familiya
          <input className="field" value={lastName} onChange={(e) => setLastName(e.target.value)} maxLength={40} placeholder="Karimov" autoComplete="family-name" />
        </label>
        <label className="grid gap-1 text-sm font-bold">
          Sinf
          <select className="field" value={grade} onChange={(e) => setGrade(Number(e.target.value))}>
            {GRADES.map((g) => (
              <option key={g} value={g}>
                {g}-sinf
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1 text-sm font-bold">
          Sinf harfi
          <input
            className="field lg:w-24"
            value={letter}
            onChange={(e) => setLetter(e.target.value.toUpperCase().replace(/[^A-ZА-ЯЁЎҚҒҲ0-9]/g, "").slice(0, 3))}
            placeholder="A"
          />
        </label>
        <button type="submit" className="btn-primary">
          Kirish
        </button>
      </div>
    </form>
  );
}

const STATUS: Record<string, { label: string; cls: string }> = {
  open: { label: "Ochiq", cls: "bg-success-soft text-success" },
  upcoming: { label: "Hali ochilmagan", cls: "bg-gold/30 text-gold-foreground" },
  closed: { label: "Yopilgan", cls: "bg-muted text-muted-foreground" },
  unscheduled: { label: "Vaqti belgilanmagan", cls: "bg-muted text-muted-foreground" },
};

function TestsSection(props: { tests: TestItem[]; grade: number; setGrade: (g: number) => void; profile: Profile }) {
  const { tests, grade, setGrade, profile } = props;
  const navigate = useNavigate();
  const begin = useServerFn(beginTest);
  const [codeFor, setCodeFor] = useState<TestItem | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const list = tests.filter((t) => t.grade === grade);

  const start = async (t: TestItem, givenCode: string) => {
    setBusy(true);
    try {
      const r = await begin({
        data: {
          testId: t.id,
          firstName: profile.firstName,
          lastName: profile.lastName,
          className: `${profile.grade}-${profile.letter}`,
          code: givenCode,
        },
      });
      if (r.error !== null) {
        toast.error(r.error);
        return;
      }
      setCodeFor(null);
      await navigate({ to: "/test/$attemptId", params: { attemptId: r.data.attemptId } });
    } catch {
      toast.error("Testni boshlab bo‘lmadi. Qayta urinib ko‘ring.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <section className="card-soft p-5">
        <h2 className="flex items-center gap-2 text-xl font-black">
          <GraduationCap className="h-6 w-6 text-primary" /> Sinfni tanlang:
        </h2>
        <div className="mt-3 flex flex-wrap gap-2">
          {GRADES.map((g) => (
            <button
              key={g}
              type="button"
              onClick={() => setGrade(g)}
              aria-pressed={g === grade}
              className={`rounded-full px-5 py-2 text-base font-extrabold transition ${
                g === grade ? "bg-primary text-primary-foreground shadow-(--shadow-glow)" : "bg-secondary text-secondary-foreground hover:bg-accent"
              }`}
            >
              {g}-sinf
            </button>
          ))}
        </div>
      </section>

      <section className="grid gap-4 md:grid-cols-2">
        {list.length === 0 && (
          <p className="card-soft p-6 text-center font-bold text-muted-foreground md:col-span-2">
            {grade}-sinf uchun hozircha test yo‘q.
          </p>
        )}
        {list.map((t) => {
          const st = STATUS[t.status] ?? { label: t.status, cls: "bg-muted" };
          const canStart = t.status === "open" && t.ready;
          return (
            <article
              key={t.id}
              data-testid="test-card"
              className={`relative overflow-hidden rounded-3xl p-5 text-primary-foreground shadow-(--shadow-card) ${
                t.variant === "demo" ? "bg-linear-to-br from-primary to-navy" : "bg-linear-to-br from-violet to-navy"
              }`}
            >
              <div className="flex flex-wrap items-center gap-2 text-xs font-extrabold">
                <span className="rounded-full bg-primary-foreground/20 px-3 py-1">{t.kind}</span>
                <span className="rounded-full bg-primary-foreground/20 px-3 py-1">
                  {t.variant === "demo" ? "Demo — mashq" : "Asosiy test"}
                </span>
                <span className={`rounded-full px-3 py-1 ${st.cls}`}>{st.label}</span>
              </div>
              <h3 className="mt-3 text-xl leading-tight font-black">{t.title}</h3>
              <ul className="mt-3 grid gap-1 text-sm font-semibold text-primary-foreground/90">
                <li className="flex items-center gap-2">
                  <ListChecks className="h-4 w-4 shrink-0" /> {t.questionCount} ta savol · {t.subject}
                  {t.maxScore ? ` · ${t.maxScore} ball` : ""}
                </li>
                <li className="flex items-center gap-2">
                  <Clock className="h-4 w-4 shrink-0" /> {t.durationMinutes} daqiqa
                </li>
                {!t.alwaysOpen && (
                  <li className="flex items-center gap-2">
                    <CalendarClock className="h-4 w-4 shrink-0" />
                    {t.opensAt ? `${formatTashkent(t.opensAt)} — ${t.closesAt ? formatTashkent(t.closesAt) : "yopilmaguncha"}` : "Vaqtni ustoz belgilaydi"}
                  </li>
                )}
                {t.needsCode && (
                  <li className="flex items-center gap-2">
                    <KeyRound className="h-4 w-4 shrink-0" /> Kirish kodi bilan ochiladi
                  </li>
                )}
              </ul>
              <button
                type="button"
                disabled={!canStart || busy}
                onClick={() => {
                  if (t.needsCode) {
                    setCode("");
                    setCodeFor(t);
                  } else void start(t, "");
                }}
                className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-card px-4 py-3 font-black text-primary transition hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {canStart ? <Play className="h-5 w-5" /> : <Lock className="h-5 w-5" />}
                {canStart ? "Testni boshlash" : !t.ready && t.status === "open" ? "Tayyorlanmoqda" : st.label}
              </button>
            </article>
          );
        })}
      </section>

      <Dialog open={!!codeFor} onOpenChange={(o) => !o && setCodeFor(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Kirish kodi</DialogTitle>
            <DialogDescription>{codeFor?.title} — ustozingiz bergan kodni kiriting.</DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (codeFor) void start(codeFor, code);
            }}
            className="grid gap-3"
          >
            <input className="field text-center text-xl tracking-widest" value={code} onChange={(e) => setCode(e.target.value)} aria-label="Kirish kodi" maxLength={40} autoFocus />
            <button type="submit" className="btn-primary" disabled={busy || !code.trim()}>
              <Play className="h-5 w-5" /> Boshlash
            </button>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}

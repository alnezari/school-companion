"use client";
import { Pilot, Celebration } from "@/components/Pilot";
import { useLang } from "@/lib/lang";
import { useEffect, useState, useRef, useCallback } from "react";
import { motion, AnimatePresence, useReducedMotion } from "motion/react";
import { Mark, KidTop } from "@/components/KidTop";
import { enter, TAP, SMOOTH, QUICK } from "@/lib/motion";
import { currentWeek, fetchWeek } from "@/lib/school-read";
import { supabase } from "@/lib/supabase/client";
import { AdminLock, useAdmin } from "@/components/AdminMode";
import { addDays, todayISO } from "@/lib/schedule";
import {
  isCoreSubject,
  sessionKeyFor,
  keyFor,
  weekLabel,
  schoolWeekNumber,
  subjectWork,
  taskKeys,
  itemPresentation,
  type SchoolItem,
  type SchoolPlan,
} from "@/lib/school-v2";

// Stable subject names and order also identify existing sessions.
const subjects = [
  [
    "Mathematics",
    "M3 6.5h7M6.5 3v7m8-3.5H21M4 15l5 5m-5 0 5-5m5.5 0h7m-7 4h7",
    "#245dc9",
    "#e5efff",
  ],
  ["English", "Aa", "#7343ad", "#efe8ff"],
  ["Arabic", "ض", "#087960", "#daf5ee"],
  [
    "Science",
    "M9 3h6m-5 0v7L4 19q-1 2 2 2h12q3 0 2-2l-6-9V3M7.5 14.5h9",
    "#08754e",
    "#e1f5ea",
  ],
  [
    "AI",
    "M12 7V3H9M6 7h12q2 0 2 2v9q0 2-2 2H6q-2 0-2-2V9q0-2 2-2M9 12v3m6-3v3M2 12v3m20-3v3",
    "#16678c",
    "#e2f3fc",
  ],
  [
    "Islamic Studies",
    "M20.8 13A9 9 0 1 1 10 3a7 7 0 0 0 10.8 10M17 3v6m-3-3h6",
    "#935414",
    "#fff1d2",
  ],
  [
    "ANOOS",
    "M5 21h14M12 21v-5Q3 17 3 8q9 0 9 8v-4q0-9 9-9 0 9-9 9",
    "#417831",
    "#e8f5df",
  ],
  [
    "Art",
    "M21 12C21 4 12 1 6 5S2 20 11 21q4 0 2-3t3-3q5 1 5-3M7 12h.2M10 8h.2m5 1h.2",
    "#ae4330",
    "#ffebe6",
  ],
  [
    "PE",
    "M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM12 3v9l8 4M4 16l8-4M5 6q4 0 4 7m3 5q3 0 5-3m-5-6q4 0 7-3",
    "#23619b",
    "#e5f0ff",
  ],
  [
    "HERO",
    "m12 3 3 6 6.5 1-4.7 4.6L18 21l-6-3.1L6 21l1.2-6.4L2.5 10 9 9Z",
    "#935414",
    "#fff1d8",
  ],
];
function SubjectMark({ subject: s }: { subject: string[] }) {
  return (
    <span
      aria-hidden="true"
      className="pp-symbol"
      style={{ color: s[2], background: s[3] }}
    >
      {s[1] !== "Aa" && s[1] !== "ض" ? (
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d={s[1]} />
        </svg>
      ) : (
        <span dir="ltr" lang={s[1] === "ض" ? "ar" : "en"}>
          {s[1]}
        </span>
      )}
    </span>
  );
}

function WorkMark({ name }: { name: string }) {
  const art =
    name === "assessment"
      ? "quiz"
      : name === "homework"
        ? "homework"
        : "lesson";
  return (
    <span className={"pp-work pp-" + art} aria-hidden="true">
      <img src={"/paper/" + art + ".webp"} alt="" width="48" height="48" />
      <SchoolIcon name={name} cls="size-6" />
    </span>
  );
}
type Item = {
  id: string;
  title: string;
  meta: string;
  summary: string;
  notes: string;
};

const lesson = (
  id: string,
  title: string,
  meta: string,
  summary: string,
  notes: string,
): Item => ({ id, title, meta, summary, notes });
type DBItem = SchoolItem;
type Plan = SchoolPlan;

const slug = (name: string) => name.toLowerCase().replace(/ /g, "-");
const subjectNames: Record<string, string> = {
  Mathematics: "الرياضيات",
  English: "الإنجليزية",
  Arabic: "العربية",
  Science: "العلوم",
  AI: "الذكاء الاصطناعي",
  "Islamic Studies": "الدراسات الإسلامية",
  ANOOS: "أنوس",
  Art: "الفنون",
  PE: "الرياضة",
  HERO: "هيرو",
};
const tags: Record<string, string> = {
  Sun: "الأحد",
  Mon: "الإثنين",
  Tue: "الثلاثاء",
  Wed: "الأربعاء",
  Thu: "الخميس",
  Fri: "الجمعة",
  Sat: "السبت",
  Lesson: "الدرس",
  Textbook: "كتاب الطالب",
  Workbook: "كتاب التمارين",
  Book: "كتاب",
  Booklet: "كتيب",
  Paper: "ورقة",
  Worksheet: "ورقة عمل",
  "All week": "طوال الأسبوع",
  Pages: "صفحات",
  Page: "صفحة",
};
function tagLabel(text: string) {
  return text
    .replace(/\b(All week|[A-Za-z]+)\b/g, (w) => tags[w] ?? w)
    .replace(/\bpp?\./g, "ص");
}
function material(i: DBItem) {
  return (
    i.notes
      .replace(/\\n/g, "\n")
      .replace(/^\s*(?:Materials|الأدوات المطلوبة)\s*:\s*/i, "")
      .replace(/,{2,}/g, ",")
      .replace(/,\s*/g, ", ")
      .trim() || i.title
  );
}
function arabicWeek(start: string) {
  const format = new Intl.DateTimeFormat("ar-SA-u-ca-gregory-nu-latn", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
  return format.formatRange(new Date(start), new Date(addDays(start, 4)));
}
export default function SchoolV2() {
  const ar = useLang()[0] === "ar";
  const tr = (en: string, arabic: string) => (ar ? arabic : en);
  const nameOf = (subject: string) =>
    ar ? (subjectNames[subject] ?? subject) : subject;
  const [subject, setSubject] = useState<number | null>(null),
    [checked, setChecked] = useState<string[]>([]),
    [sessions, setSessions] = useState<string[]>([]),
    [note, setNote] = useState<Item | null>(null),
    [offset, setOffset] = useState(0),
    [loadedOffset, setLoadedOffset] = useState<number | null>(null),
    [start, setStart] = useState(todayISO),
    [hasEarlier, setHasEarlier] = useState(false),
    [restored, setRestored] = useState(false);
  const [celebration, setCelebration] = useState<{
      name: string;
      weekly: boolean;
    } | null>(null),
    [pending, setPending] = useState<string[]>([]);
  const pendingRef = useRef(new Set<string>());
  const reduced = useReducedMotion();
  const { unlocked: parent, ready: adminReady, scope } = useAdmin();

  const [items, setItems] = useState<DBItem[]>([]),
    [plans, setPlans] = useState<Plan[]>([]),
    [uid, setUid] = useState(""),
    [error, setError] = useState("");
  const revision = useRef(0);
  const versions = useRef<Record<string, string>>({});
  const reconcile = useRef(false);
  const load = useCallback(
    async (silent = false) => {
      const id = ++revision.current;
      if (!silent) {
        setLoadedOffset(null);
        setError("");
      }
      try {
        if (!scope) return;
        const data =
          offset === 0
            ? await currentWeek.read(scope, silent)
            : await fetchWeek(offset);
        if (id !== revision.current || (silent && pendingRef.current.size))
          return;
        if (data.userId !== scope.user)
          throw Error("Could not load school data.");
        const keys: string[] = data.completed;
        versions.current = data.versions;
        setStart(data.start);
        setHasEarlier(data.earlier);
        setUid(data.userId);
        setItems(data.items);
        setPlans(data.plans);
        setChecked(keys.filter((k) => !k.startsWith("session:")));
        setSessions(
          keys.filter((k) => k.startsWith("session:")).map((k) => k.slice(8)),
        );
        setLoadedOffset(offset);
      } catch (e) {
        if (revision.current === id)
          setError(
            e instanceof Error ? e.message : "Could not load school data.",
          );
      }
    },
    [offset, scope],
  );
  const canLoad = !!scope && restored && adminReady && (parent || offset === 0);
  const ready = canLoad && loadedOffset === offset;
  useEffect(() => {
    if (!canLoad) return;
    void load();
    return () => {
      revision.current++;
    };
  }, [load, canLoad]);
  useEffect(() => {
    if (!ready) return;
    const refresh = () => {
      if (!document.hidden && !pendingRef.current.size) void load(true);
    };
    const resume = (event: PageTransitionEvent) => {
      if (event.persisted) refresh();
    };
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("pageshow", resume);
    return () => {
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("pageshow", resume);
    };
  }, [load, ready]);
  useEffect(() => {
    const restore = () => {
      const query = new URLSearchParams(window.location.search);
      const name = query.get("subject");
      const i = subjects.findIndex((s) => slug(s[0]) === name);
      setSubject(i < 0 ? null : i);
      const week = Number(query.get("week") || 0);
      setOffset(
        Number.isSafeInteger(week) ? Math.max(-520, Math.min(0, week)) : 0,
      );
    };
    restore();
    window.addEventListener("popstate", restore);
    setRestored(true);
    return () => window.removeEventListener("popstate", restore);
  }, []);
  const updateView = useCallback(
    (nextSubject: number | null, nextOffset: number, replace = false) => {
      const url = new URL(window.location.href);
      nextSubject === null
        ? url.searchParams.delete("subject")
        : url.searchParams.set("subject", slug(subjects[nextSubject][0]));
      nextOffset === 0
        ? url.searchParams.delete("week")
        : url.searchParams.set("week", String(nextOffset));
      replace
        ? window.history.replaceState(null, "", url)
        : window.history.pushState(null, "", url);
      setSubject(nextSubject);
      setOffset(nextOffset);
    },
    [],
  );
  // A historical URL is useful only while the parent mode remains unlocked.
  useEffect(() => {
    if (adminReady && !parent) {
      if (offset !== 0) updateView(subject, 0, true);
      setNote((old) => (old?.id === "review" ? null : old));
    }
  }, [adminReady, parent, offset, subject, updateView]);
  async function save(keys: string[], value: boolean, resetSession = false) {
    if (!uid || !scope || offset !== 0 || !keys.length) return false;
    const all = resetSession ? [...keys, "session:" + sessionKey] : keys;
    if (all.some((k) => pendingRef.current.has(k))) return false;
    revision.current++;
    currentWeek.invalidate(scope);
    for (const key of all) pendingRef.current.add(key);
    setPending([...pendingRef.current]);
    setError("");
    const update = (enabled: boolean) => {
      const apply = (old: string[], changed: string[]) =>
        enabled
          ? [...new Set([...old, ...changed])]
          : old.filter((k) => !changed.includes(k));
      setChecked((old) =>
        apply(
          old,
          all.filter((k) => !k.startsWith("session:")),
        ),
      );
      setSessions((old) =>
        apply(
          old,
          all.filter((k) => k.startsWith("session:")).map((k) => k.slice(8)),
        ),
      );
    };
    update(value);
    try {
      const { data, error: problem } = await supabase().rpc(
        "save_school_progress",
        {
          p_user: uid,
          p_changes: all.map((key) => ({
            key,
            value,
            expected: versions.current[key] ?? null,
          })),
        },
      );
      if (problem || !all.every((k) => typeof data?.[k] === "string"))
        throw Error("Progress conflict");
      Object.assign(versions.current, data);
      return true;
    } catch {
      update(!value);
      reconcile.current = true;
      setError("Progress could not be confirmed. Please check and try again.");
      return false;
    } finally {
      currentWeek.invalidate(scope);
      for (const key of all) pendingRef.current.delete(key);
      setPending([...pendingRef.current]);
      if (reconcile.current && !pendingRef.current.size) {
        reconcile.current = false;
        void load(true);
      }
    }
  }
  useEffect(() => {
    if (!note && !celebration) return;
    const close = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setNote(null);
        setCelebration(null);
      }
    };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [note, celebration]);
  const previous = addDays(start, -7),
    selected = subject === null ? null : subjects[subject],
    sessionKey = selected ? sessionKeyFor(start, selected[0]) : "";
  const packing = items.filter(
    (i) => i.kind === "material" && i.week_start === start,
  );
  const own = items.filter((i) => i.subject === selected?.[0]),
    currentPlan = plans.find((p) => p.week_start === start),
    previousPlan = plans.find((p) => p.week_start === previous);
  const core = !!selected && isCoreSubject(selected[0]),
    work = subjectWork(items, selected?.[0] || "", start);
  const sections = [
    {
      title: tr("Last week", "الأسبوع الماضي"),
      key: "review",
      items: work.review,
      checkable: core,
    },
    {
      title: tr("This week", "هذا الأسبوع"),
      key: "prepare",
      items: work.prepare,
      checkable: core,
    },
    {
      title: tr("Homework", "الواجبات"),
      key: "homework",
      items: work.homework,
      checkable: true,
    },
    {
      title: tr("Quizzes & exams", "الاختبارات"),
      key: "assessment",
      items: work.assessment,
      checkable: true,
    },
  ].filter((s) => core || s.items.length > 0);
  const keys = selected ? taskKeys(items, selected[0], start) : [];
  const total = keys.length,
    done = keys.filter((k) => checked.includes(k)).length;
  const tasksFor = (name: string) => taskKeys(items, name, start);
  const coreSubjects = subjects.filter((s) => isCoreSubject(s[0]));
  const totals = coreSubjects.flatMap((s) =>
    taskKeys(items, s[0], start, false),
  );
  const summaryCounts = [
    {
      name: tr("Lessons", "دروس متبقية"),
      mark: "prepare",
      keys: totals.filter((k) => k.startsWith("prepare:")),
    },
    {
      name: tr("Homework", "واجبات متبقية"),
      mark: "homework",
      keys: totals.filter((k) => k.startsWith("homework:")),
    },
    {
      name: tr("Quizzes", "اختبارات متبقية"),
      mark: "assessment",
      keys: totals.filter((k) => k.startsWith("assessment:")),
    },
  ].map((s) => ({
    ...s,
    count: s.keys.length,
    remaining: s.keys.filter((k) => !checked.includes(k)).length,
  }));
  const today = todayISO();
  const due =
    ready && !selected && !offset
      ? coreSubjects.flatMap(([name], index) =>
          subjectWork(items, name, start)
            .homework.filter(
              (i) =>
                i.due_date === today &&
                !checked.includes(keyFor("homework", i.id)),
            )
            .map((item) => ({ item, index })),
        )
      : [];
  const allDone = (name: string) => {
    const keys = tasksFor(name);
    return keys.length > 0 && keys.every((k) => checked.includes(k));
  };
  const subjectComplete = (i: number) =>
    sessions.includes(sessionKeyFor(start, subjects[i][0])) &&
    allDone(subjects[i][0]);
  const back = () => {
    updateView(null, offset, true);
    window.scrollTo(0, 0);
  };
  const openSubject = (i: number) => {
    updateView(i, offset);
    window.scrollTo(0, 0);
  };
  const allChecked = !!selected && allDone(selected[0]);
  async function finish() {
    if (!allChecked || pendingRef.current.size || subject === null || !selected)
      return;
    if (subjectComplete(subject)) {
      back();
      return;
    }
    if (await save(["session:" + sessionKey], true)) {
      const weekly = subjects.every(
        (s, i) =>
          !isCoreSubject(s[0]) ||
          i === subject ||
          !tasksFor(s[0]).length ||
          subjectComplete(i),
      );
      setCelebration({ name: selected[0], weekly });
      back();
    }
  }
  async function toggleTask(section: string, id: string) {
    if (offset !== 0) return;
    const key = keyFor(section, id),
      value = !checked.includes(key);
    if (pendingRef.current.has(key)) return;
    await save([key], value, !value && sessions.includes(sessionKey));
  }
  async function checkAll(section: string) {
    if (!parent || offset !== 0 || !uid || pendingRef.current.size) return;
    const group = sections.find((s) => s.key === section);
    if (!group?.checkable || !group.items.length) return;
    const groupKeys = group.items.map((i) => keyFor(section, i.id));
    const value = !groupKeys.every((k) => checked.includes(k));
    const changed = groupKeys.filter((k) => checked.includes(k) !== value);
    const resetSession = !value && sessions.includes(sessionKey);
    await save(changed, value, resetSession);
  }
  const meaningfulComments = (p: Plan) =>
    p.comments.filter(
      (c) =>
        !/Arabic (?:text ordering|source transcription) requires visual review\.?/i.test(
          c,
        ),
    );
  const reviewComments = [previousPlan, currentPlan]
    .filter((p): p is Plan => !!p)
    .map((p) => ({ week: p.week_number, comments: meaningfulComments(p) }))
    .filter((p) => p.comments.length);
  const needsReview = (i: DBItem) =>
    i.review_required &&
    !(
      (i.week_start === "2026-12-06" || i.week_start === "2026-12-13") &&
      ["Arabic", "Islamic Studies", "ANOOS"].includes(i.subject)
    );
  const primary =
    "min-h-14 rounded-2xl bg-green px-5 py-3 font-display text-xl font-extrabold text-white shadow-sm disabled:opacity-50";
  const parentButton = <AdminLock />;
  const weekNumber = ready ? schoolWeekNumber(start, plans) : null,
    dateLabel = ready ? (ar ? arabicWeek(start) : weekLabel(start)) : "\u00a0";

  const weekControl = (
    <div
      className="flex min-w-0 items-center justify-center gap-4 text-sm font-semibold text-ink-2 sm:text-base"
      data-week=""
      aria-label={tr("School week", "الأسبوع الدراسي")}
    >
      {parent && (
        <button
          aria-label={tr("Previous week", "الأسبوع السابق")}
          className="pp-round disabled:opacity-50"
          disabled={!ready || !hasEarlier || pending.length > 0}
          onClick={() => updateView(subject, offset - 1, true)}
        >
          <SchoolIcon name="back" cls="size-6" />
        </button>
      )}
      <motion.div
        key={offset}
        initial={reduced ? false : { opacity: 0.65, y: 3 }}
        animate={{ opacity: 1, y: 0 }}
        transition={SMOOTH}
        className="flex min-w-[112px] flex-col items-center gap-0.5 text-center leading-tight"
      >
        <span
          className="font-display text-xl font-extrabold tabular-nums text-ink sm:text-[28px]"
          data-pending={!ready || undefined}
        >
          {weekNumber == null
            ? tr("School week", "الأسبوع الدراسي")
            : tr("Week ", "الأسبوع ") + weekNumber}
        </span>
        <span className="whitespace-nowrap text-sm font-medium tabular-nums text-ink-2 sm:text-lg">
          {dateLabel}
        </span>
        {offset < 0 && (
          <span
            role="status"
            className="pp-past inline-flex items-center gap-1 rounded-full px-2 py-0.5"
          >
            <SchoolIcon name="review" cls="h-3 w-3" />
            {tr("Previous week", "الأسبوع السابق")}
          </span>
        )}
      </motion.div>
      {parent && (
        <button
          aria-label={tr("Next week", "الأسبوع التالي")}
          className="pp-round disabled:opacity-50"
          disabled={offset === 0}
          onClick={() => updateView(subject, Math.min(0, offset + 1), true)}
        >
          <SchoolIcon name="back" cls="size-6 rotate-180" />
        </button>
      )}
    </div>
  );
  return (
    <main className="pp pp-school" data-subjects={!selected || undefined}>
      <div className="pp-wrap">
        <KidTop
          title={selected ? nameOf(selected[0]) : tr("My School", "مدرستي")}
          art={selected ? <SubjectMark subject={selected} /> : "school"}
          actions={parentButton}
          back={selected ? back : undefined}
          backLabel={tr("Back to subjects", "العودة إلى المواد")}
        />
        {weekControl}
        {error && (
          <div
            role="alert"
            className="my-3 rounded-xl bg-red-soft p-3 text-red"
          >
            {ar
              ? error.startsWith("Progress")
                ? "تعذّر تأكيد الحفظ. تحقق من التقدم وأعد المحاولة."
                : "تعذّر تحميل الخطة. أعد المحاولة."
              : error}{" "}
            <button className="underline" onClick={() => void load()}>
              {tr("Retry", "إعادة المحاولة")}
            </button>
          </div>
        )}
        {!ready && !error && (
          <p className="p-5 text-center font-semibold">
            {tr("Loading school plans…", "جارٍ تحميل الخطة الدراسية…")}
          </p>
        )}
        {ready &&
          (!selected ? (
            <div className="mt-5 sm:mt-7">
              <div className="pp-card pp-counts">
                {summaryCounts.map((s) => (
                  <div key={s.name}>
                    <WorkMark name={s.mark} />
                    <div>
                      <b>
                        {s.remaining}
                        <small> / {s.count}</small>
                      </b>
                      <span>
                        {s.name}
                        {!ar && " left"}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
              {due.length > 0 && (
                <button
                  className="pp-card pp-due"
                  onClick={() => openSubject(due[0].index)}
                >
                  <WorkMark name="homework" />
                  <span className="min-w-0">
                    <strong>
                      {tr("Due today", "موعد التسليم اليوم")}
                      {due.length > 1
                        ? " · " +
                          tr(due.length + " left", "المتبقي " + due.length)
                        : ""}
                    </strong>
                    <span dir="auto" className="line-clamp-2">
                      {itemPresentation(due[0].item).title}
                    </span>
                  </span>
                  <span className="pp-main">
                    {tr("Open", "افتح")}
                    <Mark name="arrow" />
                  </span>
                </button>
              )}
              <h2 className="pp-section">{tr("My subjects", "موادي")}</h2>
              <div className="pp-grid">
                {coreSubjects.map((s, i) => {
                  const keys = tasksFor(s[0]),
                    left = keys.filter((k) => !checked.includes(k)).length;
                  const pct = keys.length
                    ? Math.round((100 * (keys.length - left)) / keys.length)
                    : 0;
                  const sw = subjectWork(items, s[0], start);
                  const detail = ar
                    ? "دروس " +
                      sw.prepare.length +
                      "، واجبات " +
                      sw.homework.length +
                      "، اختبارات " +
                      sw.assessment.length
                    : sw.prepare.length +
                      " lessons, " +
                      sw.homework.length +
                      " homework, " +
                      sw.assessment.length +
                      " quizzes";
                  return (
                    <motion.button
                      data-motion-press
                      key={s[0]}
                      {...enter(i)}
                      whileTap={TAP}
                      onClick={() => openSubject(i)}
                      className="pp-card pp-subject"
                      data-complete={pct === 100 || undefined}
                      title={detail}
                      aria-description={detail}
                    >
                      <span className="absolute end-3 top-3 sm:end-5 sm:top-5">
                        {pct === 100 ? (
                          <span aria-hidden="true" className="pp-tick">
                            ✓
                          </span>
                        ) : (
                          <ProgressRing value={pct} />
                        )}
                      </span>
                      <SubjectMark subject={s} />
                      <span>{nameOf(s[0])}</span>
                      <small
                        className={pct === 100 ? "text-green" : "text-ink-2"}
                      >
                        {!keys.length
                          ? tr("No tasks", "لا توجد مهام")
                          : left
                            ? tr(left + " left", "المتبقي " + left)
                            : tr("Done", "تم")}
                      </small>
                    </motion.button>
                  );
                })}
              </div>
              <div className="pp-card pp-more">
                {subjects.slice(6).map((s, i) => (
                  <motion.button
                    data-motion-press
                    key={s[0]}
                    {...enter(i + 6)}
                    whileTap={TAP}
                    onClick={() => openSubject(i + 6)}
                    className="pp-subject"
                  >
                    <SubjectMark subject={s} />
                    <span>{nameOf(s[0])}</span>
                  </motion.button>
                ))}
              </div>
              {offset === 0 && (
                <section className="pp-card pp-pack">
                  <Pilot pose="pack" />
                  <div>
                    <h2>{tr("Pack your bag", "جهّز حقيبتك")}</h2>
                    {packing.length ? (
                      <div className="pp-supplies">
                        {packing.map((i) => (
                          <p key={i.id}>
                            <strong>{nameOf(i.subject)}</strong> ·{" "}
                            <bdi>{material(i)}</bdi>
                          </p>
                        ))}
                      </div>
                    ) : (
                      <p>
                        {tr(
                          "Ready for another school day?",
                          "مستعد ليوم دراسي جديد؟",
                        )}
                      </p>
                    )}
                  </div>
                </section>
              )}
            </div>
          ) : (
            <>
              {total > 0 && (
                <div className="pp-progress">
                  <div
                    role="progressbar"
                    aria-label={tr("Study progress", "تقدم الدراسة")}
                    aria-valuenow={total ? Math.round((done / total) * 100) : 0}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    className="h-3 flex-1 overflow-hidden rounded-full bg-accent-soft"
                  >
                    <motion.div
                      className="h-full rounded-full bg-accent"
                      initial={false}
                      animate={{
                        width: (total ? (100 * done) / total : 0) + "%",
                      }}
                      transition={reduced ? { duration: 0 } : SMOOTH}
                    />
                  </div>
                  <strong className="min-w-10 text-end font-display text-base font-extrabold tabular-nums text-accent">
                    {total ? Math.round((done / total) * 100) : 0}%
                  </strong>
                </div>
              )}
              <div className="mt-6 grid gap-4">
                {sections.map((s, index) => {
                  const count = s.items.filter((i) =>
                      checked.includes(keyFor(s.key, i.id)),
                    ).length,
                    complete =
                      s.checkable &&
                      s.items.length > 0 &&
                      count === s.items.length;
                  return (
                    <motion.section
                      {...enter(index)}
                      key={s.key}
                      className="pp-card pp-group"
                    >
                      <div key="header" className="flex items-center gap-2">
                        <div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-4">
                          <WorkMark name={s.key} />
                          <div className="min-w-0 flex-1">
                            <h2 className="font-display text-lg font-extrabold sm:text-2xl">
                              {s.title}
                            </h2>
                          </div>
                          {parent &&
                            s.checkable &&
                            offset === 0 &&
                            s.items.length > 0 && (
                              <button
                                type="button"
                                disabled={pending.length > 0}
                                onClick={() => void checkAll(s.key)}
                                aria-label={
                                  (complete
                                    ? tr("Uncheck all ", "إلغاء تحديد كل مهام ")
                                    : tr("Check all ", "تحديد كل مهام ")) +
                                  s.title
                                }
                                aria-pressed={complete}
                                title={
                                  (complete
                                    ? tr("Uncheck all ", "إلغاء تحديد كل مهام ")
                                    : tr("Check all ", "تحديد كل مهام ")) +
                                  s.title
                                }
                                className={
                                  "grid size-12 shrink-0 place-items-center rounded-full disabled:opacity-40 " +
                                  (complete
                                    ? "text-green bg-green-soft"
                                    : "text-ink-2 hover:bg-paper")
                                }
                              >
                                <SchoolIcon name="double-check" cls="h-6 w-6" />
                              </button>
                            )}
                          {s.checkable && (
                            <span
                              className={
                                "min-w-10 shrink-0 rounded-full px-1.5 py-1 text-center font-display text-base font-semibold tabular-nums " +
                                (complete
                                  ? "bg-green-soft text-green"
                                  : "bg-paper text-ink-2")
                              }
                            >
                              {count}/{s.items.length}
                            </span>
                          )}
                        </div>
                      </div>
                      {s.items.length > 0 && (
                        <div
                          key="items"
                          className="mt-2 divide-y divide-line border-t border-line"
                        >
                          {s.items.map((i) => {
                            const key = keyFor(s.key, i.id),
                              complete = s.checkable && checked.includes(key),
                              presentation = itemPresentation(i);
                            return (
                              <div
                                key={i.id}
                                onClick={() => setNote(i)}
                                className={
                                  "flex cursor-pointer items-start gap-2.5 rounded-xl transition-[padding,color] duration-[230ms] ease-[cubic-bezier(.165,.84,.44,1)] motion-reduce:transition-none " +
                                  (complete
                                    ? "py-2.5 text-ink-2"
                                    : "py-3.5 sm:gap-4")
                                }
                              >
                                {s.checkable &&
                                  (offset < 0 ? (
                                    <span
                                      role="img"
                                      aria-label={
                                        complete
                                          ? tr("Completed", "مكتمل")
                                          : tr("Not completed", "غير مكتمل")
                                      }
                                      className={
                                        "mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-full sm:h-9 sm:w-9 " +
                                        (complete
                                          ? "bg-green-soft text-green/70"
                                          : "bg-red-soft text-red/60")
                                      }
                                    >
                                      <SchoolIcon
                                        name={complete ? "check" : "cross"}
                                        cls="h-5 w-5 sm:h-6 sm:w-6"
                                      />
                                    </span>
                                  ) : (
                                    <div
                                      onClick={(e) => e.stopPropagation()}
                                      className="shrink-0"
                                    >
                                      <motion.button
                                        data-motion-press
                                        whileTap={TAP}
                                        type="button"
                                        role="checkbox"
                                        aria-checked={complete}
                                        aria-label={
                                          tr("Complete ", "أنجز ") +
                                          presentation.title
                                        }
                                        disabled={
                                          offset !== 0 || pending.includes(key)
                                        }
                                        onClick={() =>
                                          void toggleTask(s.key, i.id)
                                        }
                                        className={
                                          "pp-check grid size-12 shrink-0 place-items-center rounded-full transition-colors " +
                                          (complete
                                            ? "text-white"
                                            : "text-transparent")
                                        }
                                      >
                                        <span
                                          className={
                                            "smooth-check relative inline-grid place-items-center " +
                                            (complete
                                              ? "scale-100 opacity-100"
                                              : "scale-75 opacity-0")
                                          }
                                        >
                                          <SchoolIcon
                                            name="check"
                                            cls="h-5 w-5 sm:h-6 sm:w-6"
                                          />
                                        </span>
                                      </motion.button>
                                    </div>
                                  ))}
                                <div className="min-w-0 flex-1 text-start">
                                  <span
                                    dir="auto"
                                    className="block w-full text-start text-base font-semibold leading-snug sm:text-xl"
                                  >
                                    {presentation.title}
                                  </span>
                                  <AnimatePresence initial={false}>
                                    {!complete && (
                                      <motion.div
                                        key="details"
                                        initial={
                                          reduced
                                            ? false
                                            : { height: 0, opacity: 0 }
                                        }
                                        animate={{ height: "auto", opacity: 1 }}
                                        exit={{ height: 0, opacity: 0 }}
                                        transition={
                                          reduced ? { duration: 0 } : SMOOTH
                                        }
                                        className="overflow-hidden"
                                      >
                                        {presentation.tags.length > 0 && (
                                          <div className="mt-1.5 flex flex-wrap items-center gap-1">
                                            {presentation.tags.map((t) => {
                                              const homework =
                                                i.kind === "homework";
                                              const cls =
                                                "inline-flex max-w-full items-center rounded-md px-1.5 py-0.5 text-xs font-medium leading-tight sm:text-sm " +
                                                (homework &&
                                                t.kind === "platform"
                                                  ? "bg-[#E5EEFF] text-[#2857A4]"
                                                  : homework &&
                                                      t.kind === "paper"
                                                    ? "bg-[#F4E9D7] text-[#785327]"
                                                    : "bg-white/90 text-ink-2");
                                              return t.href ? (
                                                <a
                                                  key={
                                                    ar
                                                      ? tagLabel(t.text)
                                                      : t.text
                                                  }
                                                  href={t.href}
                                                  target="_blank"
                                                  rel="noopener noreferrer"
                                                  onClick={(e) =>
                                                    e.stopPropagation()
                                                  }
                                                  className={
                                                    cls +
                                                    " underline decoration-current/30 underline-offset-2"
                                                  }
                                                >
                                                  {ar
                                                    ? tagLabel(t.text)
                                                    : t.text}{" "}
                                                  ↗
                                                </a>
                                              ) : (
                                                <span
                                                  key={
                                                    ar
                                                      ? tagLabel(t.text)
                                                      : t.text
                                                  }
                                                  dir="auto"
                                                  className={cls}
                                                >
                                                  {ar
                                                    ? tagLabel(t.text)
                                                    : t.text}
                                                </span>
                                              );
                                            })}
                                          </div>
                                        )}
                                        {i.summary && (
                                          <span
                                            dir="auto"
                                            className="mt-1 block text-sm font-normal leading-snug text-ink-2 sm:text-base"
                                          >
                                            {i.kind === "lesson" &&
                                            i.summary.length <= 160
                                              ? i.summary
                                                  .replace(/\\n/g, " ")
                                                  .replace(/\s+/g, " ")
                                                  .trim()
                                              : shortSummary(i.summary)}
                                          </span>
                                        )}
                                      </motion.div>
                                    )}
                                  </AnimatePresence>
                                </div>
                                <button
                                  type="button"
                                  aria-label={
                                    tr(
                                      "Teacher notes for ",
                                      "ملاحظات المعلّم حول ",
                                    ) +
                                    i.title +
                                    (parent && needsReview(i)
                                      ? tr(
                                          " · Source needs review",
                                          " · المصدر بحاجة إلى مراجعة",
                                        )
                                      : "")
                                  }
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setNote(i);
                                  }}
                                  className={
                                    "relative grid size-12 shrink-0 place-items-center rounded-full text-ink-2"
                                  }
                                >
                                  <SchoolIcon name="notes" cls="size-6" />
                                  {parent && needsReview(i) && (
                                    <span
                                      title={tr(
                                        "Source needs review",
                                        "المصدر بحاجة إلى مراجعة",
                                      )}
                                      className="absolute right-1 top-1 h-2.5 w-2.5 rounded-full bg-orange ring-2 ring-white"
                                    />
                                  )}
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      )}
                      {s.items.length === 0 &&
                        ((s.key === "review" && !previousPlan) ||
                          (s.key === "prepare" && !currentPlan)) && (
                          <p
                            key="unavailable"
                            className="mt-2 text-sm text-ink-2"
                          >
                            {tr(
                              "Weekly plan not available.",
                              "الخطة الأسبوعية غير متاحة.",
                            )}
                          </p>
                        )}
                    </motion.section>
                  );
                })}
              </div>
              {own.filter(
                (i) => i.kind === "material" && i.week_start === start,
              ).length > 0 && (
                <section className="mt-4 rounded-2xl border border-line/60 bg-paper p-4 sm:p-5">
                  <h2 className="font-display text-xl font-extrabold text-ink-2">
                    {tr("Bring to School", "أحضر إلى المدرسة")}
                  </h2>
                  {own
                    .filter(
                      (i) => i.kind === "material" && i.week_start === start,
                    )
                    .map((i) => (
                      <p
                        key={i.id}
                        dir="auto"
                        className="mt-2 whitespace-pre-wrap text-base font-medium leading-relaxed text-ink-2"
                      >
                        {material(i)}
                      </p>
                    ))}
                </section>
              )}

              <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
                <div className="flex min-w-0">
                  <motion.button
                    data-motion-press
                    whileTap={TAP}
                    disabled={pending.length > 0}
                    onClick={() =>
                      offset !== 0 || !allChecked ? back() : void finish()
                    }
                    className={
                      primary +
                      " w-auto max-w-full sm:!text-xl " +
                      (!allChecked || offset !== 0 ? "pp-alt" : "")
                    }
                  >
                    {!allChecked && total > 0 && offset === 0 && (
                      <Mark name="pause" />
                    )}
                    {offset !== 0 || !total
                      ? tr("Back", "رجوع")
                      : subject !== null && subjectComplete(subject)
                        ? tr("Done", "تم")
                        : allChecked
                          ? tr("Complete", "إنهاء")
                          : tr("Finish Later", "أكمل لاحقًا")}
                  </motion.button>
                </div>
                <div
                  className="flex shrink-0 items-center justify-end gap-2"
                  aria-label={tr(
                    "Weekly plan attachments",
                    "مرفقات الخطة الأسبوعية",
                  )}
                >
                  {[previousPlan, currentPlan].map((plan, index) => (
                    <WeekAttachment
                      key={index}
                      plan={plan}
                      week={
                        index === 0
                          ? tr("Last week", "الأسبوع الماضي")
                          : tr("This week", "هذا الأسبوع")
                      }
                    />
                  ))}
                  {parent && (
                    <button
                      type="button"
                      aria-label={tr("Import comments", "ملاحظات الاستيراد")}
                      title={tr("Import comments", "ملاحظات الاستيراد")}
                      className={"relative " + attachmentClass}
                      onClick={() =>
                        setNote(
                          lesson(
                            "review",
                            tr("Import review", "مراجعة الاستيراد"),
                            "",
                            "",
                            reviewComments
                              .map(
                                (p) =>
                                  tr("Week ", "الأسبوع ") +
                                  p.week +
                                  "\n" +
                                  p.comments.join("\n"),
                              )
                              .join("\n\n") ||
                              tr("No import comments.", "لا توجد ملاحظات."),
                          ),
                        )
                      }
                    >
                      <SchoolIcon name="notes" cls="h-5 w-5" />
                      {reviewComments.length > 0 && (
                        <span
                          aria-hidden
                          className="absolute right-1 top-1 h-2.5 w-2.5 rounded-full bg-orange ring-2 ring-white"
                        />
                      )}
                    </button>
                  )}
                </div>
              </div>
            </>
          ))}

        <AnimatePresence>
          {note && (
            <motion.div
              key="notes"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={QUICK}
              className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4"
              onClick={() => setNote(null)}
            >
              <motion.section
                role="dialog"
                aria-modal="true"
                aria-label={tr("Teacher notes", "ملاحظات المعلّم")}
                initial={{
                  scale: reduced ? 1 : 0.985,
                  y: reduced ? 0 : 8,
                  opacity: 0,
                }}
                animate={{ scale: 1, y: 0, opacity: 1 }}
                exit={{
                  scale: reduced ? 1 : 0.99,
                  y: reduced ? 0 : 4,
                  opacity: 0,
                }}
                transition={SMOOTH}
                className="max-h-[85dvh] w-full max-w-lg overflow-auto rounded-3xl bg-white p-5 shadow-xl"
                onClick={(e) => e.stopPropagation()}
              >
                <div
                  key="notes-heading"
                  className="flex items-center gap-2 text-ink-2"
                >
                  <SchoolIcon name="notes" cls="h-6 w-6" />
                  <h2 className="font-display text-xl font-extrabold">
                    {note.id === "review"
                      ? tr("Import comments", "ملاحظات الاستيراد")
                      : tr("Teacher notes", "ملاحظات المعلّم")}
                  </h2>
                </div>
                <h3
                  key="notes-title"
                  dir="auto"
                  className="mt-3 font-display text-xl font-extrabold"
                >
                  {note.title}
                </h3>
                <TeacherNotes key="notes-content" notes={note.notes} />
              </motion.section>
            </motion.div>
          )}
        </AnimatePresence>
        {celebration && (
          <div
            className="smooth-backdrop fixed inset-0 z-50 grid place-items-center bg-black/40 p-4"
            onClick={() => setCelebration(null)}
          >
            <motion.div
              onClick={(e) => e.stopPropagation()}
              role="dialog"
              aria-modal="true"
              initial={{ scale: reduced ? 1 : 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              className="grid w-full max-w-sm gap-3 rounded-3xl bg-white p-5 text-center shadow-xl"
            >
              <Celebration
                heading={
                  celebration.weekly
                    ? tr("Amazing week!", "أسبوع رائع!")
                    : tr("Well done!", "أحسنت!")
                }
              >
                {nameOf(celebration.name)} · {tr("Week ", "الأسبوع ")}
                {weekNumber}
              </Celebration>
              <div className="pp-tick mx-auto" aria-hidden="true">
                ✓
              </div>
              <p className="text-lg font-bold">
                {celebration.weekly
                  ? tr(
                      "You finished studying this week!",
                      "أنهيت دراسة هذا الأسبوع!",
                    )
                  : tr("You finished ", "أنهيت ") +
                    nameOf(celebration.name) +
                    "!"}
              </p>
              <button className="pp-main" onClick={() => setCelebration(null)}>
                {tr("Done", "تم")}
              </button>
            </motion.div>
          </div>
        )}
      </div>
    </main>
  );
}
const attachmentClass =
  "inline-grid size-12 shrink-0 place-items-center rounded-full border border-line bg-white text-xs font-bold text-ink-2 shadow-sm";
function WeekAttachment({
  plan,
  week,
}: {
  plan: Plan | undefined;
  week: string;
}) {
  const match = plan?.source_url?.match(
    /^https:\/\/drive\.google\.com\/file\/d\/([\w-]+)(?:[/?#]|$)/,
  );
  const id = match?.[1];
  const [open, setOpen] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (!open) return;
    const node = dialog.current;
    node?.showModal();
    return () => node?.close();
  }, [open]);
  const ar = useLang()[0] === "ar";
  const label = ar
    ? plan
      ? "خطة الأسبوع " + plan.week_number + " (" + week + ")"
      : "خطة " + week + " غير متاحة"
    : plan
      ? `Week ${plan.week_number} plan (${week})`
      : `${week} plan not available`;
  const text = ar
    ? "أ" + (plan?.week_number ?? "—")
    : plan
      ? `W${plan.week_number}`
      : "W—";
  return id ? (
    <>
      <button
        type="button"
        className={attachmentClass}
        aria-label={label}
        title={label}
        onClick={() => setOpen(true)}
      >
        {text}
      </button>
      {open && (
        <dialog
          ref={dialog}
          aria-label={label}
          className="pp-plan"
          onClose={() => setOpen(false)}
          onClick={(e) => {
            if (e.target === e.currentTarget) dialog.current?.close();
          }}
        >
          <div>
            <header>
              <strong>{label}</strong>
              <a
                href={plan?.source_url}
                target="_blank"
                rel="noopener noreferrer"
              >
                {ar ? "فتح في Drive" : "Open in Drive"}
              </a>
              <button
                type="button"
                className="pp-round"
                aria-label={ar ? "إغلاق الخطة" : "Close plan"}
                onClick={() => dialog.current?.close()}
              >
                <Mark name="close" />
              </button>
            </header>
            <iframe
              title={label}
              referrerPolicy="no-referrer"
              src={"https://drive.google.com/file/d/" + id + "/preview"}
            />
          </div>
        </dialog>
      )}
    </>
  ) : (
    <span
      className={attachmentClass + " opacity-40"}
      aria-label={label}
      title={label}
    >
      {text}
    </span>
  );
}
function SchoolIcon({ name, cls }: { name: string; cls: string }) {
  const paths: Record<string, string> = {
    review: "M3 12a9 9 0 1 0 2.7-6.4L3 8m0-5v5h5m4-1v5l3 2",
    prepare:
      "M12 6c-3-2-6-2-9-1v14c3-1 6-1 9 1 3-2 6-2 9-1V5c-3-1-6-1-9 1zm0 0v14",
    homework: "M8 5H5v16h14V5h-3M8 3h8v4H8zM8 12l2 2 4-4m-6 8h8",
    assessment: "M2 9l10-5 10 5-10 5L2 9zm4 2v6c3 3 9 3 12 0v-6m4-2v7",
    notes: "M6 3h9l4 4v14H5V3h1m9 0v5h4M8 12h8m-8 4h8",
    check: "m5 12 4 4L19 6",
    "double-check": "m2 12 4 4L16 6m-5 10L21 6",
    cross: "m6 6 12 12M18 6 6 18",
    down: "m6 9 6 6 6-6",
    up: "m6 15 6-6 6 6",
    back: "m14 6-6 6 6 6",
  };
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.65"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={cls}
    >
      <path d={paths[name] || paths.notes} />
    </svg>
  );
}
function shortSummary(t: string) {
  const clean = t
    .replace(/\\n/g, " ")
    .replace(/\b(?:pp|pg)\.?\s*:?\s*(?=\d)/gi, "p. ")
    .replace(/^\s*(?:\d+\.\s*)?(?:Outcome:|Objectives?:)\s*/i, "")
    .replace(/^(?:Students?|The students?) will be able to\s+/i, "")
    .replace(/^(?:Students?|The students?) will\s+/i, "");
  const first = clean.split(/(?<=\.)\s+/)[0];
  const out = first.charAt(0).toUpperCase() + first.slice(1);
  return out.length > 135
    ? out.slice(0, 132).replace(/\s+\S*$/, "") + "…"
    : out;
}

function ProgressRing({ value }: { value: number }) {
  const color = value === 100 ? "#1E8E4E" : "#C87918";
  return (
    <span
      role="img"
      aria-label={
        useLang()[0] === "ar"
          ? "أنجزت " + value + "٪"
          : value + " percent complete"
      }
      className="block size-5 sm:size-7"
    >
      <svg viewBox="0 0 32 32" className="h-full w-full" aria-hidden="true">
        <circle
          cx="16"
          cy="16"
          r="12"
          stroke="currentColor"
          opacity=".10"
          strokeWidth="5.5"
          fill="none"
        />
        <circle
          cx="16"
          cy="16"
          r="12"
          pathLength="100"
          strokeWidth="5.5"
          strokeLinecap="round"
          fill="none"
          strokeDasharray="100 100"
          transform="rotate(-90 16 16)"
          className="smooth-ring"
          style={{
            stroke: color,
            strokeDashoffset: 100 - value,
            opacity: value > 0 ? 1 : 0,
          }}
        />
      </svg>
    </span>
  );
}
function TeacherNotes({ notes }: { notes: string }) {
  return (
    <div className="mt-4 space-y-2 rounded-2xl bg-kid p-4 text-base leading-relaxed">
      {notes
        .replace(/\\n/g, "\n")
        .split("\n")
        .map((line, i) => {
          if (!line.trim()) return <div key={i} className="h-2" />;
          const label = line.match(
            /^(\s*(?:[●•]\s*)?(?:\d+\.\s*)?(?:Topic(?:\s+\d+)?|Unit(?:\s+\d+)?|Lesson(?:\s+\d+(?:[-–]\d+)?)?|Core Concept(?:\s+\d+)?|Objectives?|Learning Objectives?|Outcome|Student Outcome|Textbook(?: pages?)?|Student book|Workbook(?: pages?)?|Pages?|Pp?\.?|Assigned Date|Due Date|Materials|Booklet|IXL|الوحدة(?:\s+\S+)?|الدرس(?:\s+\S+)?|المكون|الصفحة|الصفحات|الأهداف|الأدوات المطلوبة)\s*[:：–—-]\s*)/i,
          );
          const page =
            /^\s*(?:Pp?\.?\s*[:.]?\s*\d|(?:Textbook|Workbook|Student book)\s+(?:pages?|p\.?))/i.test(
              line,
            );
          const objective =
            /^\s*(?:\d+\.\s*)?(?:Students? will|Learning objectives|Outcome|Objectives?)/i.test(
              line,
            );
          return (
            <p
              dir="auto"
              key={i}
              className={
                "whitespace-pre-wrap " +
                (page
                  ? "rounded-lg bg-white/80 px-2 py-1 font-semibold text-blue"
                  : objective
                    ? "border-s-2 border-green/40 ps-3"
                    : "")
              }
            >
              {label ? (
                <>
                  <strong className="font-extrabold text-blue">
                    {label[0]}
                  </strong>
                  {line.slice(label[0].length)}
                </>
              ) : (
                line
              )}
            </p>
          );
        })}
    </div>
  );
}

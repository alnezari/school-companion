"use client";
import { useEffect, useState, useRef, useCallback } from "react";
import { motion, AnimatePresence, useReducedMotion } from "motion/react";
import { kidBtn } from "@/components/KidTop";
import { enter, TAP, SMOOTH, QUICK } from "@/lib/motion";
import Link from "next/link";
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

const subjects = [
  ["Mathematics", "🧮", "#326CC7", "#EAF1FC"],
  ["English", "🔤", "#7953B4", "#F2EDFA"],
  ["Arabic", "📖", "#A66B25", "#FCF1E1"],
  ["Science", "🔬", "#25866A", "#E8F5EF"],
  ["AI", "🤖", "#357C95", "#E8F3F8"],
  ["Islamic Studies", "🕌", "#49834A", "#EDF5E7"],
  ["ANOOS", "🌱", "#387C75", "#E7F3F0"],
  ["Art", "🎨", "#AE4F80", "#FBEAF3"],
  ["PE", "⚽", "#63758B", "#EBF0F6"],
  ["HERO", "⭐", "#957023", "#FFF5DC"],
];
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
export default function SchoolV2() {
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
        if (revision.current === id && !silent)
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
    document.addEventListener("visibilitychange", refresh);
    return () => document.removeEventListener("visibilitychange", refresh);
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
  async function save(key: string, value: boolean, session = false) {
    const dbKey = session ? "session:" + key : key;
    if (!uid || pendingRef.current.has(dbKey)) return false;
    revision.current++;
    pendingRef.current.add(dbKey);
    setPending([...pendingRef.current]);
    setError("");
    const setter = session ? setSessions : setChecked;
    const apply = (v: boolean) =>
      setter((old) =>
        v ? [...new Set([...old, key])] : old.filter((x) => x !== key),
      );
    apply(value);
    try {
      const { error: e } = await supabase().from("school_v2_progress").upsert({
        user_id: uid,
        item_key: dbKey,
        completed: value,
        updated_at: new Date().toISOString(),
      });
      if (e) throw e;
      return true;
    } catch {
      apply(!value);
      setError("Progress could not be saved. Please try again.");
      return false;
    } finally {
      if (scope) currentWeek.invalidate(scope);
      pendingRef.current.delete(dbKey);
      setPending([...pendingRef.current]);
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
  const own = items.filter((i) => i.subject === selected?.[0]),
    currentPlan = plans.find((p) => p.week_start === start),
    previousPlan = plans.find((p) => p.week_start === previous);
  const core = !!selected && isCoreSubject(selected[0]),
    work = subjectWork(items, selected?.[0] || "", start);
  const sections = [
    {
      title: "Last week",
      color: "#268A68",
      key: "review",
      items: work.review,
      checkable: core,
    },
    {
      title: "This week",
      color: "#326CC7",
      key: "prepare",
      items: work.prepare,
      checkable: core,
    },
    {
      title: "Homework",
      color: "#B77829",
      key: "homework",
      items: work.homework,
      checkable: true,
    },
    {
      title: "Quizzes & exams",
      color: "#7953B4",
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
      name: "Lessons",
      emoji: "📚",
      color: "text-blue",
      keys: totals.filter((k) => k.startsWith("prepare:")),
    },
    {
      name: "Homework",
      emoji: "📝",
      color: "text-orange",
      keys: totals.filter((k) => k.startsWith("homework:")),
    },
    {
      name: "Quizzes & exams",
      emoji: "🎓",
      color: "text-[#7953B4]",
      keys: totals.filter((k) => k.startsWith("assessment:")),
    },
  ].map((s) => ({
    ...s,
    count: s.keys.length,
    remaining: s.keys.filter((k) => !checked.includes(k)).length,
  }));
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
    if (await save(sessionKey, true, true)) {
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
    const ok = await save(key, value);
    if (ok && !value && sessions.includes(sessionKey))
      await save(sessionKey, false, true);
  }
  async function checkAll(section: string) {
    if (!parent || offset !== 0 || !uid || pendingRef.current.size) return;
    const group = sections.find((s) => s.key === section);
    if (!group?.checkable || !group.items.length) return;
    const groupKeys = group.items.map((i) => keyFor(section, i.id));
    const value = !groupKeys.every((k) => checked.includes(k));
    const changed = groupKeys.filter((k) => checked.includes(k) !== value);
    const resetSession = !value && sessions.includes(sessionKey);
    const dbKeys = resetSession
      ? [...changed, "session:" + sessionKey]
      : changed;
    revision.current++;
    dbKeys.forEach((k) => {
      pendingRef.current.add(k);
    });
    setPending([...pendingRef.current]);
    setError("");
    try {
      const updated_at = new Date().toISOString();
      const rows = changed.map((k) => ({
        user_id: uid,
        item_key: k,
        completed: value,
        updated_at,
      }));
      if (resetSession)
        rows.push({
          user_id: uid,
          item_key: "session:" + sessionKey,
          completed: false,
          updated_at,
        });
      const { error: e } = await supabase()
        .from("school_v2_progress")
        .upsert(rows);
      if (e) throw e;
      setChecked((old) =>
        value
          ? [...new Set([...old, ...changed])]
          : old.filter((k) => !groupKeys.includes(k)),
      );
      if (resetSession)
        setSessions((old) => old.filter((k) => k !== sessionKey));
    } catch {
      setError("Progress could not be saved. Please try again.");
    } finally {
      if (scope) currentWeek.invalidate(scope);
      dbKeys.forEach((k) => pendingRef.current.delete(k));
      setPending([...pendingRef.current]);
    }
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
    dateLabel = ready ? weekLabel(start) : "\u00a0";

  const weekControl = (
    <div
      className="flex min-w-0 items-center justify-center gap-1 text-sm font-semibold text-ink-2 sm:text-base"
      aria-label="School week"
    >
      {parent && (
        <button
          aria-label="Previous week"
          className="grid h-8 w-8 shrink-0 place-items-center rounded-full hover:bg-white/60 disabled:opacity-25"
          disabled={!ready || !hasEarlier}
          onClick={() => updateView(subject, offset - 1, true)}
        >
          <SchoolIcon name="back" cls="h-4 w-4" />
        </button>
      )}
      <motion.div
        key={offset}
        initial={reduced ? false : { opacity: 0.65, y: 3 }}
        animate={{ opacity: 1, y: 0 }}
        transition={SMOOTH}
        className="flex min-w-[112px] flex-col items-center gap-0.5 text-center leading-tight"
      >
        <span className="font-display text-lg font-extrabold tabular-nums text-ink sm:text-2xl">
          {weekNumber == null ? "School week" : `Week ${weekNumber}`}
        </span>
        <span className="whitespace-nowrap text-xs font-medium tabular-nums text-ink-2 sm:text-sm">
          {dateLabel}
        </span>
        {offset < 0 && (
          <span
            role="status"
            className="inline-flex items-center gap-1 rounded-full bg-white/80 px-2 py-0.5 text-[11px] font-medium text-ink-2"
          >
            <SchoolIcon name="review" cls="h-3 w-3" />
            Previous week
          </span>
        )}
      </motion.div>
      {parent && (
        <button
          aria-label="Next week"
          className="grid h-8 w-8 shrink-0 place-items-center rounded-full hover:bg-white/60 disabled:opacity-25"
          disabled={offset === 0}
          onClick={() => updateView(subject, Math.min(0, offset + 1), true)}
        >
          <SchoolIcon name="back" cls="h-4 w-4 rotate-180" />
        </button>
      )}
    </div>
  );
  return (
    <main className="min-h-dvh bg-kid px-3 pb-8 pt-4 sm:px-6 lg:px-10">
      <div className="mx-auto max-w-5xl">
        {!selected ? (
          <header className="relative">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <h1 className="font-display text-3xl font-extrabold sm:text-4xl">
                  MySchool 🎒
                </h1>
                <p className="text-base text-ink-2 sm:text-lg">
                  Ready to learn, Taym?
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                {parentButton}
                <Link
                  href="/"
                  aria-label="Home"
                  className={kidBtn + " w-12 !px-0"}
                >
                  🏠
                </Link>
              </div>
            </div>
            <div className="mt-1 flex justify-center">{weekControl}</div>
          </header>
        ) : (
          <header className="flex items-start justify-between gap-2">
            <button
              onClick={back}
              className={kidBtn + " !px-3"}
              aria-label="Back to subjects"
            >
              <SchoolIcon name="back" cls="h-6 w-6" />
            </button>
            <div className="min-w-0 flex-1 text-center">
              <h1 className="font-display text-2xl font-extrabold leading-tight sm:text-4xl">
                {selected[1]} {selected[0]}
              </h1>
              {weekControl}
            </div>
            {parentButton}
          </header>
        )}
        {error && (
          <div
            role="alert"
            className="my-3 rounded-xl bg-red-soft p-3 text-red"
          >
            {error}{" "}
            <button className="underline" onClick={() => void load()}>
              Retry
            </button>
          </div>
        )}
        {!ready && !error && (
          <p className="p-5 text-center font-semibold">Loading school plans…</p>
        )}
        {ready &&
          (!selected ? (
            <div className="mt-3 space-y-3">
              <div className="rounded-3xl bg-white p-2.5 shadow-sm sm:p-4">
                <div className="grid grid-cols-3 gap-2 sm:gap-3">
                  {summaryCounts.map((s) => (
                    <div
                      key={s.name}
                      className="flex min-w-0 flex-col items-center justify-center gap-1 rounded-2xl bg-white py-2 text-center sm:flex-row sm:gap-3 sm:py-3"
                    >
                      <span
                        aria-hidden="true"
                        className="shrink-0 text-3xl sm:text-4xl lg:text-5xl"
                      >
                        {s.emoji}
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-baseline justify-center gap-1 whitespace-nowrap">
                          <span
                            className={
                              "font-display text-2xl font-extrabold tabular-nums sm:text-4xl " +
                              s.color
                            }
                          >
                            {s.remaining}
                          </span>
                          <span className="text-xs font-semibold text-ink-2/70 sm:text-base">
                            / {s.count}
                          </span>
                        </div>
                        <span className="block text-xs font-semibold text-ink-2 sm:text-sm">
                          {s.name}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
                <div className="my-2.5 border-t border-line/50 sm:my-3" />
                <div className="grid grid-cols-3 gap-2 sm:gap-3">
                  {subjects.slice(0, 6).map((s, i) => {
                    const keys = tasksFor(s[0]),
                      pct = keys.length
                        ? Math.round(
                            (100 *
                              keys.filter((k) => checked.includes(k)).length) /
                              keys.length,
                          )
                        : 0;
                    const work = subjectWork(items, s[0], start);
                    return (
                      <motion.button
                        data-motion-press
                        key={s[0]}
                        {...enter(i)}
                        whileTap={TAP}
                        onClick={() => openSubject(i)}
                        style={{ backgroundColor: s[3], color: s[2] }}
                        className="relative flex min-h-32 min-w-0 flex-col items-center justify-center gap-1.5 rounded-2xl px-1 pb-2.5 pt-5 text-center shadow-sm sm:min-h-36 sm:p-4"
                      >
                        <span className="absolute right-1.5 top-1.5 sm:right-2 sm:top-2">
                          <ProgressRing value={pct} />
                        </span>
                        <span className="text-4xl sm:text-5xl">{s[1]}</span>
                        <span className="font-display text-sm font-extrabold leading-tight sm:text-xl">
                          {s[0]}
                        </span>
                        <div className="mt-0.5 flex w-full min-w-0 items-center justify-center gap-0.5 sm:gap-1.5">
                          {[
                            {
                              name: "Lessons",
                              icon: "prepare",
                              count: work.prepare.length,
                            },
                            {
                              name: "Homework",
                              icon: "homework",
                              count: work.homework.length,
                            },
                            {
                              name: "Quizzes & exams",
                              icon: "assessment",
                              count: work.assessment.length,
                            },
                          ].map((c) => (
                            <span
                              key={c.name}
                              title={c.name + ": " + c.count}
                              aria-label={c.name + ": " + c.count}
                              className="inline-flex min-w-0 shrink-0 items-center justify-center gap-0.5 rounded-full bg-white/80 px-[4px] py-1 text-[10px] font-medium leading-none tabular-nums sm:gap-1 sm:px-2 sm:text-sm"
                            >
                              <SchoolIcon
                                name={c.icon}
                                cls="h-3 w-3 sm:h-4 sm:w-4"
                              />
                              {c.count}
                            </span>
                          ))}
                        </div>
                      </motion.button>
                    );
                  })}
                </div>
              </div>
              <div className="rounded-3xl bg-white p-2.5 shadow-sm sm:p-4">
                <div className="grid grid-cols-4 gap-2 sm:gap-3">
                  {subjects.slice(6).map((s, j) => (
                    <motion.button
                      data-motion-press
                      key={s[0]}
                      {...enter(j + 6)}
                      whileTap={TAP}
                      onClick={() => openSubject(j + 6)}
                      style={{ backgroundColor: s[3], color: s[2] }}
                      className="flex min-h-32 min-w-0 flex-col items-center justify-center gap-1.5 rounded-2xl px-1 py-2 text-center shadow-sm sm:min-h-36"
                    >
                      <span className="text-3xl sm:text-5xl">{s[1]}</span>
                      <span className="font-display text-xs font-extrabold leading-tight sm:text-xl">
                        {s[0]}
                      </span>
                    </motion.button>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <>
              {total > 0 && (
                <div className="mx-auto mt-4 flex max-w-2xl items-center gap-3 px-2 sm:px-4">
                  <div
                    role="progressbar"
                    aria-label="Study progress"
                    aria-valuenow={total ? Math.round((done / total) * 100) : 0}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    className="h-2.5 flex-1 overflow-hidden rounded-full bg-green-soft"
                  >
                    <motion.div
                      className="h-full rounded-full bg-green"
                      initial={false}
                      animate={{
                        width: (total ? (100 * done) / total : 0) + "%",
                      }}
                      transition={reduced ? { duration: 0 } : SMOOTH}
                    />
                  </div>
                  <strong className="min-w-10 text-end font-display text-base font-extrabold tabular-nums text-green">
                    {total ? Math.round((done / total) * 100) : 0}%
                  </strong>
                </div>
              )}
              <div className="mt-4 grid gap-3">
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
                      className="overflow-hidden rounded-3xl bg-white p-4 shadow-sm sm:p-5"
                    >
                      <div key="header" className="flex items-center gap-2">
                        <div className="flex min-w-0 flex-1 items-center gap-3">
                          <span
                            className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl"
                            style={{
                              background: s.color + "15",
                              color: s.color,
                            }}
                          >
                            <SchoolIcon name={s.key} cls="h-7 w-7" />
                          </span>
                          <div className="min-w-0 flex-1">
                            <h2 className="font-display text-2xl font-extrabold">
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
                                  (complete ? "Uncheck all " : "Check all ") +
                                  s.title
                                }
                                aria-pressed={complete}
                                title={
                                  (complete ? "Uncheck all " : "Check all ") +
                                  s.title
                                }
                                className={
                                  "grid h-10 w-10 shrink-0 place-items-center rounded-full disabled:opacity-40 " +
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
                                "min-w-[52px] shrink-0 rounded-full px-2.5 py-1 text-center font-display text-base font-semibold tabular-nums " +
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
                          className="mt-3 divide-y divide-black/5 rounded-2xl px-3 sm:px-4"
                          style={{ background: s.color + "0B" }}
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
                                        complete ? "Completed" : "Not completed"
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
                                          "Complete " + presentation.title
                                        }
                                        disabled={
                                          offset !== 0 || pending.includes(key)
                                        }
                                        onClick={() =>
                                          void toggleTask(s.key, i.id)
                                        }
                                        className={
                                          "mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-full border-2 transition-colors sm:h-9 sm:w-9 " +
                                          (complete
                                            ? "border-green bg-green text-white"
                                            : "border-line bg-white text-transparent")
                                        }
                                      >
                                        <span
                                          className={
                                            "smooth-check inline-grid place-items-center " +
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
                                                  key={t.text}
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
                                                  {t.text} ↗
                                                </a>
                                              ) : (
                                                <span
                                                  key={t.text}
                                                  dir="auto"
                                                  className={cls}
                                                >
                                                  {t.text}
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
                                    "Teacher notes for " +
                                    i.title +
                                    (parent && needsReview(i)
                                      ? " · Source needs review"
                                      : "")
                                  }
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setNote(i);
                                  }}
                                  className={
                                    "relative grid shrink-0 place-items-center rounded-full bg-white/90 text-ink-2 " +
                                    (complete ? "h-8 w-8" : "h-10 w-10")
                                  }
                                >
                                  <SchoolIcon
                                    name="notes"
                                    cls={complete ? "h-4 w-4" : "h-5 w-5"}
                                  />
                                  {parent && needsReview(i) && (
                                    <span
                                      title="Source needs review"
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
                            Weekly plan not available.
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
                    Bring to School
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
                        {i.notes
                          .replace(/\\n/g, "\n")
                          .replace(
                            /^\s*(?:Materials|الأدوات المطلوبة)\s*:\s*/i,
                            "",
                          )
                          .replace(/,{2,}/g, ",")
                          .replace(/,\s*/g, ", ")
                          .trim() || i.title}
                      </p>
                    ))}
                </section>
              )}

              <div className="mt-5 grid grid-cols-1 items-center gap-3 sm:grid-cols-[1fr_auto_1fr]">
                <div className="flex min-w-0 justify-center sm:col-start-2">
                  <motion.button
                    data-motion-press
                    whileTap={TAP}
                    disabled={pending.length > 0}
                    onClick={() =>
                      offset !== 0 || !allChecked ? back() : void finish()
                    }
                    className={
                      primary +
                      " w-auto min-w-[148px] max-w-full !px-6 !text-lg sm:!px-8 sm:!text-xl " +
                      (!allChecked || offset !== 0
                        ? "!bg-[#52636C] !text-white"
                        : "")
                    }
                  >
                    {offset !== 0 || !total
                      ? "Back"
                      : subject !== null && subjectComplete(subject)
                        ? "Done"
                        : allChecked
                          ? "Complete"
                          : "Finish Later"}
                  </motion.button>
                </div>
                <div
                  className="flex shrink-0 items-center justify-end gap-1.5 sm:gap-2"
                  aria-label="Weekly plan attachments"
                >
                  {[previousPlan, currentPlan].map((plan, index) => (
                    <WeekAttachment
                      key={index}
                      plan={plan}
                      week={index === 0 ? "Last week" : "This week"}
                    />
                  ))}
                  {parent && (
                    <button
                      type="button"
                      aria-label="Import comments"
                      title="Import comments"
                      className={"relative " + attachmentClass}
                      onClick={() =>
                        setNote(
                          lesson(
                            "review",
                            "Import review",
                            "",
                            "",
                            reviewComments
                              .map(
                                (p) =>
                                  "Week " +
                                  p.week +
                                  "\n" +
                                  p.comments.join("\n"),
                              )
                              .join("\n\n") || "No import comments.",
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
                aria-label="Teacher notes"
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
                    {note.id === "review" ? "Import comments" : "Teacher notes"}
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
              <div className="rounded-2xl bg-green-soft p-5">
                <div className="text-5xl">
                  {celebration.weekly ? "🏆" : "🎉"}
                </div>
                <h2 className="mt-2 font-display text-2xl font-extrabold text-green">
                  {celebration.weekly ? "Congratulations!" : "Well done!"}
                </h2>
                <p className="mt-2 text-lg font-semibold">
                  {celebration.weekly
                    ? "You finished studying this week!"
                    : "You finished " + celebration.name + "!"}
                </p>
              </div>
            </motion.div>
          </div>
        )}
      </div>
    </main>
  );
}
const attachmentClass =
  "inline-grid h-10 w-10 sm:h-11 sm:w-11 shrink-0 place-items-center rounded-full border border-line bg-white text-xs font-bold text-ink-2 shadow-sm";
function WeekAttachment({
  plan,
  week,
}: {
  plan: Plan | undefined;
  week: string;
}) {
  let href: string | undefined;
  if (plan?.source_url) {
    try {
      const url = new URL(plan.source_url);
      if (url.protocol === "https:" && url.hostname === "drive.google.com")
        href = url.href;
    } catch {}
  }
  const label = plan
    ? `Week ${plan.week_number} plan (${week})`
    : `${week} plan not available`;
  const text = plan ? `W${plan.week_number}` : "W—";
  return href ? (
    <a
      className={attachmentClass}
      aria-label={label}
      title={label}
      href={href}
      target="_blank"
      rel="noopener noreferrer"
    >
      {text}
    </a>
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
      strokeWidth="1.8"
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
      aria-label={value + " percent complete"}
      className="block h-7 w-7 sm:h-8 sm:w-8"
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

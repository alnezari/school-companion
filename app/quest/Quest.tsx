"use client";
import { adventures, type Progress } from "@/lib/quest/read";
import type { SessionScope } from "@/lib/launch";
import { Pilot, Celebration } from "@/components/Pilot";
import { useLang } from "@/lib/lang";
import { useEffect, useState, useRef, useCallback } from "react";
import { Mark, KidTop, kidBtn } from "@/components/KidTop";

import { AdminLock } from "@/components/AdminMode";
import catalog from "@/lib/quest/catalog.json";
import { badgeEmoji, fluentArt } from "@/lib/quest/artwork";

const categories: Record<string, string> = {
  space: "Space",
  earth: "Earth",
  weather: "Weather",
  oceans: "Oceans",
  animals: "Animals",
  plants: "Plants",
  environment: "Environment",
  physics: "Physics",
  chemistry: "Chemistry",
  engineering: "Engineering",
  technology: "Technology",
  transport: "Transport",
  making: "Making",
  geography: "Geography",
  history: "History",
  cultures: "Cultures",
  arts: "Arts",
  body: "Body",
  nutrition: "Nutrition",
  cooking: "Cooking",
  home: "Life Skills",
  money: "Money",
  safety: "Safety",
  thinking: "Thinking",
  communication: "Communication",
  character: "Emotions",
  community: "Community",
};
type Badge = (typeof catalog)[number]["badges"][number];
const PAGE_SIZE = 12;
const all = catalog.flatMap((c) => c.badges);
const medals: Record<string, [string, string]> = {
  gold: ["#d97706", "#fde68a"],
  violet: ["#7c3aed", "#ddd6fe"],
  blue: ["#2563eb", "#bfdbfe"],
  green: ["#059669", "#a7f3d0"],
  rose: ["#e11d48", "#fecdd3"],
};
function BadgeArt({
  id,
  earned = false,
  large = false,
  compact = false,
  percent = 0,
  color = "gold",
}: {
  id: string;
  earned?: boolean;
  large?: boolean;
  compact?: boolean;
  percent?: number;
  color?: string;
}) {
  const medal = medals[color] ?? medals.gold;
  const emoji = badgeEmoji[id] ?? "🧭",
    art = fluentArt[emoji];
  return (
    <span
      className={`smooth-badge-ring relative mx-auto grid shrink-0 place-items-center rounded-full ${large ? "h-36 w-36" : compact ? "h-20 w-20 sm:h-24 sm:w-24" : "h-28 w-28"}`}
      style={
        {
          "--badge-progress": percent + "%",
          background: earned
            ? medal[0]
            : "conic-gradient(#8b5cf6 var(--badge-progress), #e2e8f0 0)",
        } as React.CSSProperties
      }
    >
      <span
        className="absolute inset-[5px] grid place-items-center rounded-full"
        style={{
          background: earned
            ? `linear-gradient(145deg,white,${medal[1]})`
            : "linear-gradient(145deg,white,#eef2ff)",
        }}
      >
        {art ? (
          <img alt="" src={art} className="h-[68%] w-[68%] object-contain" />
        ) : (
          <span
            aria-hidden
            className={large ? "text-6xl" : compact ? "text-4xl" : "text-5xl"}
          >
            {emoji}
          </span>
        )}
      </span>
      {earned && (
        <span
          aria-hidden="true"
          className="absolute -bottom-1 -right-1 grid h-7 w-7 place-items-center rounded-full border-2 border-white bg-green-600 text-sm font-bold text-white"
        >
          ✓
        </span>
      )}
    </span>
  );
}
async function post(body: Record<string, unknown>) {
  const response = await fetch("/api/quest", {
    method: "POST",
    keepalive: body.action === "toggle_batch",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await response.json();
  if (data.confirm) return data;
  if (!response.ok) throw Error(data.error || "Could not save progress.");
  return data;
}
export default function Quest({ scope }: { scope: SessionScope }) {
  const [until, setUntil] = useState(0),
    [retry, setRetry] = useState(false);
  const [revisit, setRevisit] = useState("");
  const [loaded, setLoaded] = useState(false);
  const action = useCallback(
    async (body: Record<string, unknown>) => {
      adventures.invalidate(scope);
      try {
        const data = await post(body);
        if (data.reviewUntil !== undefined) setUntil(data.reviewUntil);
        return data;
      } finally {
        adventures.invalidate(scope);
      }
    },
    [scope],
  );

  const [lang] = useLang();
  const ar = lang === "ar";
  const tr = (en: string, arabic: string) => (ar ? arabic : en);
  const [arabic, setArabic] = useState<Record<string, string> | null>(null);
  useEffect(() => {
    if (!ar || arabic) return;
    const controller = new AbortController();
    fetch("/quest/ar.json", { signal: controller.signal })
      .then((r) => {
        if (!r.ok) throw Error();
        return r.json();
      })
      .then(setArabic)
      .catch(() => {
        if (!controller.signal.aborted) setArabic({});
      });
    return () => controller.abort();
  }, [ar, arabic]);
  function copy(id: string, original: string) {
    if (!ar) return original;
    return arabic?.[id] || (arabic ? original : "…");
  }
  function detail(
    b: Badge,
    field: "description" | "materials" | "safety_notes",
  ) {
    if (!ar || !arabic?.[b.id]) return copy(b.id + "-" + field, b[field]);
    const exact = arabic[b.id + "-" + field];
    if (exact) return exact;
    const goal = arabic[b.id + "-goal"];
    if (field === "description") return "هدفك في هذه المغامرة هو " + goal + ".";
    if (field === "materials")
      return "استخدم الأدوات المنزلية أو المواد الفنية أو البطاقات المذكورة في الخطوات. يتولى شخص بالغ تجهيز الأدوات.";
    if (b.safety_notes.includes("role-play"))
      return "اطلب مساعدة شخص بالغ عند الحاجة. احترم موافقة الآخرين وخصوصيتهم، وانتبه للحساسية وسلامة الطعام. اتبع تعليمات السلامة وتدرّب على الطوارئ بالتمثيل فقط.";
    return "نفّذ التجارب والأنشطة الخارجية واستخدم الأدوات والماء بإشراف شخص بالغ. استخدم مواد آمنة للأطفال، واتبع تعليمات السلامة واحترم خصوصية الآخرين.";
  }
  const title = (b: Badge) => copy(b.id, b.title);
  const step = (r: Badge["requirements"][number]) => copy(r.id, r.text);

  const [category, setCategory] = useState<string | null>(null),
    [selected, setSelected] = useState<Badge | null>(null),
    [collection, setCollection] = useState(false),
    [progress, setProgress] = useState<Record<string, Progress>>({}),
    [celebrate, setCelebrate] = useState(false);
  const [page, setPage] = useState(0);
  const sliderRef = useRef<HTMLDivElement>(null),
    restorePage = useRef(0);
  const [suggestion, setSuggestion] = useState<Badge | null>(null),
    [cancelConfirm, setCancelConfirm] = useState(false);
  const [colors, setColors] = useState<Record<string, string>>({}),
    [flipped, setFlipped] = useState(false);
  const [approval, setApproval] = useState<boolean | null>(null),
    [password, setPassword] = useState("");
  const earned = all.filter((b) => progress[b.id]?.status === "earned"),
    active = all.filter(
      (b) =>
        progress[b.id]?.status === "in_progress" ||
        progress[b.id]?.status === "awaiting_review",
    );
  const group = catalog.find((c) => c.category === category),
    p = selected ? progress[selected.id] : undefined;
  const visible = group ? group.badges : all;
  const pages = Math.max(1, Math.ceil(visible.length / PAGE_SIZE));
  const currentPage = Math.min(page, pages - 1);
  const blocked = !!selected && !p && active.length > 0;
  function back() {
    if (celebrate || pending.current) return;
    setRetry(false);
    setRevisit("");
    if (selected) {
      setSelected(null);
      setFlipped(false);
      setCancelConfirm(false);
    } else {
      setCollection(false);
    }
  }
  const [loading, setLoading] = useState(true),
    [saveError, setSaveError] = useState(""),
    [saving, setSaving] = useState(false);
  const pending = useRef(false);
  const [requesting, setRequesting] = useState<string | null>(null);
  const [optimistic, setOptimistic] = useState<
    Record<string, { checked: boolean; seq: number }>
  >({});
  const edits = useRef<Record<string, { checked: boolean; seq: number }>>({}),
    sequence = useRef(0),
    queue = useRef<Promise<void>>(Promise.resolve()),
    queued = useRef(0),
    timer = useRef<ReturnType<typeof setTimeout> | null>(null),
    buffer = useRef<
      Record<string, Record<string, { checked: boolean; seq: number }>>
    >({});
  function isChecked(id: string) {
    return (
      optimistic[`${selected?.id}:${id}`]?.checked ??
      p?.checked.includes(id) ??
      false
    );
  }
  const load = useCallback(
    async (fresh = false) => {
      setLoading(true);
      setSaveError("");
      try {
        const data = await adventures.read(scope, fresh);
        setProgress(data.progress);
        setUntil(data.reviewUntil || 0);
        setLoaded(true);
      } catch (e) {
        setSaveError(
          e instanceof Error ? e.message : "Could not load progress.",
        );
      } finally {
        setLoading(false);
      }
    },
    [scope],
  );
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const cat = params.get("category");
    if (cat && catalog.some((c) => c.category === cat)) setCategory(cat);
    setCollection(params.get("collection") === "1");
    restorePage.current = Math.max(
      0,
      Math.floor(Number(params.get("page")) || 0),
    );
    setPage(restorePage.current);
    const badge = all.find((b) => b.id === params.get("badge"));
    if (badge) setSelected(badge);
    try {
      setColors(JSON.parse(localStorage.getItem("quest-medal-colors") || "{}"));
    } catch {}
    void load();
  }, [load]);
  const [navReady, setNavReady] = useState(false);
  useEffect(() => {
    setNavReady(true);
  }, []);
  useEffect(() => {
    if (!loaded || loading || (suggestion && !progress[suggestion.id])) return;
    const options = all.filter((b) => !progress[b.id]);
    if (options.length)
      setSuggestion(options[Math.floor(Math.random() * options.length)]);
  }, [loaded, loading, progress, suggestion]);
  useEffect(() => {
    if (!navReady) return;
    const q = new URLSearchParams();
    if (category) q.set("category", category);
    if (currentPage) q.set("page", String(currentPage));
    if (collection) q.set("collection", "1");
    if (selected) q.set("badge", selected.id);
    history.replaceState(
      history.state,
      "",
      location.pathname + (q.size ? "?" + q.toString() : ""),
    );
  }, [category, collection, selected, navReady, currentPage]);
  useEffect(() => {
    if (!navReady || collection) return;
    const el = sliderRef.current;
    if (el)
      el.scrollLeft =
        (lang === "ar" ? -1 : 1) *
        Math.min(restorePage.current, pages - 1) *
        el.clientWidth;
  }, [collection, navReady, pages, lang]);
  function showPage(index: number) {
    sliderRef.current?.children[index]?.scrollIntoView({
      block: "nearest",
      inline: "start",
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "instant"
        : "smooth",
    });
  }
  function changeCategory(next: string | null) {
    restorePage.current = 0;
    if (sliderRef.current) sliderRef.current.scrollLeft = 0;
    setCategory(next);
    setPage(0);
    if (sliderRef.current) sliderRef.current.scrollLeft = 0;
  }
  function chooseColor(id: string, color: string) {
    setColors((v) => {
      const next = { ...v, [id]: color };
      try {
        localStorage.setItem("quest-medal-colors", JSON.stringify(next));
      } catch {}
      return next;
    });
  }

  async function save(body: Record<string, unknown>, award = false) {
    if (
      !selected ||
      pending.current ||
      queued.current ||
      Object.keys(buffer.current).length ||
      loading
    )
      return;
    pending.current = true;
    setSaving(true);
    setSaveError("");
    try {
      const data = await action({ ...body, badgeId: selected.id });
      if (data.confirm) {
        setUntil(0);
        setApproval(award);
        return;
      }
      setRetry(false);
      setRevisit("");
      setProgress((v) => ({ ...v, [selected.id]: data.progress }));
      if (award) {
        setCelebrate(true);
        setFlipped(false);
      }
    } catch (e) {
      setSaveError(e instanceof Error ? e.message : "Could not save progress.");
    } finally {
      pending.current = false;
      setSaving(false);
    }
  }
  const flush = useCallback(() => {
    if (timer.current) {
      clearTimeout(timer.current);
      timer.current = null;
    }
    const batch = buffer.current;
    buffer.current = {};
    for (const [badgeId, changes] of Object.entries(batch)) {
      queued.current++;
      queue.current = queue.current.then(async () => {
        try {
          const data = await action({
            action: "toggle_batch",
            badgeId,
            changes: Object.entries(changes).map(([id, v]) => ({
              id,
              checked: v.checked,
            })),
          });
          setProgress((v) => ({ ...v, [badgeId]: data.progress }));
        } catch (e) {
          setSaveError(
            e instanceof Error ? e.message : "Could not save progress.",
          );
        } finally {
          const next = { ...edits.current };
          for (const [id, v] of Object.entries(changes)) {
            const key = badgeId + ":" + id;
            if (next[key]?.seq === v.seq) delete next[key];
          }
          edits.current = next;
          setOptimistic(next);
          queued.current--;
          if (
            !queued.current &&
            !pending.current &&
            !Object.keys(buffer.current).length
          )
            setSaving(false);
        }
      });
    }
  }, [action]);
  useEffect(() => {
    const pendingFlush = () => flush();
    window.addEventListener("pagehide", pendingFlush);
    return () => {
      window.removeEventListener("pagehide", pendingFlush);
      pendingFlush();
    };
  }, [flush]);
  function toggle(id: string) {
    if (
      !selected ||
      !p ||
      blocked ||
      loading ||
      pending.current ||
      p.status === "earned" ||
      p.status === "awaiting_review"
    )
      return;
    const badgeId = selected.id,
      key = badgeId + ":" + id,
      checked = !(
        edits.current[key]?.checked ??
        p?.checked.includes(id) ??
        false
      ),
      seq = ++sequence.current;
    edits.current = { ...edits.current, [key]: { checked, seq } };
    setOptimistic(edits.current);
    setSaving(true);
    setSaveError("");
    buffer.current[badgeId] = {
      ...buffer.current[badgeId],
      [id]: { checked, seq },
    };
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(flush, 250);
  }
  async function request() {
    if (
      !selected ||
      loading ||
      pending.current ||
      !selected.requirements.every((r) => isChecked(r.id))
    )
      return;
    const badgeId = selected.id,
      checked = selected.requirements.map((r) => r.id);
    pending.current = true;
    setRequesting(badgeId);
    setSaving(true);
    setSaveError("");
    delete buffer.current[badgeId];
    flush();
    try {
      await queue.current;
      const data = await action({
        action: "complete_mission",
        badgeId,
        checked,
      });
      setProgress((v) => ({ ...v, [badgeId]: data.progress }));
    } catch (e) {
      setSaveError(e instanceof Error ? e.message : "Could not send request.");
    } finally {
      const next = { ...edits.current };
      for (const id of checked) delete next[badgeId + ":" + id];
      edits.current = next;
      setOptimistic(next);
      pending.current = false;
      setRequesting(null);
      setSaving(false);
    }
  }
  async function cancelAdventure() {
    if (!selected || pending.current || saving) return;
    const badgeId = selected.id;
    pending.current = true;
    setSaving(true);
    setSaveError("");
    try {
      await action({ action: "cancel", badgeId });
      setProgress((v) => {
        const next = { ...v };
        delete next[badgeId];
        return next;
      });
      setCancelConfirm(false);
      setSelected(null);
    } catch (e) {
      setSaveError(e instanceof Error ? e.message : "Unable to cancel.");
    } finally {
      pending.current = false;
      setSaving(false);
    }
  }

  function review(approve: boolean) {
    if (p?.status !== "awaiting_review") return;
    if (until > Date.now())
      void save({ action: approve ? "approve" : "return", revisit }, approve);
    else setApproval(approve);
  }
  async function confirmReview() {
    if (approval === null || !password) return;
    const approve = approval;
    setApproval(null);
    setPassword("");
    await save(
      { action: approve ? "approve" : "return", password, revisit },
      approve,
    );
  }
  function tile(b: Badge) {
    const state = progress[b.id],
      percent =
        (100 *
          b.requirements.filter(
            (r) =>
              optimistic[b.id + ":" + r.id]?.checked ??
              state?.checked.includes(r.id) ??
              false,
          ).length) /
        Math.max(1, b.requirements.length);
    return (
      <button
        key={b.id}
        aria-label={
          title(b) +
          (state?.status === "earned"
            ? tr(", earned", "، حصلت عليه")
            : tr(
                ", " + Math.round(percent) + " percent complete",
                "، أنجزت " + Math.round(percent) + "٪",
              ))
        }
        onClick={() => {
          setFlipped(false);
          setSelected(b);
        }}
        className={`pp-tile relative flex flex-col items-center justify-center gap-2 p-2 text-center border ${state?.status === "in_progress" || state?.status === "awaiting_review" ? "border-violet-400 bg-violet-50 ring-1 ring-violet-300" : state?.status === "earned" ? "border-amber-300 bg-amber-50" : "border-transparent bg-white"}`}
      >
        <BadgeArt
          id={b.id}
          compact
          earned={state?.status === "earned"}
          percent={percent}
          color={colors[b.id]}
        />
        <span className="flex min-h-10 w-full items-center justify-center font-display text-sm font-extrabold leading-tight sm:text-lg">
          <span className="line-clamp-2">{title(b)}</span>
        </span>
        {(state?.status === "in_progress" ||
          state?.status === "awaiting_review") && (
          <span
            aria-label={tr("Current adventure", "المغامرة الحالية")}
            className="absolute right-2 top-2 h-2.5 w-2.5 rounded-full bg-violet-600"
          />
        )}
      </button>
    );
  }
  return (
    <main className="pp pp-compass">
      <div className="pp-wrap">
        <KidTop
          art="compass"
          title={
            collection ? tr("My badges", "أوسمتي") : tr("My Quest", "مغامراتي")
          }
          actions={<AdminLock />}
          back={collection ? back : undefined}
          backLabel={tr("Back to My Quest", "العودة إلى مغامراتي")}
        />

        {ar && arabic && !arabic.space && (
          <p role="alert" className="mt-3">
            تعذّر تحميل نصوص المغامرات بالعربية.{" "}
            <button
              className="min-h-12 px-3 font-bold underline"
              onClick={() => setArabic(null)}
            >
              حاول مجددًا
            </button>
          </p>
        )}
        {!loaded && (
          <>
            <div className="pp-overview pp-card" role="status">
              {loading
                ? tr("Loading adventures…", "جارٍ تحميل المغامرات…")
                : tr("Progress unavailable", "التقدّم غير متاح")}
            </div>
            <div
              className="pp-feature pp-card pp-placeholder"
              aria-hidden="true"
            />
          </>
        )}
        {saveError && (
          <div
            role="alert"
            className="mt-3 rounded-xl bg-red-50 p-3 text-red-800"
          >
            {ar
              ? "تعذّر إتمام الطلب. تحقق من الاتصال والبيانات وحاول مجددًا."
              : saveError}{" "}
            <button
              disabled={saving}
              onClick={() => void load(true)}
              className="underline"
            >
              {tr("Reload", "إعادة التحميل")}
            </button>
          </div>
        )}
        {loaded && selected && (
          <div
            className="smooth-backdrop fixed inset-0 z-40 flex items-center justify-center bg-black/45 p-4"
            onClick={back}
          >
            <section
              role="dialog"
              aria-modal="true"
              aria-label={title(selected)}
              onClick={(e) => e.stopPropagation()}
              className={`smooth-dialog relative max-h-[94dvh] w-full overflow-y-auto rounded-3xl bg-white p-4 shadow-xl ${p?.status === "earned" ? "max-w-sm" : p?.status === "awaiting_review" ? "max-w-lg sm:p-6" : "max-w-2xl sm:p-6"}`}
            >
              {!celebrate && (
                <button
                  aria-label={tr("Close badge", "إغلاق الوسام")}
                  onClick={back}
                  className="absolute end-3 top-3 z-10 grid size-12 place-items-center rounded-full bg-slate-100 text-xl"
                >
                  <Mark name="close" />
                </button>
              )}
              {saveError && (
                <p
                  role="alert"
                  className="mb-2 rounded-xl bg-red-50 p-2 text-red-800"
                >
                  {ar
                    ? "تعذّر إتمام الطلب. تحقق من الاتصال والبيانات وحاول مجددًا."
                    : saveError}
                </p>
              )}
              {celebrate ? (
                <div className="grid gap-4 text-center">
                  <Celebration heading={tr("Badge earned!", "حصلت على وسام!")}>
                    {title(selected)}
                  </Celebration>
                  <BadgeArt id={selected.id} earned />
                  <strong>{tr("Saved in My badges", "حُفظ في أوسمتي")}</strong>
                  <button
                    className="pp-main"
                    onClick={() => {
                      setCelebrate(false);
                      setSelected(null);
                    }}
                  >
                    {tr("Done", "تم")}
                  </button>
                </div>
              ) : p?.status === "awaiting_review" ? (
                <div className="pp-review">
                  <h2>{tr("Parent review", "مراجعة ولي الأمر")}</h2>
                  <div className="flex items-center gap-4">
                    <BadgeArt compact id={selected.id} percent={100} />
                    <div className="flex-1">
                      <h3>{title(selected)}</h3>
                      <p className="text-green font-bold">
                        {tr("All steps complete", "اكتملت كل الخطوات")}
                      </p>
                    </div>
                  </div>
                  {retry ? (
                    <fieldset>
                      <legend>
                        {tr(
                          "Which step needs another try?",
                          "أي خطوة تحتاج إلى محاولة أخرى؟",
                        )}
                      </legend>
                      {selected.requirements.map((r) => (
                        <label key={r.id}>
                          <input
                            type="radio"
                            name="step"
                            checked={revisit === r.id}
                            onChange={() => setRevisit(r.id)}
                          />
                          {step(r)}
                        </label>
                      ))}
                    </fieldset>
                  ) : (
                    <p className="pp-prompt">
                      {selected.id === "arts-rhythm-explorer"
                        ? tr(
                            "Can Taym clap the rhythm and show you which part repeats?",
                            "هل يستطيع تيم التصفيق بالإيقاع وتوضيح الجزء المتكرّر؟",
                          )
                        : ar && arabic?.[selected.id + "-goal"]
                          ? "هل يستطيع تيم " +
                            arabic[selected.id + "-goal"] +
                            "؟"
                          : "Can Taym " +
                            selected.learning_outcome[0].toLowerCase() +
                            selected.learning_outcome.slice(1) +
                            "?"}
                    </p>
                  )}
                  <div className="pp-decide">
                    <button
                      className="pp-alt"
                      disabled={saving}
                      onClick={() => {
                        setRetry(!retry);
                        setRevisit("");
                      }}
                    >
                      {retry
                        ? tr("Back", "رجوع")
                        : tr("Try again", "حاول مجددًا")}
                    </button>
                    <button
                      className="pp-main"
                      disabled={saving || (retry && !revisit)}
                      onClick={() => review(!retry)}
                    >
                      {saving
                        ? tr("Saving…", "جارٍ الحفظ…")
                        : retry
                          ? tr("Return step", "أعد الخطوة")
                          : tr("Award badge", "امنح الوسام")}
                    </button>
                  </div>
                </div>
              ) : p?.status === "earned" ? (
                <div className="text-center">
                  <div className="relative" style={{ perspective: 1000 }}>
                    <div
                      className="grid transition-transform duration-[320ms] ease-[cubic-bezier(.165,.84,.44,1)] motion-reduce:transition-none"
                      style={{
                        transformStyle: "preserve-3d",
                        transform: flipped
                          ? "rotateY(180deg)"
                          : "rotateY(0deg)",
                      }}
                    >
                      <div
                        aria-hidden={flipped}
                        className="col-start-1 row-start-1 flex flex-col items-center justify-center rounded-2xl bg-violet-50 p-3 pt-5"
                        style={{
                          backfaceVisibility: "hidden",
                          WebkitBackfaceVisibility: "hidden",
                          pointerEvents: flipped ? "none" : "auto",
                        }}
                      >
                        <p className="mb-2 font-display font-bold text-violet-800">
                          {tr("Achievement unlocked", "إنجاز جديد")}
                        </p>
                        <BadgeArt
                          id={selected.id}
                          earned
                          large
                          color={colors[selected.id]}
                        />
                        <h2 className="mt-2 font-display text-2xl font-extrabold">
                          {title(selected)}
                        </h2>
                        <p className="text-sm font-semibold text-violet-800">
                          {tr("Taym the Explorer", "تيم المستكشف")}
                        </p>
                        <p className="text-xs text-ink-2">
                          {p.earned_at
                            ? new Date(p.earned_at).toLocaleDateString(
                                ar ? "ar-SA-u-ca-gregory" : "en-GB",
                              )
                            : ""}
                        </p>
                        <div className="mt-3 flex justify-center gap-2">
                          {Object.entries(medals).map(([name, c]) => (
                            <button
                              key={name}
                              tabIndex={flipped ? -1 : 0}
                              aria-label={
                                ar
                                  ? "لون الوسام " +
                                    {
                                      gold: "ذهبي",
                                      rose: "وردي",
                                      green: "أخضر",
                                      blue: "أزرق",
                                      violet: "بنفسجي",
                                    }[name]
                                  : name + " medal"
                              }
                              aria-pressed={
                                (colors[selected.id] ?? "gold") === name
                              }
                              onClick={() => {
                                chooseColor(selected.id, name);
                              }}
                              className="h-9 w-9 rounded-full border-2 border-white shadow ring-1 ring-slate-300 text-white"
                              style={{ background: c[0] }}
                            >
                              {(colors[selected.id] ?? "gold") === name
                                ? "✓"
                                : ""}
                            </button>
                          ))}
                        </div>
                      </div>
                      <div
                        aria-hidden={!flipped}
                        className="col-start-1 row-start-1 rounded-2xl bg-violet-50 p-4 pt-10 text-start"
                        style={{
                          backfaceVisibility: "hidden",
                          WebkitBackfaceVisibility: "hidden",
                          transform: "rotateY(180deg)",
                          pointerEvents: flipped ? "auto" : "none",
                        }}
                      >
                        <h2 className="font-display text-lg font-extrabold">
                          {tr("What I learned", "ماذا تعلّمت؟")}
                        </h2>
                        <p className="mt-1 text-sm">
                          {detail(selected, "description")}
                        </p>
                        {selected.requirements.map((r) => (
                          <p key={r.id} className="mt-2 text-sm leading-snug">
                            ✓ {step(r)}
                          </p>
                        ))}
                      </div>
                    </div>
                    <button
                      aria-label={
                        flipped
                          ? tr("Show medal", "عرض الوسام")
                          : tr(
                              "Flip to see what I learned",
                              "اقلب الوسام لترى ما تعلّمت",
                            )
                      }
                      title={
                        flipped
                          ? tr("Show medal", "عرض الوسام")
                          : tr("What I learned", "ماذا تعلّمت؟")
                      }
                      onClick={() => setFlipped((v) => !v)}
                      className="absolute left-2 top-2 grid size-12 place-items-center rounded-full bg-white/90 text-2xl font-bold text-violet-700 shadow-sm"
                    >
                      ↻
                    </button>
                  </div>
                  <button
                    onClick={() => {
                      setCelebrate(false);
                      setSelected(null);
                      setFlipped(false);
                    }}
                    className="mt-3 w-full rounded-2xl bg-violet-700 p-3 font-bold text-white disabled:opacity-40"
                  >
                    {tr("Done", "تم")}
                  </button>
                </div>
              ) : (
                <>
                  <div className="flex items-center gap-3 pe-9">
                    <BadgeArt
                      id={selected.id}
                      percent={
                        (100 *
                          selected.requirements.filter((r) => isChecked(r.id))
                            .length) /
                        Math.max(1, selected.requirements.length)
                      }
                    />
                    <div className="flex-1">
                      <h2 className="font-display text-2xl font-extrabold">
                        {title(selected)}
                      </h2>
                      <p className="mt-1 leading-snug">
                        {detail(selected, "description")}
                      </p>
                      {p?.status === "in_progress" && (
                        <span className="mt-2 inline-block rounded-full bg-violet-100 px-3 py-1 text-xs font-bold text-violet-800">
                          {tr("My current adventure", "مغامرتي الحالية")}
                        </span>
                      )}
                    </div>
                  </div>
                  <h3 className="mt-3 font-display text-xl font-extrabold">
                    {tr("Your mission", "مهمتك")}
                  </h3>
                  <div className="mt-2 grid gap-2">
                    {selected.requirements.map((r) => (
                      <label
                        key={r.id}
                        className={`pp-mission flex cursor-pointer items-center gap-4 rounded-2xl border px-4 py-4 text-base sm:text-lg transition-colors ${isChecked(r.id) ? "border-green-soft bg-green-soft text-green" : "border-line bg-white"}`}
                      >
                        <input
                          type="checkbox"
                          checked={isChecked(r.id)}
                          disabled={
                            loading ||
                            !p ||
                            blocked ||
                            requesting === selected.id
                          }
                          onChange={() => toggle(r.id)}
                          className="size-7 shrink-0 accent-green"
                        />
                        <span className="flex-1 leading-snug">{step(r)}</span>
                      </label>
                    ))}
                  </div>
                  <details className="mt-4 rounded-xl border border-line p-3">
                    <summary className="font-bold">
                      {tr("What you need & safety", "الأدوات وإرشادات السلامة")}
                    </summary>
                    <p className="mt-2">{detail(selected, "materials")}</p>
                    <p className="mt-2">{detail(selected, "safety_notes")}</p>
                  </details>
                  {!p ? (
                    blocked ? (
                      <div className="mt-3 text-center">
                        <p className="mb-2 text-sm font-semibold text-violet-800">
                          {tr(
                            "One adventure at a time!",
                            "مغامرة واحدة في كل مرة!",
                          )}
                        </p>
                        <button
                          className="flex w-full items-center justify-center gap-2 rounded-2xl bg-violet-700 p-3 font-display text-lg font-extrabold text-white shadow-sm"
                          onClick={() => {
                            setSelected(active[0]);
                            setCancelConfirm(false);
                            setFlipped(false);
                          }}
                        >
                          {tr("My current adventure", "مغامرتي الحالية")}{" "}
                          <span aria-hidden="true">{ar ? "←" : "→"}</span>
                        </button>
                      </div>
                    ) : (
                      <button
                        disabled={loading || saving}
                        onClick={() => void save({ action: "start" })}
                        className="mt-3 w-full rounded-2xl bg-violet-700 p-3 font-bold text-white"
                      >
                        {tr("Start adventure", "ابدأ المغامرة")}
                      </button>
                    )
                  ) : requesting === selected.id ? (
                    <p
                      role="status"
                      className="mt-5 rounded-2xl bg-violet-100 p-4 text-center text-lg font-bold text-violet-800"
                    >
                      {tr("Saving…", "جارٍ الحفظ…")}
                    </p>
                  ) : (
                    <button
                      disabled={
                        loading ||
                        requesting !== null ||
                        !selected.requirements.every((r) => isChecked(r.id))
                      }
                      onClick={request}
                      className="pp-main mt-5 w-full disabled:opacity-50"
                    >
                      {tr("Show a parent", "أرِ والديك")}
                    </button>
                  )}
                  {p?.status === "in_progress" && (
                    <div className="mt-3 text-center">
                      {!cancelConfirm && (
                        <button className="pp-alt w-full" onClick={back}>
                          <Mark name="pause" />
                          {tr("Finish later", "أكمل لاحقًا")}
                        </button>
                      )}
                      {cancelConfirm ? (
                        <div className="rounded-xl bg-red-50 p-3">
                          <p>
                            {tr(
                              "Cancel this adventure? You will start again from the beginning.",
                              "هل تريد إلغاء المغامرة؟ ستبدأ من جديد.",
                            )}
                          </p>
                          <div className="mt-2 flex justify-center gap-2">
                            <button
                              className={kidBtn}
                              onClick={() => setCancelConfirm(false)}
                            >
                              {tr("Keep adventure", "متابعة المغامرة")}
                            </button>
                            <button
                              disabled={saving}
                              className="rounded-xl bg-red-700 px-3 py-2 font-bold text-white"
                              onClick={() => void cancelAdventure()}
                            >
                              {tr("Cancel adventure", "إلغاء المغامرة")}
                            </button>
                          </div>
                        </div>
                      ) : (
                        <button
                          disabled={saving}
                          onClick={() => setCancelConfirm(true)}
                          className="text-sm text-red-700 underline"
                        >
                          {tr("Cancel adventure", "إلغاء المغامرة")}
                        </button>
                      )}
                    </div>
                  )}
                </>
              )}
            </section>
          </div>
        )}
        {loaded &&
          (collection ? (
            <section className="mt-5">
              {earned.length ? (
                <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {earned.map(tile)}
                </div>
              ) : (
                <p className="mt-3 rounded-2xl bg-white p-6">
                  {tr(
                    "Your collection starts with your first adventure!",
                    "تبدأ مجموعتك مع مغامرتك الأولى!",
                  )}
                </p>
              )}
            </section>
          ) : (
            <>
              <div className="pp-overview pp-card">
                <div className="pp-total">
                  <Mark name="award" />
                  {ar
                    ? "الأوسمة المكتسبة: " + earned.length
                    : earned.length +
                      (earned.length === 1 ? " badge" : " badges") +
                      " earned"}
                </div>
                <button onClick={() => setCollection(true)} className="pp-alt">
                  {tr("My badges", "أوسمتي")}
                  <Mark name="arrow" />
                </button>
              </div>
              {!active.length && suggestion && !progress[suggestion.id] && (
                <section>
                  <h2 className="pp-section">
                    {tr("Try a new adventure", "جرّب مغامرة جديدة")}
                  </h2>
                  <button
                    onClick={() => {
                      setSelected(suggestion);
                      setFlipped(false);
                    }}
                    className="pp-feature pp-card"
                  >
                    <BadgeArt id={suggestion.id} />
                    <span>
                      <span className="pp-feature-title">
                        {title(suggestion)}
                      </span>
                      <span className="pp-main">
                        {tr("Explore badge", "اكتشف الوسام")}
                        <Mark name="arrow" />
                      </span>
                    </span>
                    <Pilot pose="search" />
                  </button>
                </section>
              )}
              {active.length > 0 && (
                <section className="mt-5 space-y-3">
                  <h2 className="pp-section">
                    {tr("My current adventure", "مغامرتي الحالية")}
                  </h2>
                  {active.map((b) => {
                    const state = progress[b.id],
                      done = b.requirements.filter(
                        (r) =>
                          optimistic[b.id + ":" + r.id]?.checked ??
                          state.checked.includes(r.id),
                      ).length,
                      next = b.requirements.find(
                        (r) =>
                          !(
                            optimistic[b.id + ":" + r.id]?.checked ??
                            state.checked.includes(r.id)
                          ),
                      ),
                      total = b.requirements.length,
                      percent = (100 * done) / Math.max(1, total);
                    return (
                      <button
                        key={b.id}
                        onClick={() => {
                          setSelected(b);
                          setFlipped(false);
                          setCancelConfirm(false);
                        }}
                        className="pp-feature pp-card"
                      >
                        <BadgeArt id={b.id} percent={percent} />
                        <span className="min-w-0 flex-1">
                          <span className="pp-feature-title">{title(b)}</span>
                          <span
                            className="mt-2 block h-3 overflow-hidden rounded-full bg-violet-200"
                            role="progressbar"
                            aria-label={tr("Mission progress", "تقدّم المهمة")}
                            aria-valuemin={0}
                            aria-valuemax={total}
                            aria-valuenow={done}
                          >
                            <span
                              className="block h-full rounded-full bg-violet-600 smooth-progress"
                              style={{ width: percent + "%" }}
                            />
                          </span>
                          <span className="mt-1 block text-sm text-violet-800">
                            {state.status === "awaiting_review"
                              ? tr(
                                  "Ready for your parent!",
                                  "جاهزة لمراجعة والديك!",
                                )
                              : tr(
                                  done + " of " + total + " completed",
                                  "أنجزت " + done + " من " + total,
                                )}
                          </span>
                          {state.status === "in_progress" && (
                            <span className="pp-next" dir="auto">
                              {next
                                ? step(next)
                                : tr(
                                    "Ask your parent to review your adventure.",
                                    "اطلب من أحد والديك مراجعة مغامرتك.",
                                  )}
                            </span>
                          )}
                          <span className="pp-main">
                            {state.status === "awaiting_review"
                              ? tr("Open adventure", "افتح المغامرة")
                              : tr("Continue", "تابع")}
                            <Mark name="arrow" />
                          </span>
                        </span>
                        <Pilot pose="map" />
                      </button>
                    );
                  })}
                </section>
              )}
              <section className="mt-5">
                <h2 className="pp-section">{tr("Explore", "استكشف")}</h2>
                <div
                  aria-label={tr(
                    "Filter badges by category",
                    "تصفية الأوسمة حسب الفئة",
                  )}
                  className="pp-filters"
                >
                  <button
                    aria-pressed={!category}
                    onClick={() => changeCategory(null)}
                  >
                    {tr("All", "الكل")}
                  </button>
                  {catalog.map((g) => {
                    return (
                      <button
                        key={g.category}
                        aria-pressed={category === g.category}
                        onClick={(e) => {
                          changeCategory(g.category);
                          e.currentTarget.scrollIntoView({
                            block: "nearest",
                            inline: "nearest",
                          });
                        }}
                      >
                        {copy(g.category, categories[g.category] ?? g.category)}
                      </button>
                    );
                  })}
                </div>
                <div
                  ref={sliderRef}
                  onScroll={(e) => {
                    const el = e.currentTarget;
                    if (el.clientWidth) {
                      const next = Math.min(
                        pages - 1,
                        Math.round(Math.abs(el.scrollLeft) / el.clientWidth),
                      );
                      restorePage.current = next;
                      setPage(next);
                    }
                  }}
                  className="flex snap-x snap-mandatory overflow-x-auto [scrollbar-width:none] [-webkit-overflow-scrolling:touch]"
                >
                  {Array.from({ length: pages }, (_, i) => (
                    <div
                      key={(category ?? "all") + i}
                      className="pp-catalog grid w-full shrink-0 snap-start content-start p-1"
                    >
                      {Math.abs(i - currentPage) <= 1 ? (
                        visible
                          .slice(i * PAGE_SIZE, (i + 1) * PAGE_SIZE)
                          .map(tile)
                      ) : (
                        <div
                          aria-hidden
                          className="col-span-full h-[25rem] sm:h-[28rem]"
                        />
                      )}
                    </div>
                  ))}
                </div>
                {pages > 1 && (
                  <div className="mt-5 flex items-center justify-center gap-6 font-bold">
                    <button
                      className="pp-round disabled:opacity-50"
                      disabled={!currentPage}
                      aria-label={tr("Previous badges", "الأوسمة السابقة")}
                      onClick={() => showPage(currentPage - 1)}
                    >
                      <Mark name="back" />
                    </button>
                    <span aria-live="polite">
                      {currentPage + 1} {tr("of", "من")} {pages}
                    </span>
                    <button
                      className="pp-round disabled:opacity-50"
                      disabled={currentPage === pages - 1}
                      aria-label={tr("Next badges", "الأوسمة التالية")}
                      onClick={() => showPage(currentPage + 1)}
                    >
                      <Mark name="arrow" />
                    </button>
                  </div>
                )}
              </section>
            </>
          ))}
        {approval !== null && (
          <div className="smooth-backdrop fixed inset-0 z-50 grid place-items-center bg-black/40 p-4">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void confirmReview();
              }}
              className="smooth-dialog w-full max-w-sm rounded-3xl bg-white p-6"
            >
              <h2 className="text-xl font-bold">
                {tr("Parent access", "دخول ولي الأمر")}
              </h2>
              {
                <p className="mt-2 text-sm text-ink-2">
                  {tr(
                    "Confirm once to review badges for 10 minutes. Lock to end sooner.",
                    "أدخل كلمة مرور العائلة للمراجعة لمدة 10 دقائق. ينهي القفل المراجعة فورًا.",
                  )}
                </p>
              }
              <input
                autoFocus
                type="password"
                disabled={saving}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="mt-4 w-full rounded-xl border border-line p-3"
                aria-label={tr("Parent password", "كلمة مرور ولي الأمر")}
              />
              <div className="mt-4 flex gap-2">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => {
                    setApproval(null);
                    setPassword("");
                  }}
                  className="pp-alt"
                >
                  {tr("Cancel", "إلغاء")}
                </button>
                <button disabled={saving} className="pp-main">
                  {tr("Confirm", "تأكيد")}
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    </main>
  );
}

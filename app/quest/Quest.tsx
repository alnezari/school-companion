"use client";
import { useEffect, useState, useRef, useCallback } from "react";
import { KidTop, kidBtn } from "@/components/KidTop";

import { AdminLock } from "@/components/AdminMode";
import catalog from "@/lib/quest/catalog.json";
import { badgeEmoji, fluentArt } from "@/lib/quest/artwork";

const categories: Record<string, [string, string]> = {
  space: ["🪐", "Space"],
  earth: ["🌋", "Earth"],
  weather: ["🌦️", "Weather"],
  oceans: ["🌊", "Oceans"],
  animals: ["🦎", "Animals"],
  plants: ["🌱", "Plants"],
  environment: ["🌿", "Environment"],
  physics: ["🧲", "Physics"],
  chemistry: ["🧪", "Chemistry"],
  engineering: ["⚙️", "Engineering"],
  technology: ["🤖", "Technology"],
  transport: ["✈️", "Transport"],
  making: ["🛠️", "Making"],
  geography: ["🌍", "Geography"],
  history: ["🏛️", "History"],
  cultures: ["🌐", "Cultures"],
  arts: ["🎨", "Arts"],
  body: ["🫀", "Body"],
  nutrition: ["🥗", "Nutrition"],
  cooking: ["🍳", "Cooking"],
  home: ["🏠", "Life Skills"],
  money: ["💰", "Money"],
  safety: ["🧭", "Safety"],
  thinking: ["🧠", "Thinking"],
  communication: ["🤝", "Communication"],
  character: ["❤️", "Emotions"],
  community: ["🏘️", "Community"],
};
type Badge = (typeof catalog)[number]["badges"][number];
type Progress = {
  checked: string[];
  status: "in_progress" | "awaiting_review" | "earned";
  earned_at?: string | null;
};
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
          aria-label="Earned"
          className="absolute -bottom-1 -right-1 grid h-7 w-7 place-items-center rounded-full border-2 border-white bg-green-600 text-sm font-bold text-white"
        >
          ✓
        </span>
      )}
    </span>
  );
}
async function action(body: Record<string, unknown>) {
  const response = await fetch("/api/quest", {
    method: "POST",
    keepalive: body.action === "toggle_batch",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await response.json();
  if (!response.ok) throw Error(data.error || "Could not save progress.");
  return data;
}
export default function Quest() {
  const [category, setCategory] = useState<string | null>(null),
    [selected, setSelected] = useState<Badge | null>(null),
    [collection, setCollection] = useState(false),
    [progress, setProgress] = useState<Record<string, Progress>>({}),
    [celebrate, setCelebrate] = useState(false);
  const [page, setPage] = useState(0);
  const sliderRef = useRef<HTMLDivElement>(null),
    restorePage = useRef(0);
  const [suggestion, setSuggestion] = useState<Badge | null>(null),
    [cancelConfirm, setCancelConfirm] = useState(false),
    [chosen, setChosen] = useState(false);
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
    if (celebrate) return;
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
  const load = useCallback(async () => {
    setLoading(true);
    setSaveError("");
    try {
      const response = await fetch("/api/quest", { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw Error(data.error || "Could not load progress.");
      setProgress(data.progress);
    } catch (e) {
      setSaveError(e instanceof Error ? e.message : "Could not load progress.");
    } finally {
      setLoading(false);
    }
  }, []);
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
    if (loading || (suggestion && !progress[suggestion.id])) return;
    const options = all.filter((b) => !progress[b.id]);
    if (options.length)
      setSuggestion(options[Math.floor(Math.random() * options.length)]);
  }, [loading, progress, suggestion]);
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
      el.scrollLeft = Math.min(restorePage.current, pages - 1) * el.clientWidth;
  }, [collection, navReady, pages]);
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
      setProgress((v) => ({ ...v, [selected.id]: data.progress }));
      if (award) {
        setCelebrate(true);
        setChosen(false);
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
  }, []);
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
    setApproval(approve);
  }
  async function confirmReview() {
    if (approval === null || !password) return;
    const approve = approval;
    setApproval(null);
    setPassword("");
    await save({ action: approve ? "approve" : "return", password }, approve);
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
          b.title +
          (state?.status === "earned"
            ? ", earned"
            : ", " + Math.round(percent) + " percent complete")
        }
        onClick={() => {
          setFlipped(false);
          setSelected(b);
        }}
        className={`relative flex h-32 sm:h-36 flex-col items-center justify-center gap-1 rounded-2xl border p-2 text-center shadow-sm active:scale-[.98] ${state?.status === "in_progress" || state?.status === "awaiting_review" ? "border-violet-400 bg-violet-50 ring-1 ring-violet-300" : state?.status === "earned" ? "border-amber-300 bg-amber-50" : "border-line bg-white"}`}
      >
        <BadgeArt
          id={b.id}
          compact
          earned={state?.status === "earned"}
          percent={percent}
          color={colors[b.id]}
        />
        <span className="flex h-9 w-full items-center justify-center font-display text-sm font-bold leading-tight">
          <span className="line-clamp-2">{b.title}</span>
        </span>
        {(state?.status === "in_progress" ||
          state?.status === "awaiting_review") && (
          <span
            aria-label="Current adventure"
            className="absolute right-2 top-2 h-2.5 w-2.5 rounded-full bg-violet-600"
          />
        )}
      </button>
    );
  }
  return (
    <main className="min-h-dvh bg-kid px-4 py-5 sm:px-6">
      <div className="mx-auto max-w-5xl">
        <KidTop title="🧭 My Quest" actions={<AdminLock />} />

        {loading && (
          <p role="status" className="mt-3">
            Loading adventures…
          </p>
        )}
        {saveError && (
          <div
            role="alert"
            className="mt-3 rounded-xl bg-red-50 p-3 text-red-800"
          >
            {saveError}{" "}
            <button
              disabled={saving}
              onClick={() => void load()}
              className="underline"
            >
              Reload
            </button>
          </div>
        )}
        {collection && (
          <button onClick={back} className={kidBtn + " mt-4"}>
            ← Back
          </button>
        )}
        {selected && (
          <div
            className="smooth-backdrop fixed inset-0 z-40 flex items-center justify-center bg-black/45 p-4"
            onClick={back}
          >
            <section
              role="dialog"
              aria-modal="true"
              aria-label={selected.title}
              onClick={(e) => e.stopPropagation()}
              className={`smooth-dialog relative max-h-[94dvh] w-full overflow-y-auto rounded-3xl bg-white p-4 shadow-xl ${p?.status === "earned" ? "max-w-sm" : "max-w-2xl sm:p-6"}`}
            >
              {!celebrate && (
                <button
                  aria-label="Close badge"
                  onClick={back}
                  className="absolute right-3 top-3 z-10 grid h-10 w-10 place-items-center rounded-full bg-slate-100 text-xl"
                >
                  ×
                </button>
              )}
              {saveError && (
                <p
                  role="alert"
                  className="mb-2 rounded-xl bg-red-50 p-2 text-red-800"
                >
                  {saveError}
                </p>
              )}
              {p?.status === "earned" ? (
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
                          {celebrate ? "You did it!" : "Achievement unlocked"}
                        </p>
                        <BadgeArt
                          id={selected.id}
                          earned
                          large
                          color={colors[selected.id]}
                        />
                        <h2 className="mt-2 font-display text-2xl font-extrabold">
                          {selected.title}
                        </h2>
                        <p className="text-sm font-semibold text-violet-800">
                          Taym the Explorer
                        </p>
                        <p className="text-xs text-ink-2">
                          {p.earned_at
                            ? new Date(p.earned_at).toLocaleDateString("en-GB")
                            : ""}
                        </p>
                        <div className="mt-3 flex justify-center gap-2">
                          {Object.entries(medals).map(([name, c]) => (
                            <button
                              key={name}
                              tabIndex={flipped ? -1 : 0}
                              aria-label={name + " medal"}
                              aria-pressed={
                                (colors[selected.id] ?? "gold") === name
                              }
                              onClick={() => {
                                chooseColor(selected.id, name);
                                setChosen(true);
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
                        className="col-start-1 row-start-1 rounded-2xl bg-violet-50 p-4 pt-10 text-left"
                        style={{
                          backfaceVisibility: "hidden",
                          WebkitBackfaceVisibility: "hidden",
                          transform: "rotateY(180deg)",
                          pointerEvents: flipped ? "auto" : "none",
                        }}
                      >
                        <h2 className="font-display text-lg font-extrabold">
                          What I learned
                        </h2>
                        <p className="mt-1 text-sm">{selected.description}</p>
                        {selected.requirements.map((r) => (
                          <p key={r.id} className="mt-2 text-sm leading-snug">
                            ✓ {r.text}
                          </p>
                        ))}
                      </div>
                    </div>
                    <button
                      aria-label={
                        flipped ? "Show medal" : "Flip to see what I learned"
                      }
                      title={flipped ? "Show medal" : "What I learned"}
                      onClick={() => setFlipped((v) => !v)}
                      className="absolute left-2 top-2 grid h-10 w-10 place-items-center rounded-full bg-white/90 text-2xl font-bold text-violet-700 shadow-sm"
                    >
                      ↻
                    </button>
                  </div>
                  <button
                    disabled={celebrate && !chosen}
                    onClick={() => {
                      setCelebrate(false);
                      setSelected(null);
                      setFlipped(false);
                    }}
                    className="mt-3 w-full rounded-2xl bg-violet-700 p-3 font-bold text-white disabled:opacity-40"
                  >
                    Done
                  </button>
                </div>
              ) : (
                <>
                  <div className="flex items-center gap-3 pr-9">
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
                        {selected.title}
                      </h2>
                      <p className="mt-1 leading-snug">
                        {selected.description}
                      </p>
                      {p?.status === "in_progress" && (
                        <span className="mt-2 inline-block rounded-full bg-violet-100 px-3 py-1 text-xs font-bold text-violet-800">
                          My current adventure
                        </span>
                      )}
                    </div>
                  </div>
                  <h3 className="mt-3 font-display text-xl font-extrabold">
                    Your mission
                  </h3>
                  <div className="mt-2 grid gap-2">
                    {selected.requirements.map((r) => (
                      <label
                        key={r.id}
                        className={`flex cursor-pointer items-center gap-3 rounded-2xl border px-3 py-2 text-base transition-colors ${isChecked(r.id) ? "border-violet-300 bg-violet-100" : "border-violet-100 bg-violet-50"}`}
                      >
                        <input
                          type="checkbox"
                          checked={isChecked(r.id)}
                          disabled={
                            loading ||
                            !p ||
                            blocked ||
                            requesting === selected.id ||
                            p?.status === "awaiting_review"
                          }
                          onChange={() => toggle(r.id)}
                          className="h-6 w-6 shrink-0 accent-violet-600"
                        />
                        <span className="flex-1 leading-snug">{r.text}</span>
                      </label>
                    ))}
                  </div>
                  <details className="mt-4 rounded-xl border border-line p-3">
                    <summary className="font-bold">
                      What you need & safety
                    </summary>
                    <p className="mt-2">{selected.materials}</p>
                    <p className="mt-2">{selected.safety_notes}</p>
                  </details>
                  {!p ? (
                    blocked ? (
                      <div className="mt-3 text-center">
                        <p className="mb-2 text-sm font-semibold text-violet-800">
                          One adventure at a time!
                        </p>
                        <button
                          className="flex w-full items-center justify-center gap-2 rounded-2xl bg-violet-700 p-3 font-display text-lg font-extrabold text-white shadow-sm"
                          onClick={() => {
                            setSelected(active[0]);
                            setCancelConfirm(false);
                            setFlipped(false);
                          }}
                        >
                          🧭 My current adventure{" "}
                          <span aria-hidden="true">→</span>
                        </button>
                      </div>
                    ) : (
                      <button
                        disabled={loading || saving}
                        onClick={() => void save({ action: "start" })}
                        className="mt-3 w-full rounded-2xl bg-violet-700 p-3 font-bold text-white"
                      >
                        Start adventure
                      </button>
                    )
                  ) : p.status === "awaiting_review" ? (
                    <p className="mt-5 text-center font-bold text-amber-700">
                      Ready for your parent!
                    </p>
                  ) : requesting === selected.id ? (
                    <p
                      role="status"
                      className="mt-5 rounded-2xl bg-violet-100 p-4 text-center text-lg font-bold text-violet-800"
                    >
                      ✓ Sending to your parent…
                    </p>
                  ) : (
                    <button
                      disabled={
                        loading ||
                        requesting !== null ||
                        !selected.requirements.every((r) => isChecked(r.id))
                      }
                      onClick={request}
                      className="mt-5 w-full rounded-2xl bg-indigo-600 p-4 text-xl font-bold text-white disabled:opacity-40"
                    >
                      Ask my parent
                    </button>
                  )}
                  {p?.status === "in_progress" && (
                    <div className="mt-3 text-center">
                      {cancelConfirm ? (
                        <div className="rounded-xl bg-red-50 p-3">
                          <p>
                            Cancel this adventure? You will start again from the
                            beginning.
                          </p>
                          <div className="mt-2 flex justify-center gap-2">
                            <button
                              className={kidBtn}
                              onClick={() => setCancelConfirm(false)}
                            >
                              Keep adventure
                            </button>
                            <button
                              disabled={saving}
                              className="rounded-xl bg-red-700 px-3 py-2 font-bold text-white"
                              onClick={() => void cancelAdventure()}
                            >
                              Cancel adventure
                            </button>
                          </div>
                        </div>
                      ) : (
                        <button
                          disabled={saving}
                          onClick={() => setCancelConfirm(true)}
                          className="text-sm text-red-700 underline"
                        >
                          Cancel adventure
                        </button>
                      )}
                    </div>
                  )}
                  {p?.status === "awaiting_review" && (
                    <div className="mt-4 rounded-2xl border border-indigo-200 p-4">
                      <h3 className="font-bold">Parent review</h3>
                      <p className="my-2">{selected.parent_verification}</p>
                      <div className="flex flex-wrap gap-2">
                        <button
                          disabled={saving || loading}
                          onClick={() => review(true)}
                          className="rounded-xl bg-green-700 px-4 py-3 font-bold text-white"
                        >
                          {saving ? "Awarding…" : "Award badge"}
                        </button>
                        <button
                          disabled={saving || loading}
                          onClick={() => review(false)}
                          className={kidBtn}
                        >
                          Try again
                        </button>
                      </div>
                    </div>
                  )}
                </>
              )}
            </section>
          </div>
        )}
        {collection ? (
          <section className="mt-5">
            <h2 className="font-display text-2xl font-extrabold">My badges</h2>
            {earned.length ? (
              <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
                {earned.map(tile)}
              </div>
            ) : (
              <p className="mt-3 rounded-2xl bg-white p-6">
                Your collection starts with your first adventure!
              </p>
            )}
          </section>
        ) : (
          <>
            <div className="mt-5 rounded-[2rem] bg-gradient-to-br from-indigo-600 to-purple-700 p-6 text-white shadow-md">
              <div className="flex flex-wrap items-center gap-5">
                <div className="min-w-[190px] flex-1">
                  <h2 className="font-display text-3xl font-extrabold">
                    ✨ Discover your world!
                  </h2>
                  <p className="mt-2 text-sm sm:text-[clamp(0.75rem,1.35vw,1rem)] sm:whitespace-nowrap">
                    Explore, create and collect your achievements.
                  </p>
                  <button
                    onClick={() => setCollection(true)}
                    className="mt-4 rounded-2xl bg-white px-5 py-3 font-bold text-indigo-800"
                  >
                    🏅 My badges · {earned.length}
                  </button>
                </div>
                {suggestion && (
                  <button
                    onClick={() => {
                      setSelected(suggestion);
                      setFlipped(false);
                    }}
                    className="flex max-w-sm flex-1 items-center gap-3 p-1 text-left active:scale-[.98]"
                  >
                    <span className="shrink-0">
                      <BadgeArt id={suggestion.id} />
                    </span>
                    <span>
                      <span className="block text-sm text-white/85">
                        Try a new adventure!
                      </span>
                      <span className="block font-display text-lg font-extrabold">
                        {suggestion.title}
                      </span>
                    </span>
                  </button>
                )}
              </div>
            </div>
            {active.length > 0 && (
              <section className="mt-5 space-y-3">
                <h2 className="font-display text-xl font-extrabold">
                  My current adventure
                </h2>
                {active.map((b) => {
                  const state = progress[b.id],
                    done = b.requirements.filter(
                      (r) =>
                        optimistic[b.id + ":" + r.id]?.checked ??
                        state.checked.includes(r.id),
                    ).length,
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
                      className="flex w-full items-center gap-3 rounded-3xl border-2 border-violet-300 bg-violet-50 p-3 text-left shadow-sm sm:gap-5 sm:p-4"
                    >
                      <BadgeArt id={b.id} percent={percent} />
                      <span className="min-w-0 flex-1">
                        <span className="block font-display text-xl font-extrabold text-violet-900">
                          {b.title}
                        </span>
                        <span
                          className="mt-2 block h-3 overflow-hidden rounded-full bg-violet-200"
                          role="progressbar"
                          aria-label="Mission progress"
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
                            ? "Ready for your parent!"
                            : done + " of " + total + " completed"}
                        </span>
                        <span className="mt-2 inline-block rounded-xl bg-violet-700 px-3 py-2 text-sm font-bold text-white sm:hidden">
                          Continue →
                        </span>
                      </span>
                      <span className="hidden shrink-0 rounded-2xl bg-violet-700 px-5 py-3 font-bold text-white sm:block">
                        {state.status === "awaiting_review"
                          ? "Open adventure"
                          : "Continue adventure"}{" "}
                        →
                      </span>
                    </button>
                  );
                })}
              </section>
            )}
            <section className="mt-5">
              <h2 className="font-display text-2xl font-extrabold">Explore</h2>
              <div
                aria-label="Filter badges by category"
                className="mt-3 flex gap-2 overflow-x-auto pb-3 [scrollbar-width:thin]"
              >
                <button
                  aria-pressed={!category}
                  onClick={() => changeCategory(null)}
                  className={`shrink-0 rounded-full px-4 py-2 font-bold ${!category ? "bg-violet-700 text-white" : "bg-white border border-violet-200 text-violet-900"}`}
                >
                  All
                </button>
                {catalog.map((g) => {
                  const [emoji, name] = categories[g.category] ?? [
                    "🧭",
                    g.category,
                  ];
                  const art = fluentArt[emoji];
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
                      className={`flex shrink-0 items-center gap-2 rounded-full px-3 py-2 font-bold whitespace-nowrap ${category === g.category ? "bg-violet-700 text-white" : "border border-violet-200 bg-white text-violet-900"}`}
                    >
                      {art ? (
                        <img
                          alt=""
                          src={art}
                          className="h-7 w-7 object-contain"
                        />
                      ) : (
                        <span aria-hidden className="text-xl">
                          {emoji}
                        </span>
                      )}
                      {name}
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
                    className="grid w-full shrink-0 snap-start grid-cols-2 content-start gap-2 p-1 sm:grid-cols-4"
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
                <div className="mt-1 flex justify-center gap-1 overflow-x-auto py-1 [scrollbar-width:none]">
                  {Array.from({ length: pages }, (_, i) => (
                    <button
                      key={i}
                      type="button"
                      aria-label={"Page " + (i + 1)}
                      aria-current={i === currentPage ? "page" : undefined}
                      onClick={() =>
                        sliderRef.current?.children[i]?.scrollIntoView({
                          block: "nearest",
                          inline: "start",
                          behavior: "smooth",
                        })
                      }
                      className="grid h-6 min-w-3 shrink-0 place-items-center"
                    >
                      <span
                        className={
                          "smooth-page-dot h-2 rounded-full " +
                          (i === currentPage
                            ? "w-6 bg-violet-600"
                            : "w-2 bg-violet-300")
                        }
                      />
                    </button>
                  ))}
                </div>
              )}
            </section>
          </>
        )}
        {approval !== null && (
          <div className="smooth-backdrop fixed inset-0 z-50 grid place-items-center bg-black/40 p-4">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void confirmReview();
              }}
              className="smooth-dialog w-full max-w-sm rounded-3xl bg-white p-6"
            >
              <h2 className="text-xl font-bold">Parent access</h2>
              {
                <p className="mt-2 text-sm text-ink-2">
                  Confirm the family password online to authorize badge
                  approvals.
                </p>
              }
              <input
                autoFocus
                type="password"
                disabled={saving}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="mt-4 w-full rounded-xl border border-line p-3"
                aria-label="Parent password"
              />
              <div className="mt-4 flex gap-2">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => {
                    setApproval(null);
                    setPassword("");
                  }}
                  className={kidBtn}
                >
                  Cancel
                </button>
                <button
                  disabled={saving}
                  className="rounded-xl bg-indigo-600 px-4 text-white"
                >
                  Confirm
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    </main>
  );
}

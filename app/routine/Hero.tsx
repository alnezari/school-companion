import { Arrival, type useWelcome } from "./Welcome";
import { Icon } from "./Icon";
import { useState, useLayoutEffect, useRef, useEffect } from "react";
import { AdminLock, useAdmin } from "@/components/AdminMode";
import { Mark, ParentTools } from "@/components/KidTop";
import { type Item, displayTime, mascot, moment, track, skyAt } from "./model";
import type { useRoutine } from "./useRoutine";
import Editor from "./Editor";

function List({
  items,
  past = false,
  done,
  ar,
  open,
  busy,
  correct,
  previewItem,
}: {
  items: Item[];
  past?: boolean;
  done: string[];
  ar: boolean;
  open: boolean;
  busy: boolean;
  correct?: (id: string) => void;
  previewItem?: (x: Item) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const id = items.at(-1)?.id;
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || !open) return;
    const reset = () => {
      el.scrollTop = past && id ? el.scrollHeight : 0;
    };
    reset();
    const resize = new ResizeObserver(reset);
    resize.observe(el);
    return () => resize.disconnect();
  }, [open, id, past]);
  return (
    <div
      className={past ? "rt-past" : "rt-later"}
      aria-hidden={!open}
      inert={!open}
      ref={ref}
      style={
        past ? ({ "--count": items.length } as React.CSSProperties) : undefined
      }
      tabIndex={open && items.length ? 0 : -1}
      role="region"
      aria-label={
        past
          ? ar
            ? "الأنشطة السابقة"
            : "Earlier activities"
          : ar
            ? "الأنشطة القادمة"
            : "Upcoming activities"
      }
    >
      {items.map((x) => {
        const checked = past && track(x) && done.includes(x.id);
        const missed = past && track(x) && !checked;
        const name = ar ? x.ar || x.en : x.en || x.ar;
        const content = (
          <>
            <bdi>{displayTime(x.at, ar)}</bdi>
            <span className="rt-dot" aria-hidden="true">
              {checked ? (
                <Icon name="check" />
              ) : missed ? (
                <Mark name="close" />
              ) : null}
            </span>
            <span>{name}</span>
          </>
        );
        const status = checked ? "done" : missed ? "missed" : "next";
        const description = name + " " + displayTime(x.at, ar, true);
        if (previewItem || (missed && correct)) {
          const action = previewItem
            ? ar
              ? "معاينة"
              : "Preview"
            : ar
              ? "إتمام"
              : "Mark complete";
          return (
            <button
              className="rt-entry"
              data-mark={status}
              key={x.id}
              type="button"
              disabled={busy}
              aria-label={action + " " + description}
              onClick={() => (previewItem ? previewItem(x) : correct?.(x.id))}
            >
              {content}
            </button>
          );
        }
        return (
          <div className="rt-entry" data-mark={status} key={x.id}>
            {content}
            {checked && (
              <span className="sr-only">{ar ? "مكتمل" : "Complete"}</span>
            )}
          </div>
        );
      })}
    </div>
  );
}
export function Hero({
  welcome,
  ar,
  clock,
  day,
  date,
  state,
  preview,
  setPreview,
  mock,
  setMock,
}: {
  ar: boolean;
  welcome: ReturnType<typeof useWelcome>;
  clock: string;
  day: string;
  date: string;
  state: ReturnType<typeof useRoutine>;
  mock: string[];
  setMock: (ids: string[]) => void;
  preview: string | null;
  setPreview: (value: string | null) => void;
}) {
  const { unlocked } = useAdmin();
  const { data, error, busy, save, retry } = state;
  const [expanded, toggle] = useState(false);
  const [editing, setEditing] = useState(false);

  const [receipt, setReceipt] = useState<string | null>(null);
  const tr = (en: string, arabic: string) => (ar ? arabic : en);
  const at = preview ?? clock;
  const done = preview ? mock : data?.day === day ? data.done : [];
  const items = data?.items ?? [];
  const { earlier, later, future, current, kind, next } = moment(
    items,
    done,
    at,
  );
  const ack =
    receipt &&
    done.includes(receipt) &&
    earlier.at(-1)?.id === receipt &&
    !current;
  const pose = ack ? (earlier.at(-1)?.kind ?? kind) : kind;
  const sky = skyAt(at);
  const greeting =
    sky === "morning"
      ? tr("Good morning, Taym!", "صباح الخير يا تيم!")
      : sky === "afternoon"
        ? tr("Good afternoon, Taym!", "مساء الخير يا تيم!")
        : tr("Good evening, Taym!", "مساء الخير يا تيم!");
  const label = (x: Item) => (ar ? x.ar || x.en : x.en || x.ar);
  const title = current
    ? label(current)
    : kind === "sleep"
      ? tr("Bedtime", "وقت النوم")
      : tr("Free time", "وقت الراحة");
  const canMark = current && track(current);
  useEffect(() => {
    if (!unlocked) {
      setEditing(false);
      setPreview(null);
      setMock([]);
    }
  }, [unlocked, setPreview, setMock]);
  useEffect(() => {
    if (!receipt) return;
    const timer = setTimeout(() => setReceipt(null), 3500);
    return () => clearTimeout(timer);
  }, [receipt]);
  function selectPreview(item: Item | null) {
    setReceipt(null);
    setMock(preview && item ? mock.filter((id) => id !== item.id) : []);
    setPreview(item?.at ?? null);
    toggle(false);
  }
  const list = {
    done,
    ar,
    open: expanded,
    busy,
    previewItem: unlocked ? selectPreview : undefined,
  };
  function mark(id: string, action: "finish" | "undo" | "correct") {
    if (!data || busy) return;
    const updated =
      action === "undo" ? done.filter((d) => d !== id) : [...done, id];
    if (action !== "correct") setReceipt(action === "undo" ? null : id);
    if (preview) setMock(updated);
    else
      void save({ ...data, day, done: updated }).then((ok) => {
        if (!ok) setReceipt(null);
      });
  }
  return (
    <>
      <header
        className="pp-hero rt-hero"
        data-expanded={expanded}
        data-kind={pose}
      >
        <Arrival {...welcome} />
        <ParentTools>
          <AdminLock />
        </ParentTools>
        <div className="rt-greet" data-greeting>
          {at && greeting}
        </div>
        {at && (
          <div className="rt-clock">
            <bdi>{displayTime(at, ar)}</bdi>
            <small>{at >= "12:00" ? tr("PM", "م") : tr("AM", "ص")}</small>
            {preview && (
              <button
                type="button"
                className="rt-live"
                onClick={() => selectPreview(null)}
              >
                {tr("End preview", "إنهاء المعاينة")}
              </button>
            )}
          </div>
        )}
        {at && <div className="rt-date">{date}</div>}
        {data && (
          <>
            <List
              {...list}
              past
              items={earlier}
              correct={(id) => mark(id, "correct")}
            />
            <div className="rt-main">
              <button
                type="button"
                className="rt-toggle"
                aria-expanded={expanded}
                onClick={() => toggle(!expanded)}
              >
                <span className="rt-heading">
                  <strong
                    data-long={title.length > 14}
                    data-medium={title.length > 10}
                  >
                    {title}
                  </strong>
                  <span className="rt-chevron">
                    <Icon name="down" />
                  </span>
                </span>
                {!expanded && next && (
                  <span className="rt-next">
                    {kind === "free"
                      ? tr("Free until ", "وقت حر حتى ")
                      : tr("Next · ", "بعدها · ")}
                    {kind === "free" ? (
                      <>
                        <bdi>{displayTime(next.at, ar)}</bdi>
                        {" · "}
                        {label(next)}
                      </>
                    ) : (
                      <>
                        {label(next)}
                        {tr(" at ", " الساعة ")}
                        <bdi>{displayTime(next.at, ar)}</bdi>
                      </>
                    )}
                  </span>
                )}
              </button>
              {unlocked && (
                <button
                  type="button"
                  aria-label={tr("Edit routine", "تعديل الروتين")}
                  className="rt-pencil"
                  onClick={() => setEditing(true)}
                >
                  <Icon name="pencil" />
                </button>
              )}
            </div>
            <List {...list} items={unlocked ? future : later} />
            {pose === "free" && (
              <svg
                className="rt-trail"
                viewBox="0 0 300 100"
                aria-hidden="true"
              >
                <path
                  d="M0 40C64 91 163 87 153 41S88 40 140 52Q200 70 300 23"
                  fill="none"
                  stroke="#559ee4"
                  strokeWidth="3"
                  strokeDasharray="6 9"
                  strokeLinecap="round"
                />
              </svg>
            )}
            <img
              className="rt-dino"
              fetchPriority="high"
              alt=""
              src={mascot(pose)}
              key={pose}
            />
            {(canMark || ack) && (
              <button
                type="button"
                className="rt-finish"
                data-checked={!!ack}
                disabled={busy}
                aria-label={
                  ack
                    ? tr("Undo completion", "تراجع عن الإنجاز")
                    : tr("Mark complete", "إتمام النشاط")
                }
                onClick={() => {
                  if (ack && receipt) mark(receipt, "undo");
                  else if (current) mark(current.id, "finish");
                }}
              >
                {ack ? (
                  <>
                    <Icon name="check" />
                    <small>{tr("Undo", "تراجع")}</small>
                  </>
                ) : (
                  <>
                    <i />
                    {tr("Done", "تمّ")}
                  </>
                )}
              </button>
            )}
          </>
        )}
        <svg
          className="rt-clouds"
          viewBox="0 0 820 150"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <path
            fill="#fff"
            opacity=".78"
            d="M0 51Q67 40 99 92Q156 69 206 116L620 118Q646 60 719 72Q745 1 820 12V150H0Z"
          />
          <path
            fill="var(--base)"
            d="M0 95C46 56 115 71 161 101C260 75 285 170 539 122C630 103 669 61 727 86Q763 44 820 57V150H0Z"
          />
        </svg>
        {error && (
          <button className="rt-error" type="button" onClick={retry}>
            {tr("Couldn’t sync · Retry", "تعذّر التحديث · إعادة المحاولة")}
          </button>
        )}
      </header>
      {unlocked && editing && data && (
        <Editor
          source={data}
          busy={busy}
          at={at}
          ar={ar}
          day={day}
          close={() => setEditing(false)}
          save={save}
        />
      )}
    </>
  );
}

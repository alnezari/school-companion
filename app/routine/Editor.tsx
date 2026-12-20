import { Icon } from "./Icon";
import { useEffect, useRef, useState } from "react";
import { Mark } from "@/components/KidTop";
import {
  mascot,
  byTime,
  categories,
  displayTime,
  swap,
  valid,
  type Item,
  type Kind,
  type Schedule,
} from "./model";

export default function Editor({
  ar,
  source,
  close,
  save,
  preview,
  at,
  test,
  busy,
  day,
}: {
  ar: boolean;
  source: Schedule;
  close: () => void;
  save: (next: Schedule) => Promise<boolean>;
  preview: boolean;
  at: string;
  test: (value: string | null) => void;
  busy: boolean;
  day: string;
}) {
  const tr = (en: string, arabic: string) => (ar ? arabic : en);
  const ref = useRef<HTMLDialogElement>(null);
  const [base] = useState(source);
  const [items, setItems] = useState(() => base.items.slice().sort(byTime));
  const [editing, setEditing] = useState<string | null>(null);
  const [remove, setRemove] = useState(false);
  const [failed, setFailed] = useState(false);
  const [time, setTime] = useState(at);
  const title = preview
    ? tr("Preview time", "معاينة الوقت")
    : tr("Edit routine", "تعديل الروتين");
  const category = (kind: Kind) => categories[kind][ar ? 1 : 0];
  const label = (x: Item) => (ar ? x.ar || x.en : x.en || x.ar);
  const update = (id: string, change: Partial<Item>) =>
    setItems((old) => old.map((x) => (x.id === id ? { ...x, ...change } : x)));
  const canSave = valid(items);
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);
  useEffect(() => {
    if (editing)
      ref.current
        ?.querySelector("[data-selected]")
        ?.scrollIntoView({ block: "nearest" });
    setRemove(false);
  }, [editing]);
  async function submit() {
    if (preview) {
      if (time) test(time);
      return;
    }
    if (!canSave || busy) return;
    const clean = items
      .map((x) => ({ ...x, en: x.en.trim(), ar: x.ar.trim() }))
      .sort(byTime);
    const ok = await save({
      ...base,
      items: clean,
      day,
      done:
        base.day === day
          ? base.done.filter((id) => clean.some((x) => x.id === id))
          : [],
    });
    if (ok) close();
    else setFailed(true);
  }
  function add() {
    const x: Item = {
      id: crypto.randomUUID(),
      at: time,
      en: "",
      ar: "",
      kind: "explore",
      enabled: true,
    };
    setItems([...items, x].sort(byTime));
    setEditing(x.id);
  }
  const buttonLabel = (action: string, x: Item) => action + " " + label(x);
  return (
    <dialog
      ref={ref}
      aria-label={title}
      className="rt-dialog smooth-dialog"
      onCancel={(event) => {
        if (busy) event.preventDefault();
        else close();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) close();
      }}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <header>
          <h2>{title}</h2>
          <button
            type="button"
            onClick={close}
            disabled={busy}
            aria-label={tr("Close", "إغلاق")}
          >
            <Mark name="close" />
          </button>
        </header>
        <div className="rt-list" inert={busy}>
          {preview ? (
            <>
              <p>
                {tr(
                  "Try a time and tap Done to test it. Preview checks disappear when you return to live time or lock.",
                  "جرّب وقتًا واضغط على تمّ. تُمسح علامات المعاينة عند العودة للوقت الفعلي أو القفل.",
                )}
              </p>
              <input
                type="time"
                dir="ltr"
                aria-label={title}
                required
                value={time}
                onChange={(e) => setTime(e.target.value)}
              />
              <div className="rt-shortcuts">
                {items
                  .filter((x) => x.enabled)
                  .map((x) => (
                    <button
                      key={x.id}
                      type="button"
                      aria-pressed={time === x.at}
                      onClick={() => setTime(x.at)}
                    >
                      {label(x)} <bdi>{displayTime(x.at, ar, true)}</bdi>
                    </button>
                  ))}
              </div>
            </>
          ) : (
            items.map((x, i) => (
              <div
                key={x.id}
                className="rt-item"
                data-selected={editing === x.id ? "" : undefined}
              >
                <div className="rt-row">
                  <button
                    type="button"
                    className="rt-name"
                    aria-expanded={editing === x.id}
                    onClick={() => {
                      setItems(items.slice().sort(byTime));
                      setEditing(editing === x.id ? null : x.id);
                    }}
                  >
                    <img alt="" width="48" height="48" src={mascot(x.kind)} />
                    <span>
                      {label(x) || tr("New activity", "نشاط جديد")}
                      <small>
                        <bdi>{displayTime(x.at, ar, true)}</bdi> ·{" "}
                        {x.enabled ? category(x.kind) : tr("Paused", "متوقّف")}
                      </small>
                    </span>
                  </button>
                  <button
                    type="button"
                    disabled={!i}
                    aria-label={buttonLabel(tr("Move earlier", "تقديم"), x)}
                    onClick={() => setItems(swap(items, i, -1))}
                  >
                    <Icon name="up" />
                  </button>
                  <button
                    type="button"
                    disabled={i === items.length - 1}
                    aria-label={buttonLabel(tr("Move later", "تأخير"), x)}
                    onClick={() => setItems(swap(items, i, 1))}
                  >
                    <Icon name="down" />
                  </button>
                </div>
                {editing === x.id && (
                  <div className="rt-fields">
                    <label>
                      {tr("Start time", "وقت البدء")}
                      <input
                        type="time"
                        dir="ltr"
                        required
                        value={x.at}
                        onChange={(e) => update(x.id, { at: e.target.value })}
                      />
                    </label>
                    <label>
                      {tr("Category", "الفئة")}
                      <select
                        value={x.kind}
                        onChange={(e) =>
                          update(x.id, { kind: e.target.value as Kind })
                        }
                      >
                        {(Object.keys(categories) as Kind[]).map((k) => (
                          <option key={k} value={k}>
                            {category(k)}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      English
                      <input
                        dir="ltr"
                        maxLength={32}
                        value={x.en}
                        onChange={(e) => update(x.id, { en: e.target.value })}
                      />
                    </label>
                    <label>
                      العربية
                      <input
                        dir="rtl"
                        maxLength={32}
                        value={x.ar}
                        onChange={(e) => update(x.id, { ar: e.target.value })}
                      />
                    </label>
                    <label className="rt-active">
                      <input
                        type="checkbox"
                        checked={x.enabled}
                        onChange={(e) =>
                          update(x.id, { enabled: e.target.checked })
                        }
                      />
                      {tr("Active", "مفعّل")}
                    </label>
                    <button
                      type="button"
                      className="rt-remove"
                      onClick={() => {
                        if (remove) {
                          setItems(items.filter((a) => a.id !== x.id));
                          setEditing(null);
                        } else setRemove(true);
                      }}
                    >
                      {remove
                        ? tr("Confirm removal", "تأكيد الحذف")
                        : tr("Delete", "حذف")}
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
        {!canSave && !preview && (
          <p role="alert">
            {tr(
              "Give each activity a name and each active one a different time.",
              "أضف اسمًا لكل نشاط ووقتًا مختلفًا لكل نشاط مفعّل.",
            )}
          </p>
        )}
        {failed && (
          <p role="alert">
            {tr(
              "Couldn’t save. Check your connection or reopen to load changes.",
              "تعذّر الحفظ. تحقق من الاتصال أو أعد فتح المحرّر لتحديث البيانات.",
            )}
          </p>
        )}
        <footer>
          {preview ? (
            <button type="button" onClick={() => test(null)}>
              {tr("Live time", "الوقت الفعلي")}
            </button>
          ) : (
            <button type="button" onClick={add} disabled={busy}>
              <Mark name="plus" />
              {tr("Add activity", "إضافة نشاط")}
            </button>
          )}
          <button className="pp-main" disabled={busy || (!preview && !canSave)}>
            {preview
              ? tr("Preview", "معاينة")
              : busy
                ? tr("Saving…", "جارٍ الحفظ…")
                : tr("Save", "حفظ")}
          </button>
        </footer>
      </form>
    </dialog>
  );
}

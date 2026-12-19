"use client";
import { useLang } from "@/lib/lang";
import { useEffect, useRef, useState } from "react";
import { pinVerifier } from "@/lib/admin";

function readPin(key: string) {
  try {
    return localStorage.getItem(key);
  } catch {
    return undefined;
  }
}

export function AdminPin({
  user,
  close,
  unlock,
}: {
  user: string;
  close: () => void;
  unlock: () => void;
}) {
  const ar = useLang()[0] === "ar";
  const tr = (en: string, arabic: string) => (ar ? arabic : en);
  const dialog = useRef<HTMLDialogElement>(null);
  const key = "taym.admin-pin.v1." + user;
  const [saved] = useState(() => readPin(key));
  const [first, setFirst] = useState("");
  const [digits, setDigits] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const title =
    saved === null
      ? first
        ? tr("Confirm PIN", "أكّد الرمز")
        : tr("Set a 4-digit PIN", "اختر رمزًا من 4 أرقام")
      : tr("Enter PIN", "أدخل الرمز");

  useEffect(() => {
    const el = dialog.current;
    el?.showModal();
    return () => el?.close();
  }, []);

  async function press(digit: string) {
    if (busy || saved === undefined) return;
    setMessage("");
    if (digit === "Backspace") {
      setDigits(digits.slice(0, -1));
      return;
    }
    const pin = digits + digit;
    setDigits(pin);
    if (pin.length !== 4) return;
    if (saved === null && !first) {
      setFirst(pin);
      setDigits("");
      return;
    }
    if (saved === null && pin !== first) {
      setFirst("");
      setDigits("");
      setMessage(
        tr(
          "PINs didn’t match. Start again.",
          "الرمزان غير متطابقين. حاول من جديد.",
        ),
      );
      return;
    }
    setBusy(true);
    try {
      const verifier = await pinVerifier(pin, saved?.split(".")[0]);
      if (!dialog.current?.open) return;
      if (readPin(key) !== saved) {
        setMessage(
          tr(
            "PIN changed. Close and reopen.",
            "تغيّر الرمز. أغلق النافذة وافتحها مجددًا.",
          ),
        );
        return;
      }
      if (saved === null) localStorage.setItem(key, verifier);
      else if (saved !== verifier) {
        setMessage(
          tr("Incorrect PIN. Try again.", "الرمز غير صحيح. حاول مرة أخرى."),
        );
        return;
      }
      unlock();
    } catch {
      setMessage("Couldn’t check PIN on this device.");
    } finally {
      setBusy(false);
      setDigits("");
    }
  }

  return (
    <dialog
      ref={dialog}
      aria-modal="true"
      aria-labelledby="pin-title"
      dir="ltr"
      className="m-auto max-h-[96dvh] w-[min(20rem,94vw)] rounded-3xl bg-white p-4 text-center text-ink shadow-xl backdrop:bg-black/40"
      onCancel={close}
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          const r = e.currentTarget.getBoundingClientRect();
          if (
            e.clientX < r.left ||
            e.clientX > r.right ||
            e.clientY < r.top ||
            e.clientY > r.bottom
          )
            close();
        }
      }}
      onKeyDown={(e) => {
        if (e.ctrlKey || e.altKey || e.metaKey) return;
        if (/^[0-9]$/.test(e.key) || e.key === "Backspace") {
          e.preventDefault();
          if (!e.repeat) void press(e.key);
        }
      }}
    >
      <h2
        id="pin-title"
        aria-live="polite"
        className="font-display text-xl font-extrabold"
      >
        {title}
      </h2>
      <div
        className="my-2 flex justify-center gap-4"
        role="status"
        aria-label={
          ar
            ? "أدخلت " + digits.length + " من 4 أرقام"
            : digits.length + " of 4 digits entered"
        }
      >
        {[0, 1, 2, 3].map((i) => (
          <span
            key={i}
            className={
              "size-3 rounded-full border-2 border-accent " +
              (i < digits.length ? "bg-accent" : "")
            }
          />
        ))}
      </div>
      <p
        aria-live="polite"
        className={
          "mb-2 min-h-5 text-sm " + (message ? "text-red" : "text-ink-2")
        }
      >
        {saved === undefined
          ? tr("Device storage is unavailable.", "تعذّر الحفظ على الجهاز.")
          : message ||
            (saved === null
              ? first
                ? tr("Enter the same PIN again.", "أدخل الرمز نفسه مرة أخرى.")
                : tr("For this device only", "لهذا الجهاز فقط")
              : "")}
      </p>
      <div dir="ltr" className="grid grid-cols-3 gap-2">
        {[
          "1",
          "2",
          "3",
          "4",
          "5",
          "6",
          "7",
          "8",
          "9",
          "Cancel",
          "0",
          "Backspace",
        ].map((n) => (
          <button
            key={n}
            type="button"
            aria-label={
              ar && n === "Backspace"
                ? "مسح"
                : ar && n === "Cancel"
                  ? "إلغاء"
                  : n
            }
            disabled={n !== "Cancel" && (busy || saved === undefined)}
            className={
              "h-[clamp(2.75rem,13dvh,3.5rem)] touch-manipulation rounded-2xl font-display font-extrabold active:bg-accent-soft " +
              (n === "Cancel" ? "text-base text-ink-2" : "bg-paper text-2xl")
            }
            onClick={() => (n === "Cancel" ? close() : void press(n))}
          >
            {n === "Backspace" ? "⌫" : ar && n === "Cancel" ? "إلغاء" : n}
          </button>
        ))}
      </div>
    </dialog>
  );
}

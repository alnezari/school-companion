"use client";
import { useEffect, useState, useRef } from "react";
import { motion, useReducedMotion } from "motion/react";
export function BusyOverlay({
  label,
  slowLabel,
  cancelLabel,
  onCancel,
}: {
  label: string;
  slowLabel: string;
  cancelLabel: string;
  onCancel: () => void;
}) {
  const [slow, setSlow] = useState(false);
  const reduced = useReducedMotion();
  const cancel = useRef(onCancel);
  cancel.current = onCancel;
  useEffect(() => {
    const t = setTimeout(() => setSlow(true), 6000);
    const end = setTimeout(() => cancel.current(), 20000);
    return () => {
      clearTimeout(t);
      clearTimeout(end);
    };
  }, []);
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={label}
      className="smooth-backdrop fixed inset-0 z-[100] grid place-items-center bg-black/25 p-4"
    >
      <div className="smooth-dialog grid w-full max-w-[220px] gap-2 rounded-[2rem] bg-kid p-4 text-center shadow-xl">
        <div
          role="status"
          className="flex h-10 items-center justify-center gap-3"
        >
          {["#F27D26", "#2457C5", "#1E8E4E"].map((c, i) => (
            <motion.span
              key={c}
              className="h-3.5 w-3.5 rounded-full"
              style={{ background: c }}
              animate={reduced ? {} : { y: [0, -5, 0] }}
              transition={{ repeat: Infinity, duration: 0.9, delay: i * 0.12 }}
            />
          ))}
        </div>
        <p aria-live="polite" className="font-display text-base font-extrabold">
          {slow ? slowLabel : label}
        </p>
        {slow && (
          <button
            className="text-sm font-semibold text-ink-2"
            onClick={onCancel}
          >
            {cancelLabel}
          </button>
        )}
      </div>
    </div>
  );
}

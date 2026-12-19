"use client";
import { useLang } from "@/lib/lang";
import Link from "next/link";
import type { ReactNode } from "react";

export function ParentTools({ children }: { children: ReactNode }) {
  return (
    <div className="pp-tools">
      <LanguageSwitch />
      {children}
    </div>
  );
}
function LanguageSwitch() {
  const [lang, setLang] = useLang();
  const ar = lang === "ar";
  return (
    <button
      type="button"
      className="pp-round pp-lang"
      lang={ar ? "en" : "ar"}
      aria-label={ar ? "Switch to English" : "التبديل إلى العربية"}
      onClick={() => setLang(ar ? "en" : "ar")}
    >
      {ar ? "EN" : "عربي"}
    </button>
  );
}
export const kidBtn =
  "inline-flex h-12 items-center justify-center gap-1.5 rounded-full border border-line bg-white px-4 font-display text-xl font-extrabold text-ink shadow-sm transition-[scale,color,background-color,border-color] duration-[120ms] ease-[cubic-bezier(.165,.84,.44,1)] active:scale-[.98] motion-reduce:active:scale-100";
export function KidTop({
  title,
  art,
  actions,
  back,
  backLabel = "Back",
}: {
  title: ReactNode;
  art: "school" | "library" | "compass" | React.ReactElement;
  actions: ReactNode;
  back?: () => void;
  backLabel?: string;
}) {
  const ar = useLang()[0] === "ar";
  return (
    <header className="pp-head">
      <div className="pp-nav">
        {back ? (
          <button className="pp-round" aria-label={backLabel} onClick={back}>
            <Mark name="back" />
          </button>
        ) : (
          <Link
            href="/"
            className="pp-round"
            aria-label={ar ? "الرئيسية" : "Home"}
          >
            <Mark name="home" />
          </Link>
        )}
      </div>
      <h1>
        {typeof art === "string" ? (
          <img width="56" height="56" alt="" src={"/paper/" + art + ".webp"} />
        ) : (
          art
        )}
        {title}
      </h1>
      <ParentTools>{actions}</ParentTools>
    </header>
  );
}
const lines = {
  camera:
    "M4 7h3l2-3h6l2 3h3q2 0 2 2v9q0 2-2 2H4q-2 0-2-2V9q0-2 2-2ZM16 13a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z",
  keys: "M4 5h16q2 0 2 2v10q0 2-2 2H4q-2 0-2-2V7q0-2 2-2M6 9h.1m3.9 0h.1m3.9 0h.1m3.9 0h.1M6 12h.1m3.9 0h.1m3.9 0h.1m3.9 0h.1M9 15h6",
  home: "M3 10 12 3l9 7v9q0 2-2 2h-5v-7h-4v7H5q-2 0-2-2Z",
  back: "M20 12H4m7-7-7 7 7 7",
  arrow: "M4 12h16m-7-7 7 7-7 7",
  plus: "M12 4v16M4 12h16",
  locked:
    "M7 10V7a5 5 0 0 1 10 0v3M5 10h14q1 0 1 2v7q0 2-2 2H6q-2 0-2-2v-7q0-2 1-2M12 15v2",
  open: "M7 10V7a5 5 0 0 1 9.8-1.4M5 10h14q1 0 1 2v7q0 2-2 2H6q-2 0-2-2v-7q0-2 1-2M12 15v2",
  award: "M19 9a7 7 0 1 1-14 0 7 7 0 1 1 14 0ZM8 15l-1 7 5-3 5 3-1-7",
  book: "M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1Zm0 0v14",
  pause: "M6 5h4v14H6zM14 5h4v14h-4z",
  close: "M6 6l12 12M6 18 18 6",
};
export function Mark({ name }: { name: keyof typeof lines }) {
  return (
    <svg
      className={"pp-icon pp-" + name}
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={lines[name]} />
    </svg>
  );
}

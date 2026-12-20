"use client";

import { Mark } from "@/components/KidTop";
import { Celebration } from "@/components/Pilot";
import type { Lang } from "@/lib/i18n";
import { useEffect, useRef, useState } from "react";
import { cards } from "./cards";
import "./discovery.css";

function Stars() {
  return (
    <svg
      width="23"
      height="23"
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
    >
      <path d="M9 3Q10 12 18 13Q10 14 9 23Q8 14 0 13Q8 12 9 3M19 0Q20 5 24 6Q20 7 19 12Q18 7 14 6Q18 5 19 0" />
    </svg>
  );
}

function Photo({ src }: { src: string }) {
  const [failed, setFailed] = useState(false);
  return (
    <img
      src={failed ? "/paper/pilot.webp" : src}
      alt=""
      referrerPolicy="no-referrer"
      fetchPriority="low"
      decoding="async"
      onError={() => setFailed(true)}
    />
  );
}

type Props = { lang: Lang; day: string; user: string; unlocked: boolean };
export function Discovery({ lang, day, user, unlocked }: Props) {
  const ar = lang === "ar";
  const today = (Date.parse(day) / 86400000) % cards.length;
  const card = cards[today];
  const key = "taym.discovery." + user;
  const [done, setDone] = useState(false);
  const [open, setOpen] = useState(false);
  const [preview, setPreview] = useState(today);
  const index = unlocked ? preview : today;
  const title = ar ? "اكتشاف اليوم" : "Today’s discovery";
  useEffect(() => {
    function sync() {
      try {
        setDone(localStorage.getItem(key) === day);
      } catch {}
    }
    sync();
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, [day, key]);

  return (
    <div className="discover">
      <button
        type="button"
        className="pp-card dc-card"
        data-done={done}
        aria-haspopup="dialog"
        onClick={() => {
          setPreview(today);
          setOpen(true);
        }}
      >
        <span className="dc-topic">
          <img alt="" src={"/paper/" + card.id + ".webp"} />
          {!done && <Stars />}
        </span>
        <span>
          <span className="dc-label">
            {title}
            {done && <span>{ar ? "✓ تمّ" : "✓ Done"}</span>}
          </span>
          <strong>{card[lang].question}</strong>
        </span>
        <span className="pp-round">
          <Mark name="arrow" />
        </span>
      </button>
      {open && (
        <Story
          key={lang + index}
          index={index}
          lang={lang}
          close={() => setOpen(false)}
          preview={unlocked ? setPreview : undefined}
          reviewed={index === today && done}
          finish={() => {
            if (index !== today || unlocked) return;
            setDone(true);
            try {
              localStorage.setItem(key, day);
            } catch {}
          }}
        />
      )}
    </div>
  );
}

function Story({
  index,
  lang,
  close,
  preview,
  reviewed,
  finish,
}: {
  index: number;
  lang: Lang;
  close: () => void;
  preview?: (i: number) => void;
  reviewed: boolean;
  finish: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const voice = useRef<SpeechSynthesisUtterance | null>(null);
  const [won, setWon] = useState(false);
  const [movie, setMovie] = useState(false);
  const [failed, setFailed] = useState(false);
  const [reading, setReading] = useState(false);
  const [noAudio, setNoAudio] = useState(false);
  const d = cards[index],
    text = d[lang],
    ar = lang === "ar";
  const tr = (en: string, arabic: string) => (ar ? arabic : en);
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => {
      dialog?.close();
      if (voice.current) {
        voice.current = null;
        window.speechSynthesis.cancel();
      }
    };
  }, []);
  function stop() {
    if (voice.current) {
      voice.current = null;
      window.speechSynthesis.cancel();
    }
    setReading(false);
  }
  function listen() {
    if (reading) return stop();
    ref.current?.querySelector("video")?.pause();
    const synth = window.speechSynthesis;
    const voices = synth
      .getVoices()
      .filter(
        (v) => v.localService && v.lang.toLowerCase().split(/[-_]/)[0] === lang,
      );
    const best =
      voices.find((v) => /premium|enhanced|natural|neural/i.test(v.name)) ??
      voices.find((v) => v.default) ??
      voices[0];
    if (!best) return setNoAudio(true);
    const line = new SpeechSynthesisUtterance(
      [text.question, text.answer, text.detail].join(" "),
    );
    line.voice = best;
    line.lang = best.lang;
    line.rate = 0.94;
    voice.current = line;
    line.onend = () => {
      if (voice.current === line) {
        voice.current = null;
        setReading(false);
      }
    };
    line.onerror = () => {
      if (voice.current === line) {
        voice.current = null;
        setReading(false);
        setNoAudio(true);
      }
    };
    setReading(true);
    synth.speak(line);
  }
  const done = tr("Done", "تمّ");
  return (
    <dialog
      className="dc-dialog smooth-dialog"
      ref={ref}
      onCancel={close}
      aria-label={text.question}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div className="dc-inside">
        {won ? (
          <div role="status">
            <Celebration heading={tr("You got it, Taym!", "أحسنت يا تيم!")}>
              {text.takeaway}
            </Celebration>
            <button type="button" className="pp-main" onClick={close}>
              {done}
            </button>
          </div>
        ) : (
          <>
            <div className="dc-bar">
              <span className="dc-label">
                <Stars />
                {preview
                  ? tr("Parent preview", "معاينة الوالدين")
                  : tr("Today’s discovery", "اكتشاف اليوم")}
              </span>
              <button
                type="button"
                className="pp-round"
                aria-label={tr("Close", "إغلاق")}
                onClick={close}
              >
                <Mark name="close" />
              </button>
            </div>
            {preview && (
              <div className="dc-picker">
                {cards.map((c, i) => (
                  <button
                    key={c.id}
                    type="button"
                    aria-pressed={i === index}
                    onClick={() => preview(i)}
                  >
                    {c[lang].label}
                  </button>
                ))}
              </div>
            )}
            <div className="dc-media">
              {movie ? (
                <video
                  controls
                  playsInline
                  autoPlay
                  aria-label={text.question}
                  src={d.film}
                  onPlay={stop}
                  onError={() => {
                    setMovie(false);
                    setFailed(true);
                  }}
                />
              ) : (
                <Photo src={d.image} />
              )}
            </div>
            <h2>{text.question}</h2>
            <p>{text.answer}</p>
            <p>{text.detail}</p>
            <div className="dc-actions">
              {"speechSynthesis" in window && !noAudio && (
                <button type="button" onClick={listen} aria-pressed={reading}>
                  {reading ? tr("Stop", "إيقاف") : tr("Listen", "استمع")}
                </button>
              )}
              {!failed && (
                <button
                  type="button"
                  onClick={() => {
                    stop();
                    setMovie(!movie);
                    ref.current?.scrollTo(0, 0);
                  }}
                  aria-pressed={movie}
                >
                  {movie ? tr("Show photo", "الصورة") : tr("Watch", "شاهد")}{" "}
                  <bdi>{d.source}</bdi>
                </button>
              )}
              <button
                type="button"
                className="pp-main"
                onClick={() => {
                  if (reviewed && !preview) return close();
                  stop();
                  finish();
                  setWon(true);
                }}
              >
                {reviewed && !preview
                  ? done
                  : tr("I discovered it!", "اكتشفتها!")}
              </button>
            </div>
            {(failed || noAudio) && (
              <small role="status">
                {failed && tr("Video unavailable. ", "الفيديو غير متاح. ")}
                {noAudio &&
                  tr(
                    "No matching voice available.",
                    "الصوت غير متاح بهذه اللغة.",
                  )}
              </small>
            )}
          </>
        )}
      </div>
    </dialog>
  );
}

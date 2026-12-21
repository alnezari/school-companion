"use client";

import { useRouter } from "next/navigation";

import { currentWeek } from "@/lib/school-read";
import { prepareShelf } from "@/lib/shelf";

import { useLang } from "@/lib/lang";
import { t } from "@/lib/i18n";
import { useAdmin } from "@/components/AdminMode";
import { Welcome, useWelcome } from "./routine/Welcome";
import { Hero } from "./routine/Hero";
import { moment, skyAt } from "./routine/model";
import { useRoutine } from "./routine/useRoutine";
import "./routine/home.css";

import { Mark } from "@/components/KidTop";
import { Discovery } from "./discovery/Discovery";
import { TZ, todayISO } from "@/lib/schedule";
import { useEffect, useState } from "react";

export default function Launcher() {
  const router = useRouter();
  const welcome = useWelcome();
  const [lang] = useLang();
  const d = t(lang);
  const { unlocked, scope } = useAdmin();
  const ar = lang === "ar";
  const [clock, setClock] = useState("");
  const [simulation, setPreview] = useState<string | null>(null);
  const [mock, setMock] = useState<string[]>([]);
  const preview = unlocked ? simulation : null;
  const state = useRoutine(scope);
  const [day, setDay] = useState("");
  const [date, setDate] = useState("");
  useEffect(() => {
    const format = new Intl.DateTimeFormat(
      ar ? "ar-SA-u-ca-gregory" : "en-GB",
      { weekday: "long", day: "numeric", month: "long", timeZone: TZ },
    );
    const time = new Intl.DateTimeFormat("en-GB", {
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
      timeZone: TZ,
    });
    let timer: number;
    const refresh = () => {
      setClock(time.format(new Date()));
      setDate(format.format(new Date()));
      setDay(todayISO());
      window.clearTimeout(timer);
      timer = window.setTimeout(refresh, 60000 - (Date.now() % 60000) + 30);
    };
    refresh();
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [ar]);
  const at = preview ?? clock;
  const { data } = state;
  const kind = moment(
    data?.items ?? [],
    preview ? mock : data?.day === day ? data.done : [],
    at,
  ).kind;
  const apps = [
    {
      href: "/school-v2",
      art: "school",
      title: d.schoolApp,
      sub:
        kind === "study"
          ? ar
            ? "أذاكر الآن"
            : "Study now"
          : ar
            ? "راجع وتعلّم"
            : "Learn and practise",
    },
    {
      href: "/books",
      art: "library",
      title: ar ? "مكتبتي" : "My Library",
      sub:
        kind === "reading"
          ? ar
            ? "أقرأ الآن"
            : "Read now"
          : ar
            ? "اقرأ كتابًا"
            : "Read a book",
    },
  ];
  function prepare(href: string) {
    if (scope && href === "/books") void prepareShelf(scope).catch(() => {});
    if (scope && href === "/school-v2")
      void currentWeek.read(scope).catch(() => {});
  }
  function open(href: string) {
    prepare(href);
    router.push(href);
  }
  return (
    <main
      className="pp pp-home rt-home"
      data-sky={at ? skyAt(at) : undefined}
      data-flight={welcome.phase}
      onPointerDownCapture={
        welcome.phase === "flying"
          ? (event) => {
              if (!(event.target as Element).closest(".rt-welcome"))
                welcome.skip();
            }
          : undefined
      }
    >
      <Welcome {...welcome} ar={ar} />
      <div className="pp-wrap">
        <Hero
          welcome={welcome}
          mock={mock}
          setMock={setMock}
          ar={ar}
          state={state}
          key={day}
          clock={clock}
          preview={preview}
          setPreview={setPreview}
          day={day}
          date={date}
        />
        <div className="rt-discovery">
          {day && scope && (
            <Discovery
              key={day + scope.user + unlocked}
              user={scope.user}
              day={day}
              lang={lang}
              unlocked={unlocked}
            />
          )}
        </div>
        <div className="pp-apps" inert={!scope}>
          {apps.map((a) => (
            <button
              data-active={
                (a.art === "school" && kind === "study") ||
                (a.art === "library" && kind === "reading")
              }
              key={a.href}
              onPointerDown={(event) => {
                if (event.isPrimary && event.button === 0) prepare(a.href);
              }}
              onClick={() => open(a.href)}
              className={"pp-card pp-app pp-" + a.art}
            >
              <img
                alt=""
                src={"/paper/" + a.art + ".webp"}
                width="156"
                height="156"
              />
              <span className="pp-app-title">{a.title}</span>
              <span className="pp-sub">{a.sub}</span>
              <span className="pp-move">
                <Mark name="arrow" />
              </span>
            </button>
          ))}
        </div>
      </div>
    </main>
  );
}

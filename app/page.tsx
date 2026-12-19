"use client";

import { useRouter } from "next/navigation";

import { adventures } from "@/lib/quest/read";
import { currentWeek } from "@/lib/school-read";
import { prepareShelf } from "@/lib/shelf";
import { motion } from "motion/react";
import { useLang } from "@/lib/lang";
import { t } from "@/lib/i18n";
import { AdminLock, useAdmin } from "@/components/AdminMode";
import { TAP, enter } from "@/lib/motion";

import { Mark, ParentTools } from "@/components/KidTop";
import { TZ } from "@/lib/schedule";
import { useEffect, useState } from "react";

export default function Launcher() {
  const router = useRouter();
  const [lang] = useLang();
  const d = t(lang);
  const { unlocked, scope } = useAdmin();
  const ar = lang === "ar";
  const [date, setDate] = useState("");
  useEffect(() => {
    const format = new Intl.DateTimeFormat(
      ar ? "ar-SA-u-ca-gregory" : "en-GB",
      { weekday: "long", day: "numeric", month: "long", timeZone: TZ },
    );
    const refresh = () => setDate(format.format(new Date()));
    refresh();
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  }, [ar]);
  const apps = [
    {
      href: "/school-v2",
      art: "school",
      title: d.schoolApp,
      sub: ar ? "راجع وتعلّم" : "Learn and practise",
    },
    {
      href: "/books",
      art: "library",
      title: ar ? "مكتبتي" : "My Library",
      sub: ar ? "اقرأ كتابًا" : "Read a book",
    },
    {
      href: "/quest",
      art: "compass",
      title: ar ? "مغامراتي" : "My Quest",
      sub: ar ? "اجمع الأوسمة" : "Earn badges",
    },
  ].filter((a) => a.href !== "/quest" || unlocked);
  function prepare(href: string) {
    if (unlocked && scope && href === "/quest")
      void adventures.read(scope).catch(() => {});
    if (scope && href === "/books") void prepareShelf(scope).catch(() => {});
    if (scope && href === "/school-v2")
      void currentWeek.read(scope).catch(() => {});
  }
  function open(href: string) {
    prepare(href);
    router.push(href);
  }
  return (
    <main className="pp pp-home">
      <div className="pp-wrap">
        <motion.header {...enter(0)} className="pp-hero">
          <div className="pp-date">{date}</div>
          <ParentTools>
            <AdminLock />
          </ParentTools>
          <h1 data-greeting>{ar ? "أهلًا، تيم!" : "Hi, Taym!"}</h1>
          <p>{ar ? "إلى أين اليوم؟" : "Where to today?"}</p>
          <img
            src="/paper/pilot.webp"
            fetchPriority="high"
            alt=""
            width="1092"
            height="728"
          />
        </motion.header>
        <div className="pp-apps">
          {apps.map((a, i) => (
            <motion.button
              data-motion-press
              key={a.href}
              {...enter(i + 1)}
              whileTap={TAP}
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
            </motion.button>
          ))}
        </div>
      </div>
    </main>
  );
}

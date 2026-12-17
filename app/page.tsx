"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase/client";
import { recentRead } from "@/lib/launch";
import { currentWeek } from "@/lib/school-read";
import { prepareShelf } from "@/lib/shelf";
import { motion } from "motion/react";
import { useLang } from "@/lib/lang";
import { t } from "@/lib/i18n";
import { AdminLock, useAdmin } from "@/components/AdminMode";
import { TAP, enter } from "@/lib/motion";

const childName = recentRead(async () => {
  const { data, error } = await supabase()
    .from("settings")
    .select("value")
    .eq("key", "child_name")
    .maybeSingle();
  if (error) throw error;
  return data?.value || "TAYM";
}, 300000);

export default function Launcher() {
  const router = useRouter();
  const [lang] = useLang();
  const d = t(lang);
  const { unlocked, scope } = useAdmin();
  const [name, setName] = useState("TAYM");
  useEffect(() => {
    if (!scope) return;
    let active = true;
    childName
      .read(scope)
      .then((value) => {
        if (active) setName(value);
      })
      .catch(() => {});
    const timer = window.setTimeout(() => {
      if (
        document.hidden ||
        (navigator as Navigator & { connection?: { saveData?: boolean } })
          .connection?.saveData
      )
        return;
      void currentWeek.read(scope).catch(() => {});
      void prepareShelf(scope).catch(() => {});
    }, 250);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [scope]);
  useEffect(() => {
    router.prefetch("/school-v2");
    router.prefetch("/books");
  }, [router]);
  useEffect(() => {
    if (unlocked) router.prefetch("/quest");
  }, [router, unlocked]);
  const apps = [
    {
      href: "/school-v2",
      icon: "📚",
      title: d.schoolApp,
      sub: lang === "ar" ? "راجع وتعلم" : "Review, learn and complete homework",
      bg: "linear-gradient(160deg,#FFB347,#F27D26)",
    },
    {
      href: "/books",
      icon: "📚",
      title: lang === "ar" ? "مكتبتي" : "My Library",
      sub: lang === "ar" ? "اقرأ واجمع كتبك" : "Read and grow your bookshelf",
      bg: "linear-gradient(160deg,#65C98C,#1E8E4E)",
    },
    {
      href: "/quest",
      icon: "🧭",
      title: "My Quest",
      sub: "Discover, create and earn badges",
      bg: "linear-gradient(160deg,#9274EE,#5134A8)",
    },
  ].filter((a) => a.href !== "/quest" || unlocked);
  function open(href: string) {
    if (scope && href === "/books") void prepareShelf(scope).catch(() => {});
    if (scope && href === "/school-v2")
      void currentWeek.read(scope).catch(() => {});
    router.push(href);
  }
  return (
    <main className="min-h-dvh bg-kid px-4 pb-8 pt-4 sm:px-6 lg:px-10">
      <motion.header
        {...enter(0)}
        className="mx-auto flex max-w-5xl items-start justify-between gap-3"
      >
        <h1 className="font-display text-3xl font-extrabold sm:text-4xl">
          {d.hi} {name} 👋
        </h1>
        <AdminLock />
      </motion.header>
      <div className="mx-auto mt-8 grid max-w-5xl grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4 sm:gap-5">
        {apps.map((a, i) => (
          <motion.button
            data-motion-press
            key={a.href}
            {...enter(i + 1)}
            whileTap={TAP}
            onClick={() => open(a.href)}
            className="flex min-h-56 flex-col items-center justify-center rounded-[2rem] p-8 text-center text-white shadow-lg sm:min-h-72"
            style={{ background: a.bg }}
          >
            <span className="text-7xl drop-shadow sm:text-8xl">{a.icon}</span>
            <span className="mt-4 font-display text-3xl font-extrabold sm:text-4xl">
              {a.title}
            </span>
            <span className="mt-1 text-lg text-white/90">{a.sub}</span>
          </motion.button>
        ))}
      </div>
    </main>
  );
}

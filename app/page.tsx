"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { motion } from "motion/react";
import { useLang } from "@/lib/lang";
import { t } from "@/lib/i18n";
import { loadSettings } from "@/lib/data";
import { SPRING, TAP, enter } from "@/lib/motion";
import { ParentGate, UNLOCK_KEY } from "@/components/ParentGate";
import { kidBtn } from "@/components/KidTop";

// The child's launcher: two big "apps" like a store. Tap one and the tile itself grows into its page.
export default function Launcher() {
  const router = useRouter();
  const [lang] = useLang("kid");
  const d = t(lang);
  const [settings, setSettings] = useState<Record<string, string>>({});
  const [gate, setGate] = useState(false);
  useEffect(() => { loadSettings().then(setSettings); }, []);
  useEffect(() => { router.prefetch("/school-v2"); router.prefetch("/day"); router.prefetch("/books"); router.prefetch("/quest"); }, [router]);
  const name = settings.child_name || "Taym";
  const apps = [
    { href: "/parent/explore", icon: "🧭", title: "Explore Activities", sub: lang === "ar" ? "اكتشف الأنشطة والمهارات" : "Discover activities and skills", bg: "linear-gradient(160deg,#38B2A0,#08786D)" },
    { href: "/school-v2", icon: "📚", title: d.schoolApp, sub: lang === "ar" ? "راجع وتعلم" : "Review, learn and complete homework", bg: "linear-gradient(160deg,#FFB347,#F27D26)" },
    { href: "/day", icon: "🗓️", title: d.dayApp, sub: d.dayAppSub, bg: "linear-gradient(160deg,#5AC8FA,#2457C5)" },
    { href: "/books", icon: "📚", title: lang === "ar" ? "مكتبتي" : "My Library", sub: lang === "ar" ? "اقرأ واجمع كتبك" : "Read and grow your bookshelf", bg: "linear-gradient(160deg,#65C98C,#1E8E4E)" },
    { href: "/quest", icon: "🧭", title: "My Quest", sub: "Discover, create and earn badges", bg: "linear-gradient(160deg,#9274EE,#5134A8)" },
  ];
  // Navigation starts immediately; touch feedback never delays routing.
  function open(href: string) { router.push(href); }
  return (
    <main className="min-h-dvh bg-kid px-4 pb-8 pt-4 sm:px-6 lg:px-10">
      <motion.header {...enter(0)} className="mx-auto flex max-w-5xl items-start justify-between gap-3">
        <h1 className="font-display text-3xl font-extrabold sm:text-4xl">{d.hi} {name} 👋</h1>
        <motion.button data-motion-press whileTap={TAP} transition={SPRING.follow} onClick={() => { if (settings.parent_pin_enabled === "false") { try { sessionStorage.setItem(UNLOCK_KEY, "1"); } catch {} router.push("/parent"); } else setGate(true); }} className={`${kidBtn} text-base`}>🔒 {d.parents}</motion.button>
      </motion.header>
      <div className="mx-auto mt-8 grid max-w-5xl grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4 sm:gap-5">
        {apps.map((a, i) => (
          <motion.button data-motion-press key={a.href} {...enter(i + 1)} whileTap={TAP} onClick={() => open(a.href)}
            className="flex min-h-56 flex-col items-center justify-center rounded-[2rem] p-8 text-center text-white shadow-lg sm:min-h-72" style={{ background: a.bg }}>
            <span className="text-7xl drop-shadow sm:text-8xl">{a.icon}</span>
            <span className="mt-4 font-display text-3xl font-extrabold sm:text-4xl">{a.title}</span>
            <span className="mt-1 text-lg text-white/90">{a.sub}</span>
          </motion.button>
        ))}
      </div>
      <motion.div {...enter(4)} className="mx-auto mt-6 flex max-w-5xl justify-center">
        <motion.a data-motion-press whileTap={TAP} transition={SPRING.follow} href="/stars" className={`${kidBtn} px-6`}>⭐ {d.stars}</motion.a>
      </motion.div>
      {gate && <ParentGate pin={settings.parent_pin || "1234"} d={d} onClose={() => setGate(false)} />}
    </main>
  );
}

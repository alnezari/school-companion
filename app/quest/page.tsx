"use client";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { adventures } from "@/lib/quest/read";
import { useAdmin } from "@/components/AdminMode";

const Quest = dynamic(() => import("./Quest"), { ssr: false });
export default function QuestPage() {
  const router = useRouter(),
    { ready, unlocked, scope } = useAdmin();
  useEffect(() => {
    if (ready && !unlocked) router.replace("/");
    if (ready && unlocked && scope) void adventures.read(scope).catch(() => {});
  }, [router, ready, unlocked, scope]);
  return ready && unlocked && scope ? <Quest scope={scope} /> : null;
}

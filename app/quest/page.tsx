"use client";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useAdmin } from "@/components/AdminMode";

const Quest = dynamic(() => import("./Quest"), { ssr: false });
export default function QuestPage() {
  const router = useRouter(),
    { ready, unlocked } = useAdmin();
  useEffect(() => {
    if (ready && !unlocked) router.replace("/");
  }, [router, ready, unlocked]);
  return ready && unlocked ? <Quest /> : null;
}

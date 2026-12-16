"use client";
import { createBrowserClient } from "@supabase/ssr";
import { SUPABASE_URL, SUPABASE_KEY } from "./env";
import { clearFamilyLock, syncFamilyLockUser } from "../family-lock";

let client: ReturnType<typeof createBrowserClient> | null = null;
export function supabase() {
  if (!client) {
    client = createBrowserClient(SUPABASE_URL, SUPABASE_KEY);
    if (typeof window !== "undefined") client.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_OUT" || event === "USER_UPDATED") clearFamilyLock();
      syncFamilyLockUser(session?.user.id ?? null);
    });
  }
  return client;
}

"use client";
import { createBrowserClient } from "@supabase/ssr";
import type { AuthChangeEvent, Session } from "@supabase/supabase-js";
import { SUPABASE_URL, SUPABASE_KEY } from "./env";
import { clearFamilyLock, syncFamilyLockUser } from "../family-lock";

let client: ReturnType<typeof createBrowserClient> | null = null;
export function supabase() {
  if (!client) {
    client = createBrowserClient(SUPABASE_URL, SUPABASE_KEY);
    if (typeof window !== "undefined") client.auth.onAuthStateChange((event: AuthChangeEvent, session: Session | null) => {
      if (event === "SIGNED_OUT" || event === "USER_UPDATED") clearFamilyLock();
      syncFamilyLockUser(session?.user.id ?? null);
    });
  }
  return client;
}

import { createClient } from "@supabase/supabase-js";
import { SUPABASE_URL } from "./env";

/** Server only. Check family membership before privileged Quest access. */
export function supabaseAdmin() {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) throw new Error("SUPABASE_SERVICE_ROLE_KEY is not set in Vercel.");
  return createClient(SUPABASE_URL, key);
}

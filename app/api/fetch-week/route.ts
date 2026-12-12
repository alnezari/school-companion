import { NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabase/server";


export const runtime = "nodejs";
export const maxDuration = 300;
export const dynamic = "force-dynamic";

/** The refresh button in Settings: look in the school folders now and read the earliest missing week. Runs as the signed-in parent. */
export async function POST(req: Request) {
  const sb = await supabaseServer();
  const { data: auth } = await sb.auth.getUser();
  if (!auth.user) return NextResponse.json({ error: "not_signed_in" }, { status: 401 });
  const { data: fam } = await sb.from("family_members").select("user_id").eq("user_id", auth.user.id).maybeSingle();
  if (!fam) return NextResponse.json({ error: "not_family" }, { status: 403 });
  const body = await req.json().catch(() => ({})) as { start_date?: unknown };
  const start_date = typeof body.start_date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.start_date) ? body.start_date : null;
  const checked = new Date().toISOString();
  const { error } = await sb.from("settings").upsert({ key: "school_review_request", value: JSON.stringify({ at: checked, start_date }) });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ checked, queued: true, found: null });
}

import { sameOrigin } from "@/lib/request";
import { NextResponse } from "next/server";
import { createHash } from "node:crypto";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { supabaseServer } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";
function fail(error: string, status = 503) {
  return NextResponse.json({ error }, { status });
}

export async function GET() {
  try {
    const { data, error } = await supabaseAdmin()
      .from("settings")
      .select("key")
      .eq("key", "login_pin_hash")
      .neq("value", "")
      .maybeSingle();
    return NextResponse.json({ enabled: !error && !!data });
  } catch {
    return NextResponse.json({ enabled: false });
  }
}

export async function POST(req: Request) {
  if (!sameOrigin(req)) return fail("origin", 403);
  const pin = (await req.json().catch(() => null))?.pin;
  if (typeof pin !== "string" || !/^\d{6}$/.test(pin))
    return fail("bad_pin", 400);
  try {
    const admin = supabaseAdmin();
    const { data: fam } = await admin
      .from("family_members")
      .select("user_id")
      .order("created_at")
      .limit(1)
      .maybeSingle();
    if (!fam) return fail("unavailable");
    const candidate = createHash("sha256")
      .update(pin + ":" + fam.user_id)
      .digest("hex");
    const { data: decision, error } = await admin.rpc("check_login_pin", {
      candidate,
    });
    if (error) return fail("unavailable");
    if (decision === "locked") return fail("locked", 429);
    if (decision !== "ok") return fail("wrong", 401);
    const {
      data: { user },
    } = await admin.auth.admin.getUserById(fam.user_id);
    if (!user?.email) return fail("unavailable");
    const { data: link } = await admin.auth.admin.generateLink({
      type: "magiclink",
      email: user.email,
    });
    if (!link.properties?.hashed_token) return fail("unavailable");
    const sb = await supabaseServer();
    const result = await sb.auth.verifyOtp({
      token_hash: link.properties.hashed_token,
      type: "magiclink",
    });
    if (result.error || result.data.user?.id !== fam.user_id)
      return fail("unavailable");
    return NextResponse.json({ ok: true });
  } catch {
    return fail("unavailable");
  }
}

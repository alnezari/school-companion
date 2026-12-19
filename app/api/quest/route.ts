import { issueReview, nextExpiry, reviewUntil } from "@/lib/quest/review";
import { sameOrigin } from "@/lib/request";
import { NextResponse, type NextRequest } from "next/server";
import { ADMIN_COOKIE } from "@/lib/admin";
import { createClient } from "@supabase/supabase-js";
import { familyUser } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { SUPABASE_URL, SUPABASE_KEY } from "@/lib/supabase/env";
import catalog from "@/lib/quest/catalog.json";

export const runtime = "nodejs";
// Serve the multi-call Quest route close to the existing database.
export const preferredRegion = "icn1";
export const dynamic = "force-dynamic";
const badges = catalog.flatMap((c) => c.badges);

function reply(data: unknown, status = 200) {
  return NextResponse.json(data, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}
export async function GET(req: NextRequest) {
  try {
    const user = await familyUser();
    if (!user || req.cookies.get(ADMIN_COOKIE)?.value !== user.id)
      return reply({ error: "Family access required." }, 403);
    const { data, error } = await supabaseAdmin()
      .from("quest_progress")
      .select("badge_id,checked,status,earned_at,content_version");
    if (error) return reply({ error: "Progress storage is unavailable." }, 503);
    return reply({
      reviewUntil: reviewUntil(req, user.id),
      progress: Object.fromEntries((data ?? []).map((r) => [r.badge_id, r])),
    });
  } catch {
    return reply({ error: "Quest is unavailable." }, 503);
  }
}
export async function POST(req: NextRequest) {
  try {
    if (!sameOrigin(req))
      return reply({ error: "Invalid request origin." }, 403);
    const user = await familyUser();
    if (!user || req.cookies.get(ADMIN_COOKIE)?.value !== user.id)
      return reply({ error: "Family access required." }, 403);
    const body = await req.json().catch(() => null);
    const badge = badges.find((b) => b.id === body?.badgeId);
    if (!badge) return reply({ error: "Badge not found." }, 404);
    const table = supabaseAdmin().from("quest_progress");
    const { data: old, error } = await table
      .select("*")
      .eq("badge_id", badge.id)
      .maybeSingle();
    if (error) return reply({ error: "Progress storage unavailable." }, 503);
    if (old?.status === "earned")
      return reply({ error: "Earned badges cannot be changed." }, 409);
    if (body.action === "cancel") {
      if (!old) return reply({ ok: true });
      if (old.status !== "in_progress")
        return reply(
          { error: "Only unfinished adventures can be cancelled." },
          409,
        );
      const { data, error } = await table
        .delete()
        .eq("badge_id", badge.id)
        .eq("updated_at", old.updated_at)
        .select("badge_id")
        .maybeSingle();
      if (error || !data)
        return reply({ error: "Progress changed. Reload and try again." }, 409);
      return reply({ ok: true });
    }
    if (!old && body.action !== "start")
      return reply({ error: "Start an adventure first." }, 409);
    if (!old) {
      const { data: other, error } = await table
        .select("badge_id")
        .in("status", ["in_progress", "awaiting_review"])
        .neq("badge_id", badge.id)
        .limit(1);
      if (error)
        return reply({ error: "Unable to check your adventure." }, 503);
      if (other?.length)
        return reply(
          { error: "Finish or cancel your current adventure first." },
          409,
        );
    }

    if (old && old.content_version !== badge.content_version)
      return reply(
        { error: "This badge has a newer version. Parent review required." },
        409,
      );
    const allowed = badge.requirements.map((r) => r.id);
    let verified = false;
    const until = reviewUntil(req, user.id);
    let checked: string[] = old?.checked ?? [];
    let status: string = old?.status ?? "in_progress";
    let earned_at: string | null = null;
    if (body.action === "start") {
      if (old) return reply({ progress: old });
    } else if (body.action === "complete_mission") {
      if (
        status !== "in_progress" ||
        !Array.isArray(body.checked) ||
        body.checked.length !== allowed.length ||
        !allowed.every((x) => body.checked.includes(x))
      )
        return reply({ error: "Complete all activities first." }, 409);
      checked = allowed;
      status = "awaiting_review";
    } else if (body.action === "toggle_batch") {
      if (
        status !== "in_progress" ||
        !Array.isArray(body.changes) ||
        body.changes.length > allowed.length ||
        body.changes.some(
          (x: unknown) =>
            !x ||
            typeof x !== "object" ||
            !("id" in x) ||
            typeof x.id !== "string" ||
            !allowed.includes(x.id) ||
            !("checked" in x) ||
            typeof x.checked !== "boolean",
        )
      )
        return reply({ error: "Invalid activity change." }, 409);
      for (const change of body.changes) {
        checked = change.checked
          ? [...new Set([...checked, change.id])]
          : checked.filter((x) => x !== change.id);
      }
    } else if (body.action === "approve" || body.action === "return") {
      if (status !== "awaiting_review")
        return reply({ error: "Badge is not awaiting review." }, 409);
      if (
        body.action === "approve" &&
        !allowed.every((x) => checked.includes(x))
      )
        return reply({ error: "Incomplete activities." }, 409);
      if (body.action === "return" && !allowed.includes(body.revisit))
        return reply({ error: "Choose a step to try again." }, 400);
      if (!until) {
        if (!body.password)
          return reply(
            { error: "Parent confirmation required.", confirm: true },
            403,
          );
        if (
          !user.email ||
          typeof body.password !== "string" ||
          !body.password ||
          body.password.length > 1024
        )
          return reply({ error: "Enter your account password." }, 400);
        const verifier = createClient(SUPABASE_URL, SUPABASE_KEY, {
          auth: {
            persistSession: false,
            autoRefreshToken: false,
            detectSessionInUrl: false,
          },
        });
        const result = await verifier.auth.signInWithPassword({
          email: user.email,
          password: body.password,
        });
        if (result.error || result.data.user?.id !== user.id)
          return reply(
            { error: "Could not authorize review." },
            result.error?.status === 429 ? 429 : 403,
          );
        await verifier.auth.signOut({ scope: "local" });
        verified = true;
      }
      if (body.action === "return")
        checked = checked.filter((id) => id !== body.revisit);
      status = body.action === "approve" ? "earned" : "in_progress";
      if (status === "earned") earned_at = new Date().toISOString();
    } else return reply({ error: "Unknown action." }, 400);
    const row = {
      badge_id: badge.id,
      content_version: badge.content_version,
      checked,
      status,
      earned_at,
      updated_at: new Date().toISOString(),
    };
    const result = old
      ? await table
          .update(row)
          .eq("badge_id", badge.id)
          .eq("updated_at", old.updated_at)
          .select()
          .maybeSingle()
      : await table.insert(row).select().single();
    if (result.error || !result.data)
      return reply(
        {
          error:
            "Progress changed or could not be saved. Reload and try again.",
        },
        409,
      );
    const expires = verified ? nextExpiry() : until;
    const response = reply({ progress: result.data, reviewUntil: expires });
    if (verified) issueReview(req, user.id, response, expires);
    return response;
  } catch {
    return reply({ error: "Quest is unavailable." }, 503);
  }
}

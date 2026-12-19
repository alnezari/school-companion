import { createHmac, timingSafeEqual } from "node:crypto";
import type { NextRequest, NextResponse } from "next/server";
import { UNLOCK_COOKIE } from "../admin";

const name = "taym_review";
const ttl = 600;

// Only the server can issue a receipt. A new lock epoch or auth session
// invalidates it even on devices that were offline when locked.
function proof(req: NextRequest, user: string, expires: number) {
  const secret = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const unlock = req.cookies.get(UNLOCK_COOKIE)?.value;
  const session = req.cookies
    .getAll()
    .filter((c) => /^sb-.+-auth-token(?:\.\d+)?$/.test(c.name))
    .sort((a, b) => a.name.localeCompare(b.name));
  if (!secret || !unlock || !session.length) return null;
  const key = createHmac("sha256", secret)
    .update("taym/quest/review/v1")
    .digest();
  return createHmac("sha256", key)
    .update(JSON.stringify([user, expires, unlock, session]))
    .digest("base64url");
}
export function reviewUntil(req: NextRequest, user: string) {
  const [exp, mac] = req.cookies.get(name)?.value.split(".") ?? [];
  const expires = Number(exp);
  if (!mac || !Number.isSafeInteger(expires) || expires <= Date.now()) return 0;
  const expected = proof(req, user, expires);
  const supplied = Buffer.from(mac);
  return expected &&
    supplied.length === expected.length &&
    timingSafeEqual(supplied, Buffer.from(expected))
    ? expires
    : 0;
}
export function issueReview(
  req: NextRequest,
  user: string,
  response: NextResponse,
  expires: number,
) {
  const mac = proof(req, user, expires);
  if (mac)
    response.cookies.set(name, expires + "." + mac, {
      httpOnly: true,
      sameSite: "strict",
      secure: req.nextUrl.protocol === "https:",
      maxAge: ttl,
      path: "/api/quest",
    });
}
export function nextExpiry() {
  return Date.now() + ttl * 1000;
}

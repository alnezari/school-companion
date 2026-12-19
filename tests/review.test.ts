import assert from "node:assert/strict";
import test from "node:test";
import { NextRequest, NextResponse } from "next/server";
import { issueReview, nextExpiry, reviewUntil } from "../lib/quest/review";
import { UNLOCK_COOKIE } from "../lib/admin";

test("online review ends on relock, account change, session change or timeout", () => {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const testKey = crypto.randomUUID();
  process.env.SUPABASE_SERVICE_ROLE_KEY = testKey;
  try {
    const request = (epoch: string, auth: string, proof = "") =>
      new NextRequest("https://example.test/api/quest", {
        headers: {
          cookie:
            UNLOCK_COOKIE +
            "=" +
            epoch +
            "; sb-local-auth-token=" +
            auth +
            "; taym_review=" +
            proof,
        },
      });
    const res = NextResponse.json({});
    const start = request("open", "one");
    assert.equal(reviewUntil(start, "a"), 0);
    const expires = nextExpiry();
    issueReview(start, "a", res, expires);
    const granted = res.cookies.get("taym_review");
    assert(granted?.httpOnly && granted.secure);
    assert.equal(granted.maxAge, 600);
    const token = granted.value;
    const allowed = request("open", "one", token);
    assert.equal(reviewUntil(allowed, "a"), expires);
    assert.equal(reviewUntil(allowed, "b"), 0);
    assert.equal(reviewUntil(request("new", "one", token), "a"), 0);
    assert.equal(reviewUntil(request("open", "two", token), "a"), 0);
    const expired = NextResponse.json({});
    issueReview(start, "a", expired, Date.now() - 1);
    assert.equal(
      reviewUntil(
        request("open", "one", expired.cookies.get("taym_review")?.value),
        "a",
      ),
      0,
    );
  } finally {
    if (key === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    else process.env.SUPABASE_SERVICE_ROLE_KEY = key;
  }
});

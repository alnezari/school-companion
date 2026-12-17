import test from "node:test";
import assert from "node:assert/strict";
import { sameOrigin } from "../lib/request";
import { challenge } from "../lib/admin";
import { validISBN } from "../lib/book-recognition";
import catalog from "../lib/quest/catalog.json";
import { fluentArt } from "../lib/quest/artwork";
import { existsSync } from "node:fs";

test("only same-origin requests pass the write guard", () => {
  const check = (origin: string) =>
    sameOrigin(
      new Request("https://example.test/api/quest", {
        headers: { host: "example.test", origin },
      }),
    );
  assert(check("https://example.test"));
  for (const origin of [
    "",
    "null",
    "https://example.test.invalid",
    "http://example.test",
  ])
    assert(!check(origin));
});
test("the challenge is solvable without credentials or network", () => {
  const { question, answer } = challenge();
  const [a, b] = question.split(" × ").map(Number);
  assert.equal(a * b, Number(answer));
});
test("ISBN checksum rejects corrupt scans", () => {
  assert(validISBN("9780306406157"));
  assert(!validISBN("9780306406158"));
  assert(!validISBN("123"));
});
test("each badge and requirement has a unique identity and all local art exists", () => {
  const badges = catalog.flatMap((c) => c.badges);
  assert.equal(new Set(badges.map((b) => b.id)).size, badges.length);
  for (const badge of badges) {
    assert(badge.requirements.length > 0);
    assert.equal(
      new Set(badge.requirements.map((r) => r.id)).size,
      badge.requirements.length,
    );
  }
  for (const path of Object.values(fluentArt))
    assert(existsSync("public" + path));
});

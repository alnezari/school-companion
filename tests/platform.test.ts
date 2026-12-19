import test from "node:test";
import assert from "node:assert/strict";
import { sameOrigin } from "../lib/request";
import { recentRead } from "../lib/launch";
import { pinVerifier } from "../lib/admin";
import { validISBN } from "../lib/book-recognition";
import { firstShelves } from "../lib/shelf";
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
test("offline PINs preserve leading zeroes and only store a salted verifier", async () => {
  const a = await pinVerifier("0123");
  const salt = a.split(".")[0];
  assert.notEqual(a, await pinVerifier("0123"));
  assert.equal(a, await pinVerifier("0123", salt));
  assert.notEqual(a, await pinVerifier("1230", salt));
  for (const invalid of ["123", "12345", "0ABC"])
    await assert.rejects(pinVerifier(invalid));
});
test("launch reads share only within one session and recover after invalidation and errors", async () => {
  let calls = 0;
  const cache = recentRead(async () => {
    if (++calls === 3) throw Error("offline");
    return calls;
  });
  const scope = { user: "fixture" };
  const a = cache.read(scope);
  assert.equal(a, cache.read(scope));
  assert.equal(await a, 1);
  assert.equal(await cache.read({ ...scope }), 2);
  cache.invalidate(scope);
  await assert.rejects(cache.read(scope));
  assert.equal(await cache.read(scope), 4);
  assert.equal(await cache.read(scope, true), 5);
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

test("refresh joins pending reads, a boundary or mutation starts a new generation", async () => {
  let partition = "Saturday";
  const reads = Array.from({ length: 3 }, () =>
    Promise.withResolvers<number>(),
  );
  let i = 0;
  const cache = recentRead(
    () => reads[i++].promise,
    15000,
    () => partition,
  );
  const scope = { user: "one" };
  const old = cache.read(scope);
  assert.equal(cache.read(scope, true), old);
  partition = "Sunday";
  const next = cache.read(scope);
  assert.notEqual(next, old);
  cache.invalidate(scope);
  const latest = cache.read(scope);
  reads[2].resolve(3);
  reads[1].resolve(2);
  reads[0].reject(Error("obsolete"));
  await assert.rejects(old);
  assert.equal(await next, 2);
  assert.equal(await latest, 3);
  assert.equal(await cache.read(scope), 3);
  assert.equal(i, 3);
});

test("a returned book stays new until progress is saved, even with the old start flag", () => {
  const book = {
    id: "returned",
    title: "Fixture book",
    revision: 2,
    started_at: "2026-01-01",
    cover_path: "",
    metadata: {
      title: "Fixture book",
      authors: [],
      subjects: [],
      readingStarted: true,
    },
    current_page: 0,
    total_pages: 30,
    completed_at: null,
  };
  const partial = { ...book, id: "partial", current_page: 1 };
  const finished = {
    ...book,
    id: "complete",
    current_page: 30,
    completed_at: "2026-01-02",
  };
  const shelves = firstShelves([book, partial, finished]);
  assert.deepEqual(
    shelves.fresh.map((b) => b.id),
    ["returned"],
  );
  assert.deepEqual(
    shelves.active.map((b) => b.id),
    ["partial"],
  );
  assert.deepEqual(
    shelves.done.map((b) => b.id),
    ["complete"],
  );
});

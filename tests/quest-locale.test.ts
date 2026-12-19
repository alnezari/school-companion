import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import catalog from "../lib/quest/catalog.json";

test("Arabic Quest covers every category, badge, step and review", () => {
  const messages: Record<string, string> = JSON.parse(
    readFileSync("public/quest/ar.json", "utf8"),
  );
  const expected = new Set<string>();
  function check(key: string) {
    assert.match(messages[key] ?? "", /\p{Script=Arabic}/u, key);
    expected.add(key);
  }
  for (const group of catalog) {
    check(group.category);
    for (const badge of group.badges) {
      check(badge.id);
      for (const requirement of badge.requirements) check(requirement.id);
      check(badge.id + "-goal");
      if (!messages[badge.id + "-description"]) {
        assert.match(
          badge.safety_notes,
          /^Adult supervision (for experiments|for outings|as appropriate)/,
        );
      } else {
        for (const field of [
          "description",
          "materials",
          "safety_notes",
          "parent_verification",
        ])
          check(badge.id + "-" + field);
      }
    }
  }
  assert.deepEqual(new Set(Object.keys(messages)), expected);
});

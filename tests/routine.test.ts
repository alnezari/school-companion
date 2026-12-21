import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import {
	type Item,
	type Kind,
	categories,
	displayTime,
	mascot,
	moment,
	skyAt,
	swap,
	valid,
} from "../app/routine/model";
const slot = (id: string, at: string, kind: Kind): Item => ({
	id,
	at,
	kind,
	en: id,
	ar: "",
	enabled: true,
});
const items = [
	slot("first", "06:00", "fresh"),
	slot("book", "07:00", "reading"),
	slot("meal", "08:00", "food"),
	slot("bed", "20:00", "sleep"),
];
test("Skip paused activities and keep the next start fixed after early completion", () => {
	assert.equal(moment(items, [], "07:00").current?.id, "book");
	const now = moment(items, ["book"], "07:01");
	assert.equal(now.kind, "free");
	assert.deepEqual(
		now.earlier.map((x) => x.id),
		["first", "book"],
	);
	assert.equal(now.next.at, "08:00");
	assert.equal(moment(items, ["book"], "08:00").current?.id, "meal");
	assert.equal(
		moment(
			items.map((x) => ({ ...x, enabled: x.id !== "meal" })),
			["book"],
			"08:05",
		).next.id,
		"bed",
	);
	assert.equal(moment(items, [], "04:00").kind, "sleep");
	assert.equal(moment(items, [], "23:59").next.id, "first");
	assert.equal(moment([], [], "05:50").next, undefined);
});
test("The schedule keeps checks attached to IDs across moves and rejects collisions", () => {
	const changed = swap(items, 1, -1);
	assert.equal(changed[0].id, "book");
	assert.equal(changed[0].at, "06:00");
	assert.equal(moment(changed, ["book"], "06:30").kind, "free");
	assert(valid(changed));
	assert(!valid([...items, items[1]]));
	assert(!valid([...items, slot("other", "07:00", "music")]));
	assert(!valid([slot("other", "24:01", "art")]));
});
test("Local poses exist for every category, and the sky follows Riyadh time", () => {
	for (const kind of Object.keys(categories) as Kind[])
		assert(existsSync("public" + mascot(kind)));
	assert.deepEqual(["04:59", "05:00", "12:00", "17:00", "18:30"].map(skyAt), [
		"night",
		"morning",
		"afternoon",
		"sunset",
		"evening",
	]);
	assert.equal(displayTime("00:05", false, true), "12:05 AM");
	assert.equal(displayTime("15:30", true, true), "٣:٣٠ م");
});

test("Early completion rolls directly into a scheduled break", () => {
	const schedule = [...items, slot("break", "07:45", "free")];
	const early = moment(schedule, ["book"], "07:30");
	assert.equal(early.kind, "free");
	assert.equal(early.next?.id, "meal");
	assert.equal(early.later[0].id, "meal");
	assert.equal(moment(schedule, [], "07:45").next?.id, "meal");
});

test("Display-only activities keep their slot without an outstanding check", () => {
	const info = { ...items[1], requiresCompletion: false };
	const schedule = [items[0], info, items[2]];
	assert(valid(schedule));
	assert(!valid([{ ...info, requiresCompletion: 1 } as unknown as Item]));
	assert.equal(moment(schedule, ["book"], "07:30").current?.id, "book");
	assert.equal(moment(schedule, [], "08:30").earlier[1].id, "book");
	assert.equal(moment(schedule, [], "07:30").next.id, "meal");
});

import { readFileSync as read } from "node:fs";
import { gzipSync } from "node:zlib";
import assert from "node:assert/strict";
const { pages } = JSON.parse(read(".next/app-build-manifest.json"));
const lazy = JSON.parse(read(".next/react-loadable-manifest.json"));
const budgets = {
	"/page": 232000,
	"/login/page": 189000,
	"/school-v2/page": 244000,
	"/books/page": 247000,
};
function check(name, files, limit) {
	const bytes = [...new Set(files)]
		.filter((x) => x.endsWith(".js"))
		.reduce((sum, x) => sum + gzipSync(read(".next/" + x)).length, 0);
	console.log(name, bytes, "gzip bytes");
	assert(bytes > 0 && bytes <= limit, name + " JS budget exceeded or missing");
}
for (const [route, max] of Object.entries(budgets))
	check(route, [...pages["/layout"], ...pages[route]], max);
assert(!pages["/quest/page"], "retired Quest route must not ship");
const deferred = {
	"lib/book-recognition.ts -> @zxing/browser": 117000,
};
assert.deepEqual(
	Object.keys(lazy).sort(),
	Object.keys(deferred).sort(),
	"Review new deferred code",
);
for (const [name, max] of Object.entries(deferred))
	check(name, lazy[name].files, max);

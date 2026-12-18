import { readFileSync, readdirSync, statSync } from "node:fs";
import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";
assert.equal(process.versions.node.split(".")[0], "24");
const files = readdirSync(".", { recursive: false }).filter(
	(f) => !["node_modules", ".git", ".next", ".vercel", "coverage"].includes(f),
);
function scan(path) {
	if (statSync(path).isDirectory()) {
		for (const entry of readdirSync(path)) scan(path + "/" + entry);
		return;
	}
	if (/^\.env/.test(path) && path !== ".env.example") return;
	const value = readFileSync(path, "utf8");
	if (
		/sb_secret_[\w-]{12,}|-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----|gh[pousr]_[\w]{25,}|github_pat_[\w]{20,}|postgres(?:ql)?:\/\/[^\s]+:[^\s]+@|[?&]token=eyJ|eyJ[\w-]+\.eyJ[\w-]+\.[\w-]{12,}|SUPABASE_SERVICE_ROLE_KEY\s*=\s*["']?[\w.-]{15,}|drive\.google\.com\/(?:file\/d|drive\/folders)\/[\w-]{16,}/.test(
			value,
		)
	)
		throw Error("Possible private material in " + path);
}

if (readdirSync(".").includes(".git")) {
	const tracked = execFileSync("git", ["ls-files", "-z"], {
		encoding: "utf8",
	}).split("\0");
	assert(
		!tracked.some(
			(path) => /(^|\/)\.env($|\.)/.test(path) && path !== ".env.example",
		),
		"Do not commit local environments",
	);
}
for (const f of files) scan(f);
for (const f of [
	"platform.test.ts",
	"school-v2.test.ts",
	"browser.mjs",
	"access.sql",
	"database.mjs",
	"budget.mjs",
	"profile.mjs",
	"book-flow.mjs",
	"runtime.sql",
]) {
	assert(readFileSync("tests/" + f, "utf8").trim(), f);
}
assert(JSON.parse(readFileSync("tsconfig.json")).compilerOptions.strict);
assert(
	JSON.parse(readFileSync("vercel.json")).buildCommand.startsWith(
		"npm run verify && ",
	),
);
console.log("PASS source checks");

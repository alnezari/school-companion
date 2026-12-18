import { spawn, spawnSync } from "node:child_process";
import { cpSync, mkdtempSync, rmSync, symlinkSync } from "node:fs";
import { tmpdir, homedir } from "node:os";
import { join, resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import chromium from "@sparticuz/chromium";

const dir = mkdtempSync(join(tmpdir(), "school-test-"));
const env = {
	PATH: process.env.PATH,
	HOME: dir,
	NODE_ENV: "production",
	NEXT_TELEMETRY_DISABLED: "1",
	NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:4321",
	NEXT_PUBLIC_SUPABASE_KEY: "public-test",
	SUPABASE_SERVICE_ROLE_KEY: "server-test",
	...(process.env.LD_LIBRARY_PATH
		? { LD_LIBRARY_PATH: process.env.LD_LIBRARY_PATH }
		: {}),
};
const options = { cwd: dir, env, stdio: "inherit" };
const next = resolve("node_modules/next/dist/bin/next");
function run(...args) {
	const result = spawnSync(process.execPath, args, {
		...options,
		timeout: 300000,
	});
	if (result.status !== 0) throw result.error || Error("Failed " + args.at(-1));
}
let server;
try {
	for (const path of [
		"app",
		"lib",
		"components",
		"tests",
		"public",
		"db",
		"package.json",
		"package-lock.json",
		"next.config.ts",
		"next-env.d.ts",
		"postcss.config.mjs",
		"tsconfig.json",
		"middleware.ts",
	])
		cpSync(path, join(dir, path), { recursive: true });
	symlinkSync(resolve("node_modules"), join(dir, "node_modules"), "dir");
	run("tests/database.mjs");
	run(next, "build");
	run("tests/budget.mjs");
	env.CHROME_PATH =
		process.env.CHROME_PATH || (await chromium.executablePath());
	server = spawn(
		process.execPath,
		[next, "start", "-H", "127.0.0.1", "-p", "3210"],
		options,
	);
	for (let i = 0; i < 100; i++) {
		if (server.exitCode !== null) throw Error("Server failed");
		if (
			await fetch("http://127.0.0.1:3210/login")
				.then((r) => r.ok)
				.catch(() => false)
		)
			break;
		if (i === 99) throw Error("Server did not start");
		await delay(100);
	}
	run("tests/browser.mjs");
	if (process.env.TEST_WEBKIT === "1") {
		env.WEBKIT = "1";
		env.PLAYWRIGHT_BROWSERS_PATH =
			process.env.PLAYWRIGHT_BROWSERS_PATH ||
			join(homedir(), ".cache", "ms-playwright");
		run("tests/browser.mjs");
		delete env.WEBKIT;
	}
	if (process.env.PROFILE) {
		env.PROFILE = process.env.PROFILE;
		env.SAMPLES = process.env.SAMPLES || "5";
		run("tests/browser.mjs");
	}
} finally {
	server?.kill();
	rmSync(dir, { recursive: true, force: true });
}

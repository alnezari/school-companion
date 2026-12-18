import { createServer } from "node:http";
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
const url = "http://localhost:3210";
const user = {
	id: "00000000-0000-4000-8000-000000000001",
	email: "family@example.test",
	aud: "authenticated",
	role: "authenticated",
	app_metadata: {},
	user_metadata: {},
};
const token = Buffer.from(
	JSON.stringify({ sub: user.id, exp: Math.floor(Date.now() / 1000) + 3600 }),
).toString("base64url");
const session = {
	access_token: "e30." + token + ".test",
	refresh_token: "fixture",
	expires_in: 3600,
	token_type: "bearer",
	user,
};
const history = [],
	progress = new Set(),
	book = {
		id: "1",
		title: "Fixture Book",
		current_page: 2,
		total_pages: 30,
		completed_at: null,
		metadata: { frontPhoto: true },
		cover_path: "fixture.jpg",
		started_at: new Date().toISOString(),
	};
let quest = null;
const signing = Promise.withResolvers();
const firstSnapshot = Promise.withResolvers();
const api = createServer(async (req, res) => {
	const path = new URL(req.url, url).pathname;
	res.setHeader("Access-Control-Allow-Origin", url);
	res.setHeader("Access-Control-Allow-Headers", "*");
	res.setHeader(
		"Access-Control-Allow-Methods",
		"GET,POST,OPTIONS,PATCH,DELETE",
	);
	if (req.method === "OPTIONS") return res.end();
	let raw = "";
	for await (const chunk of req) raw += chunk;
	const body = raw ? JSON.parse(raw) : {};
	history.push([path, req.method]);
	if (process.env.PROFILE)
		await new Promise((r) => setTimeout(r, Number(process.env.PROFILE)));
	let data;
	switch (path) {
		case "/auth/v1/token":
			data = session;
			break;
		case "/auth/v1/user":
			data = user;
			break;
		case "/auth/v1/logout":
			data = {};
			break;
		case "/rest/v1/settings":
			data = [{ value: "TAYM", key: "child_name" }];
			break;
		case "/rest/v1/family_members":
			data = [{ user_id: user.id }];
			break;
		case "/rest/v1/rpc/school_snapshot": {
			await firstSnapshot.promise;
			const start = body.p_offset === 0 ? "2026-12-20" : "2026-12-13";
			data = {
				start,
				earlier: !body.p_offset,
				userId: user.id,
				items: [
					{
						id: "test",
						title: "Fixture Lesson",
						week_start: start,
						subject: "Mathematics",
						kind: "lesson",
						notes: "Read page one",
						meta: "Sun",
						summary: "Count to ten",
						work_dates: [],
					},
				],
				plans: [
					{
						week_start: start,
						week_number: 17 + body.p_offset,
						source_url: "https://drive.google.com/file/d/example/view",
						comments: [],
					},
				],
				completed: [...progress],
			};
			break;
		}
		case "/rest/v1/school_v2_progress":
			for (const row of [body].flat())
				row.completed
					? progress.add(row.item_key)
					: progress.delete(row.item_key);
			data = [];
			break;
		case "/storage/v1/object/sign/book-covers":
			await signing.promise;
			data = [
				{
					path: "fixture.jpg",
					signedURL: "/object/sign/book-covers/fixture.jpg",
				},
			];
			break;
		case "/storage/v1/object/sign/book-covers/fixture.jpg":
			res.setHeader("Content-Type", "image/svg+xml");
			res.end(
				'<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"/>',
			);
			return;
		case "/rest/v1/reading_books":
			data = process.env.PROFILE
				? [
						book,
						...Array.from({ length: 12 }, (_, i) => ({
							...book,
							id: String(i + 2),
							title: "Synthetic " + i,
							metadata: { coverId: i + 1 },
							lookup_status: "matched",
							cover_path: "",
						})),
					]
				: [book];
			break;
		case "/rest/v1/rpc/record_reading_page":
			book.current_page = body.p_page;
			data = book;
			break;
		case "/rest/v1/quest_progress":
			if (req.method !== "GET") {
				quest = body;
				data = body;
			} else data = quest ? [quest] : [];
			break;
		default:
			console.log("unhandled", path);
			res.statusCode = 404;
			data = {};
	}
	res.setHeader("Content-Type", "application/json");
	res.end(JSON.stringify(data));
});
await new Promise((resolve) => api.listen(4321, "127.0.0.1", resolve));
const browser = await chromium.launch({
	executablePath: process.env.CHROME_PATH,
});
const context = await browser.newContext({
	viewport: { width: 820, height: 1180 },
	hasTouch: true,
});
const page = await context.newPage();
page.setDefaultTimeout(7500);
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("response", (r) => {
	if (r.status() >= 400) console.log(r.status(), r.url().split("?")[0]);
});
const button = (name) => page.getByRole("button", { name, exact: true });
const visible = async (text) =>
	page.getByText(text, { exact: true }).first().waitFor();
async function keypad(code) {
	for (const digit of code) await button(digit).tap();
}
async function unlock(setup = false) {
	await button("Unlock parent access").tap();
	const dialog = page.getByRole("dialog");
	await dialog.waitFor();
	assert.equal(
		await dialog.locator("input, textarea, [contenteditable]").count(),
		0,
	);
	if (setup) {
		await visible("Set a 4-digit PIN");
		for (const [width, height] of [
			[1180, 820],
			[640, 360],
			[820, 1180],
		]) {
			await page.setViewportSize({ width, height });
			const box = await button("0").boundingBox();
			assert(box && box.y + box.height <= height && box.y >= 0);
		}
		await keypad("0111");
		await visible("Confirm PIN");
		await keypad("0123");
		await visible("PINs didn’t match. Start again.");
		await keypad("0123");
		await visible("Confirm PIN");
	} else {
		await visible("Enter PIN");
		await keypad("0000");
		await visible("Incorrect PIN. Try again.");
		await button("9").tap();
		await button("Backspace").tap();
	}
	await keypad("0123");
	await button("Lock parent access").waitFor();
}
try {
	if (process.env.PROFILE) {
		signing.resolve();
		firstSnapshot.resolve();
		await import("./profile.mjs").then((m) =>
			m.profile(browser, url, history, user),
		);
	} else {
		await page.goto(url + "/quest");
		const config = await page.request.get(url + "/api/pin-login");
		assert.equal(
			(await config.json()).enabled,
			true,
			"Start the fixture build before browser testing",
		);
		await page
			.locator("input[type=email]")
			.waitFor({ timeout: 1200 })
			.catch(() => page.getByText(/Use email/).click());
		await page.locator("input[type=email]").fill(user.email);
		await page.locator("input[type=password]").fill("fixture");
		await page.locator("form button").first().click();
		await visible("My Library");
		await visible("Hi TAYM 👋");
		assert.equal(await page.getByText("My Quest").count(), 0);
		await page.goto(url + "/quest");
		await visible("My Library");
		assert(!history.some((x) => x[0].includes("quest")));
		console.log("PASS login and locked direct navigation");
		await context.setOffline(true);
		await unlock(true);
		await visible("My Quest");
		await context.setOffline(false);
		await page.getByText("My school", { exact: true }).click();
		await visible("Loading school plans…");
		const week = page.locator('[aria-label="School week"]');
		assert.equal((await week.innerText()).trim(), "School week");
		firstSnapshot.resolve();
		await visible("Week 17");
		await visible("20–24 Dec");
		await page.getByText("Mathematics", { exact: true }).click();
		await button("Previous week").click();
		await visible("Week 16");
		await button("Next week").click();
		await visible("Week 17");
		await context.setOffline(true);
		await button("Lock parent access").click();
		await unlock();
		await context.setOffline(false);
		const check = page.getByRole("checkbox").first();
		await check.click();
		await page.waitForFunction(
			() =>
				document
					.querySelector("[role=checkbox]")
					?.getAttribute("aria-checked") === "true",
		);
		await page.reload();
		await check.waitFor();
		assert.equal(await check.getAttribute("aria-checked"), "true");
		console.log("PASS week history, offline lock, progress reload");
		await page.goto(url + "/books");
		await button("Lock parent access").waitFor();
		await visible("Fixture Book");
		assert.equal(
			await page.getByRole("img", { name: "Fixture Book" }).count(),
			0,
		);
		const signs = () =>
			history.filter(([path]) => path === "/storage/v1/object/sign/book-covers")
				.length;
		signing.resolve();
		await page.waitForFunction(() =>
			Array.from(document.images).some((i) => i.naturalWidth === 10),
		);
		const atOpen = signs();
		await page.getByText("Fixture Book").first().click();
		await page.getByLabel("Pages read", { exact: true }).first().fill("5");
		await Promise.all([
			page.waitForResponse(
				(r) =>
					r.url().endsWith("/rpc/record_reading_page") &&
					r.request().method() === "POST",
			),
			button("Save & Close").click(),
		]);
		assert.equal(book.current_page, 5);
		await button("Done").click();
		await page.getByRole("link", { name: "Home" }).click();
		await visible("Hi TAYM 👋");
		await page.getByText("My Library", { exact: true }).click();
		await visible("Fixture Book");
		await visible("5 out of 30 pages");
		assert.equal(signs(), atOpen);
		console.log(
			"PASS library progress, non-blocking photos and reuse across navigation",
		);
		await page.goto(url + "/quest");
		await visible("Explore");
		await page
			.getByRole("button", { name: /Solar System, 0/ })
			.first()
			.click();
		await button("Start adventure").click();
		await Promise.all([
			page.waitForResponse(
				(r) =>
					r.url().endsWith("/api/quest") &&
					r.request().postData()?.includes("toggle_batch"),
			),
			page.locator("input[type=checkbox]").first().check(),
		]);
		assert.equal(quest?.checked?.length, 1);
		await page.reload();
		await visible("Explore");
		await page.locator("input[type=checkbox]:checked").first().waitFor();
		await button("Close badge").click();
		await button("Lock parent access").click();
		await visible("My Library");
		await page.goBack();
		await page.waitForTimeout(400);
		assert.equal(await page.getByText("My Quest").count(), 0);
		assert.deepEqual(errors, []);
		console.log("PASS Quest start, mission, relock, history");
	}
} catch (e) {
	console.error(
		e.message,
		errors,
		(await page.locator("body").innerText()).slice(0, 450),
		history.slice(-12),
	);
	process.exitCode = 1;
} finally {
	firstSnapshot.resolve();
	signing.resolve();
	await browser.close();
	api.close();
}

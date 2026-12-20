import { fixture, routineFlow } from "./routine-flow.mjs";
import { bookApi, bookFlow } from "./book-flow.mjs";
import { createServer } from "node:http";
import assert from "node:assert/strict";
import { chromium, webkit } from "playwright-core";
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
const pair = await crypto.subtle.generateKey(
	{ name: "ECDSA", namedCurve: "P-256" },
	true,
	["sign", "verify"],
);
const jwk = {
	...(await crypto.subtle.exportKey("jwk", pair.publicKey)),
	kid: crypto.randomUUID(),
	alg: "ES256",
	use: "sig",
};
const input =
	Buffer.from(
		JSON.stringify({ alg: "ES256", kid: jwk.kid, typ: "JWT" }),
	).toString("base64url") +
	"." +
	token;
const signature = await crypto.subtle.sign(
	{ name: "ECDSA", hash: "SHA-256" },
	pair.privateKey,
	Buffer.from(input),
);
const session = {
	access_token: input + "." + Buffer.from(signature).toString("base64url"),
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
		metadata: { frontPhoto: true, coverId: 77 },
		lookup_status: "matched",
		cover_path: "fixture.jpg",
		started_at: new Date().toISOString(),
	};
let quest = null;
let failQuest = false;
let failProgress = false;
let failedPhoto = false;
let signCount = 0;
const versions = {};
const signing = Promise.withResolvers();
const firstSnapshot = Promise.withResolvers();
const snapshotStarted = Promise.withResolvers();
const api = createServer(async (req, res) => {
	const path = new URL(req.url, url).pathname;
	res.setHeader("Access-Control-Allow-Origin", url);
	res.setHeader("Access-Control-Allow-Headers", "*");
	res.setHeader(
		"Access-Control-Allow-Methods",
		"GET,POST,OPTIONS,PATCH,DELETE",
	);
	if (req.method === "OPTIONS") return res.end();
	if (await bookApi(req, res, path)) return;
	let raw = "";
	for await (const chunk of req) raw += chunk;
	const body = raw ? JSON.parse(raw) : {};
	history.push([path, req.method]);
	if (process.env.PROFILE)
		await new Promise((r) => setTimeout(r, Number(process.env.PROFILE)));
	let data;
	switch (path) {
		case "/auth/v1/.well-known/jwks.json":
			data = { keys: [jwk] };
			break;
		case "/auth/v1/token":
			data = session;
			break;
		case "/auth/v1/user":
			data = user;
			break;
		case "/auth/v1/logout":
			data = {};
			break;
		case "/rest/v1/home_routine":
			if (req.method === "PATCH") {
				if (
					new URL(req.url, url).searchParams.get("revision") !==
					"eq." + fixture.revision
				) {
					data = [];
					break;
				}
				Object.assign(fixture, body);
			}
			data = [fixture];
			break;
		case "/rest/v1/settings":
			data = [{ value: "TAYM", key: "child_name" }];
			break;
		case "/rest/v1/family_members":
			data = [{ user_id: user.id }];
			break;
		case "/rest/v1/rpc/school_snapshot": {
			snapshotStarted.resolve();
			await firstSnapshot.promise;
			const start = body.p_offset === 0 ? "2026-12-20" : "2026-12-13";
			data = {
				start,
				earlier: !body.p_offset,
				userId: user.id,
				items: [
					{
						id: "kit",
						subject: "Art",
						kind: "material",
						title: "Supplies",
						notes: "Materials: Glue stick",
						meta: "",
						week_start: start,
						summary: "",
						work_dates: [],
					},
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
				versions,
			};
			break;
		}
		case "/rest/v1/rpc/save_school_progress":
			if (failProgress) {
				res.statusCode = 409;
				data = { message: "conflict" };
				break;
			}
			for (const row of body.p_changes) {
				if (row.value) progress.add(row.key);
				else progress.delete(row.key);
				versions[row.key] = new Date().toISOString();
			}
			data = versions;
			break;
		case "/storage/v1/object/sign/book-covers":
			await signing.promise;
			signCount++;
			data = [
				{
					path: "fixture.jpg",
					signedURL:
						"/object/sign/book-covers/fixture.jpg?attempt=" + signCount,
				},
			];
			break;
		case "/storage/v1/object/sign/book-covers/fixture.jpg":
			if (!process.env.PROFILE && !failedPhoto) {
				failedPhoto = true;
				res.statusCode = 403;
				res.end();
				return;
			}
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
				: [
						book,
						{
							...book,
							id: "2",
							title: "Catalog book",
							current_page: 0,
							lookup_status: "matched",
							metadata: { coverId: 25, googleId: "sample" },
							cover_path: "",
						},
						{
							...book,
							id: "3",
							title: "Unavailable cover",
							current_page: 30,
							completed_at: "2026-11-01",
							metadata: { coverId: 26 },
							cover_path: "",
						},
						...Array.from({ length: 5 }, (_, i) => ({
							...book,
							id: "new" + i,
							title: "New sample " + i,
							current_page: 0,
							cover_path: "",
							metadata: {},
						})),
						...Array.from({ length: 5 }, (_, i) => ({
							...book,
							id: "done" + i,
							title: "Finished sample " + i,
							current_page: 30,
							completed_at: "2026-10-01",
							cover_path: "",
							metadata: { difficulty: "easy" },
						})),
						{
							...book,
							id: "second",
							title: "Second read",
							cover_path: "",
							metadata: {},
						},
					];
			break;
		case "/rest/v1/rpc/record_reading_page":
			book.current_page = body.p_page;
			data = book;
			break;
		case "/rest/v1/quest_progress":
			if (failQuest) {
				res.statusCode = 503;
				data = { message: "test outage" };
				break;
			}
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
const browser = process.env.WEBKIT
	? await webkit.launch({ executablePath: webkit.executablePath() })
	: await chromium.launch({
			executablePath: process.env.CHROME_PATH,
		});
const context = await browser.newContext({
	viewport: { width: 820, height: 1180 },
	hasTouch: true,
});
const page = await context.newPage();
page.setDefaultTimeout(12000);
console.log("Browser", browser.browserType().name(), browser.version());
const errors = [];
const questAssets = [];
page.on("request", (req) => {
	const path = new URL(req.url()).pathname;
	if (
		path.includes("/api/quest") ||
		path.includes("/quest/") ||
		/\/chunks\/2[.-]/.test(path)
	)
		questAssets.push(path);
});
const catalogRequests = [];
const external = [];
let previews = 0;
const discoveryImages = new Set([
	"https://images.unsplash.com/photo-1519692933481-e162a57d6721?w=720&q=80",
	"https://images.unsplash.com/photo-1518837695005-2083093ee35b?w=720&q=80",
	"https://science.nasa.gov/wp-content/uploads/2024/01/preview-moon-phases.jpg",
]);
const discoveryFilms = new Set([
	"https://oceantoday.noaa.gov/watercycle/otkn_804_watercycle_sm.mp4",
	"https://oceantoday.noaa.gov/fullmoon-whydoestheoceanhavewaves/whydoesoceanhavewaves.mp4",
	"https://science.nasa.gov/wp-content/uploads/2023/06/moonsorbit-overhead-2023-1-min.mp4",
]);
let requestedFilm = false;
await context.route(/^https:/, (route) => {
	const req = route.request();
	if (
		req.resourceType() === "image" &&
		discoveryImages.has(req.url()) &&
		!req.headers().referer
	) {
		return route.abort();
	}
	if (requestedFilm && discoveryFilms.has(req.url())) return route.abort();
	if (
		req.url() === "https://drive.google.com/file/d/example/preview" &&
		req.resourceType() === "document"
	) {
		previews++;
		return route.fulfill({
			contentType: "text/html",
			body: "<p>Plan fixture</p>",
		});
	}
	if (
		page.url() === url + "/books" &&
		req.resourceType() === "image" &&
		!req.headers().referer &&
		/^https:\/\/covers\.openlibrary\.org\/b\/id\/2[56]-L\.jpg\?default=false$/.test(
			req.url(),
		)
	) {
		const found = req.url().includes("/25-");
		catalogRequests.push(found ? 25 : 26);
		if (!found) return route.abort();
		return route.fulfill({
			contentType: "image/svg+xml",
			body: '<svg xmlns="http://www.w3.org/2000/svg" width="35" height="50"/>',
		});
	}
	external.push(new URL(req.url()).hostname);
	return route.abort();
});
await context.addInitScript(() => {
	window.greetings = [];
	// Reproduce focus arriving after session restoration but before React renders.
	if (location.pathname === "/books") {
		const read = Storage.prototype.getItem;
		Storage.prototype.getItem = function (key) {
			const value = read.call(this, key);
			if (value && String(key).startsWith("taym.admin-pin.v1.")) {
				Storage.prototype.getItem = read;
				queueMicrotask(() => {
					window.dispatchEvent(new Event("focus"));
					window.testRestoreFocus = true;
				});
			}
			return value;
		};
	}
	new MutationObserver(() => {
		const text = document.querySelector("[data-greeting]")?.textContent;
		if (text && window.greetings.at(-1) !== text) window.greetings.push(text);
	}).observe(document, { childList: true, subtree: true, characterData: true });
});
page.on("pageerror", (e) => errors.push(e.message));
page.on("response", (r) => {
	if (r.status() >= 400) console.log("Fixture response", r.status());
});
let homeTools;
async function tabletLayout(label) {
	await page.setViewportSize({ width: 1180, height: 796 });
	await page.evaluate(async () => {
		await document.fonts.ready;
		await new Promise((resolve) =>
			requestAnimationFrame(() => requestAnimationFrame(resolve)),
		);
	});
	await checkLayout(label);
	const opts = await page
		.locator(".pp-tools button")
		.evaluateAll((nodes) => nodes.map((n) => n.getBoundingClientRect()));
	assert.equal(opts.length, 2);
	if (label === "Home") homeTools = opts[0];
	assert(
		Math.abs(opts[0].x - homeTools.x) < 1 &&
			Math.abs(opts[0].y - homeTools.y) < 1,
		label + " keeps the Home toolbar position",
	);
	assert(opts[1].x - opts[0].right >= 12, "separate language and lock");
	if (label === "Home") {
		const hero = await page.locator(".rt-hero").boundingBox();
		const discoveryBox = await page.locator(".dc-card").boundingBox();
		const apps = await page.locator(".pp-apps").boundingBox();
		assert(
			hero.height >= 530 && hero.y + hero.height <= discoveryBox.y + 1,
			"full hero above discovery in landscape",
		);
		assert(
			discoveryBox.y + discoveryBox.height < apps.y,
			"apps flow below discovery",
		);
		await page.locator(".pp-apps").scrollIntoViewIfNeeded();
		assert(
			await page
				.locator(".pp-apps")
				.evaluate((el) => el.getBoundingClientRect().bottom <= innerHeight + 1),
			"apps accessible with ordinary page scrolling",
		);
		await page.evaluate(() => window.scrollTo(0, 0));
		assert(
			await page
				.locator(".pp-app")
				.evaluateAll((cards) =>
					cards.every(
						(card) =>
							parseFloat(getComputedStyle(card, "::before").width) >
								card.clientWidth &&
							card.querySelector("img").clientWidth >= 140,
					),
				),
			"color fields must extend past the edges of the cards",
		);
		assert(
			await page
				.locator(".pp-hero")
				.evaluate((el) =>
					getComputedStyle(el, "::before").backgroundSize.includes("26px 28px"),
				),
			"stars must keep their proportions independently of the sky",
		);
	} else {
		const strip = page.locator(".pp-overview,.pp-counts").first();
		await page.waitForFunction(
			() =>
				getComputedStyle(document.querySelector(".pp-overview,.pp-counts"))
					.opacity === "1",
		);
		const box = await strip.boundingBox();
		assert(
			Math.abs(box.y - (label === "School" ? 231 : 188)) <= 3 &&
				Math.abs(box.height - 100) <= 2,
			label + " clear cloud line",
		);
		assert.equal(
			await page
				.locator(".pp-head")
				.evaluate((el) => getComputedStyle(el, "::after").content),
			"none",
		);
		if (label === "School") {
			const week = await page
				.getByLabel("School week", { exact: true })
				.boundingBox();
			assert(week.y + week.height < box.y, "week above summary");
		}
		if (label === "Library") {
			const book = await page.locator(".pp-read").first().boundingBox();
			assert(
				book.height >= 240 && book.y + book.height < 796,
				"large reading card",
			);
		}
		assert.equal(
			await page
				.locator(".pp-head a svg")
				.evaluate((el) => getComputedStyle(el).backgroundImage),
			"none",
		);
	}
	await page.setViewportSize({ width: 820, height: 1180 });
}
async function checkLayout(label) {
	const { overflow, undersized } = await page.evaluate(() => ({
		overflow: document.documentElement.scrollWidth > innerWidth,
		undersized: Array.from(
			document.querySelectorAll(
				".pp-round,.pp-pips button,button.pp-alt,button.pp-subject,.pp-group button,.pp-tile,.pp-filters button",
			),
		)
			.filter(
				(el) => el.offsetWidth && (el.offsetWidth < 44 || el.offsetHeight < 44),
			)
			.map((el) => el.getAttribute("aria-label") || el.textContent),
	}));
	assert(!overflow, label + " horizontal overflow");
	assert.deepEqual(undersized, [], label + " touch targets");
}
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
		await page
			.locator("[data-greeting]")
			.filter({ hasText: /^Good (morning|afternoon|evening), Taym!$/ })
			.waitFor();
		await page.locator(".rt-toggle").waitFor();
		const idle = history.length;
		await page.waitForTimeout(450);
		assert.deepEqual(await page.evaluate(() => window.greetings), [
			await page.locator("[data-greeting]").textContent(),
		]);
		assert.deepEqual(
			history.slice(idle),
			[],
			"Home fetched data without intent",
		);
		assert(
			!history.some(([path]) =>
				/reading_books|school_snapshot|book-covers|quest/.test(path),
			),
		);
		assert.equal(
			history.filter(([path]) => path.endsWith("/settings")).length,
			2,
			"only PIN discovery and fixture self-test",
		);
		const discovery = page.locator(".dc-card");
		const story = page.locator(".dc-dialog");
		await discovery.locator(".dc-topic img").waitFor();
		await discovery.tap();
		await story.waitFor();
		await story.locator('img[src="/paper/pilot.webp"]').waitFor();
		assert.equal(await story.locator(".dc-picker,video").count(), 0);
		requestedFilm = true;
		await story.getByRole("button", { name: /Watch/ }).tap();
		await story.getByText(/Video unavailable/).waitFor();
		requestedFilm = false;
		await button("I discovered it!").tap();
		await visible("You got it, Taym!");
		await button("Done").tap();
		assert.equal(await discovery.getAttribute("data-done"), "true");
		await discovery.tap();
		await button("Done").tap();
		assert.equal(await story.count(), 0);
		await button("Unlock parent access").tap();
		await button("Cancel").tap();
		assert.equal(await page.getByText("My Quest").count(), 0);
		assert.equal(await page.getByText("My Quest").count(), 0);
		await page.goto(url + "/quest");
		await visible("My Library");
		assert(!history.some((x) => x[0].includes("quest")));
		assert.deepEqual(questAssets, []);
		console.log("PASS login and locked direct navigation");
		await page.locator(".rt-toggle").waitFor();
		const lockBegin = history.length;
		await context.setOffline(true);
		await unlock(true);
		assert.equal(history.length, lockBegin);
		await visible("My Quest");
		await tabletLayout("Home");
		await page.locator('.dc-card[data-done="true"]').waitFor();
		await discovery.tap();
		for (const topic of ["Rain", "Moon", "Waves"]) {
			await button(topic).tap();
			await story.locator("h2").waitFor();
			assert.equal(await button(topic).getAttribute("aria-pressed"), "true");
		}
		await button("I discovered it!").tap();
		await button("Done").tap();
		assert.equal(await discovery.getAttribute("data-done"), "true");
		console.log(
			"PASS discovery fallback, completion, replay and offline parent previews",
		);
		await context.setOffline(false);
		await routineFlow(page, button, history);
		await page.getByText("My School", { exact: true }).click();
		await visible("Loading school plans…");
		const week = page.locator('[aria-label="School week"]');
		assert.equal((await week.innerText()).trim(), "School week");
		await Promise.race([snapshotStarted.promise, page.waitForTimeout(2000)]);
		assert.equal(
			history.filter(([p]) => p.endsWith("/school_snapshot")).length,
			1,
		);
		assert(!history.some(([p]) => /book-covers|reading_books/.test(p)));
		firstSnapshot.resolve();
		await visible("Week 17");
		await visible("20–24 Dec");
		await checkLayout("tablet school");
		await tabletLayout("School");
		const flip = async () => page.locator(".pp-lang").tap();
		const bag = page.locator(".pp-pack");
		assert.match(await bag.innerText(), /Glue stick/);
		assert.equal(await bag.locator("button").count(), 0);
		await flip();
		await visible("مدرستي");
		await visible("الرياضيات");
		await checkLayout("Arabic School");
		await flip();
		await visible("My School");
		assert.equal(await page.locator(".pp-subject").count(), 10);
		assert.equal(await page.locator(".pp-subject img").count(), 0);
		assert.equal(await page.locator(".pp-counts img:visible").count(), 3);
		await page.setViewportSize({ width: 320, height: 720 });
		await checkLayout("small school");
		assert.equal(await page.locator(".pp-counts img:visible").count(), 0);
		assert.equal(await page.locator(".pp-counts svg:visible").count(), 3);
		await page.setViewportSize({ width: 820, height: 1180 });
		await page.getByText("Mathematics", { exact: true }).click();
		assert.equal(previews, 0);
		const attachment = button("Week 17 plan (This week)");
		await attachment.click();
		await page
			.frameLocator(".pp-plan iframe")
			.getByText("Plan fixture")
			.waitFor();
		assert.equal(previews, 1);
		await page.mouse.click(4, 4);
		await page.locator(".pp-plan").waitFor({ state: "detached" });
		await attachment.click();
		await button("Close plan").click();
		await attachment.waitFor();
		await button("Previous week").click();
		await visible("Week 16");
		await page.locator(".pp-past").waitFor();
		assert.equal(await bag.count(), 0);
		await button("Next week").click();
		await visible("Week 17");
		await context.setOffline(true);
		await button("Lock parent access").click();
		await unlock();
		await context.setOffline(false);
		const check = page.getByRole("checkbox").first();
		await check.waitFor();
		await checkLayout("subject");
		failProgress = true;
		await check.click();
		await page
			.getByRole("alert")
			.filter({ hasText: "Progress could not be confirmed" })
			.waitFor();
		await page.waitForFunction(
			() =>
				document
					.querySelector("[role=checkbox]")
					?.getAttribute("aria-checked") === "false",
		);
		failProgress = false;
		await page.getByRole("button", { name: "Retry" }).click();
		await check.waitFor();
		await Promise.all([
			page.waitForResponse(
				(r) =>
					r.url().endsWith("/save_school_progress") &&
					r.status() === 200 &&
					r.request().method() === "POST",
			),
			check.click(),
		]);
		await page.waitForFunction(
			() =>
				document
					.querySelector("[role=checkbox]")
					?.getAttribute("aria-checked") === "true",
		);
		await page.reload();
		await check.waitFor();
		assert.equal(await check.getAttribute("aria-checked"), "true");
		await button("Complete").click();
		await page.locator('[role="dialog"] .pp-pilot-star').waitFor();
		await button("Done").click();
		await page
			.locator(".pp-subject[data-complete]")
			.filter({ hasText: "Mathematics" })
			.getByText("Done")
			.waitFor();
		console.log(
			"PASS week history, offline lock, progress reload and celebration",
		);
		assert.deepEqual(catalogRequests, []);
		await page.goto(url + "/books");
		await page.waitForFunction(() => window.testRestoreFocus);
		await button("Lock parent access").waitFor();
		await visible("Fixture Book");
		await checkLayout("library");
		const shelfTitles = await page.locator(".pp-section").allTextContents();
		assert.match(shelfTitles[0], /Currently Reading/);
		assert.match(shelfTitles[1], /New Books/);
		assert.match(shelfTitles[2], /Finished Books/);
		await tabletLayout("Library");
		const pilot = page.locator(".pp-reader .pp-pilot-read");
		assert.equal(await pilot.count(), 1);
		const pilotX = (await pilot.boundingBox()).x;
		await page.setViewportSize({ width: 390, height: 844 });
		assert.equal(await pilot.isVisible(), false);
		await page.setViewportSize({ width: 820, height: 1180 });
		await flip();
		await visible("مكتبتي");
		await checkLayout("Arabic Library");
		await flip();
		await visible("My Library");
		// Paging one row must not move another row or scroll the whole page.
		for (const row of await page.locator(".pp-shelf").all()) {
			const track = row.locator(".pp-track");
			const horizontal = await track.evaluate(
				(el) =>
					el.scrollWidth > el.clientWidth &&
					el.scrollHeight <= el.clientHeight + 1,
			);
			assert(horizontal, "single-row book track");
			const dots = row.locator(".pp-pips");
			assert.equal(await dots.innerText(), "");
			assert(
				(await dots.boundingBox()).y >=
					(await track.boundingBox()).y +
						(await track.boundingBox()).height -
						1,
			);
			for (const n of [2, 1]) {
				const dot = dots.getByRole("button", { name: "Page " + n + " of 2" });
				await dot.tap();
				await dot.and(page.locator('[aria-current="page"]')).waitFor();
				assert(
					Math.abs((await pilot.boundingBox()).x - pilotX) < 1,
					"pilot remains seated",
				);
				await page.waitForFunction(
					([el, target]) =>
						Math.abs(
							Math.abs(el.scrollLeft) -
								target * (el.scrollWidth - el.clientWidth),
						) < 1,
					[await track.elementHandle(), n - 1],
				);
				if (n === 2 && (await track.locator(".pp-reading").count()) === 0) {
					const visibleBooks = await track.evaluate((el) => {
						const box = el.getBoundingClientRect();
						return [...el.querySelectorAll("button")].filter((book) => {
							const rect = book.getBoundingClientRect();
							return rect.left >= box.left - 1 && rect.right <= box.right + 1;
						}).length;
					});
					assert.equal(visibleBooks, 5, "the last shelf position stays full");
				}
			}
		}
		const fresh = page.getByRole("region", { name: "New Books" });
		assert.equal(
			await fresh
				.locator('[role="progressbar"], [aria-label="Completed"]')
				.count(),
			0,
		);
		const finished = page.getByRole("region", { name: "Finished Books" });
		const ribbon = await finished.getByLabel("Completed").first().boundingBox();
		const cover = await finished.locator("button > div").first().boundingBox();
		assert(ribbon.y <= cover.y && ribbon.x < cover.x + cover.width / 3);
		await page.getByText("Finished sample 0", { exact: true }).click();
		const badge = page.getByText("Easy", { exact: true });
		await badge.waitFor();
		assert(await badge.evaluate((el) => el.parentElement.offsetWidth >= 80));
		await button("Close book").click();
		assert.equal(
			await page.getByRole("img", { name: "Fixture Book" }).count(),
			0,
		);
		const signs = () =>
			history.filter(([path]) => path === "/storage/v1/object/sign/book-covers")
				.length;
		await page.waitForFunction(() =>
			Array.from(document.images).some(
				(i) => i.alt === "Catalog book" && i.naturalWidth === 35,
			),
		);
		await visible("Unavailable cover");
		await page
			.getByRole("img", { name: "Unavailable cover" })
			.waitFor({ state: "hidden" });
		assert.deepEqual([...catalogRequests].sort(), [25, 26]);
		signing.resolve();
		await page.waitForFunction(() =>
			Array.from(document.images).some((i) => i.naturalWidth === 10),
		);
		const atOpen = signs();
		assert.equal(atOpen, 2, "one renewal for expired image");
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
		await page
			.locator("[data-greeting]")
			.filter({ hasText: /^Good (morning|afternoon|evening), Taym!$/ })
			.waitFor();
		await page.getByText("My Library", { exact: true }).click();
		await visible("Fixture Book");
		await visible("5 out of 30 pages");
		assert.equal(signs(), atOpen);
		console.log(
			"PASS library progress, non-blocking photos and reuse across navigation",
		);
		await bookFlow(page, button, visible);
		failQuest = true;
		await page.goto(url + "/quest");
		await button("Reload").waitFor();
		assert.equal(await page.locator(".pp-feature-title").count(), 0);
		assert.equal(await page.getByText("0 badges earned").count(), 0);
		failQuest = false;
		await button("Reload").click();
		await page.locator(".pp-pilot-search").waitFor();
		await page.goto(url + "/quest");
		await visible("Explore");
		await checkLayout("quest");
		await tabletLayout("Quest");
		await page.locator(".pp-pilot-search").waitFor();
		await flip();
		await visible("استكشف");
		await visible("المجموعة الشمسية");
		await checkLayout("Arabic Quest");
		await flip();
		await visible("Explore");
		assert.equal(await page.locator(".pp-filters img").count(), 0);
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
		await page.locator(".pp-pilot-map").waitFor();
		assert.match(
			await page.locator(".pp-next").innerText(),
			/eight labeled planet cards/,
		);
		await flip();
		await page.locator(".pp-next").filter({ hasText: "بطاقات" }).waitFor();
		await flip();
		await page.locator(".pp-feature").click();
		const remaining = page.locator(".pp-mission input:not(:checked)");
		while (await remaining.count()) await remaining.first().check();
		await button("Show a parent").click();
		await button("Award badge").waitFor();
		const askWithoutPassword = () =>
			page.evaluate(
				async () =>
					(
						await fetch("/api/quest", {
							method: "POST",
							headers: { "Content-Type": "application/json" },
							body: JSON.stringify({
								action: "approve",
								badgeId: "space-solar-system",
							}),
						})
					).status,
			);
		assert.equal(await askWithoutPassword(), 403);
		await button("Try again").click();
		await page.locator(".pp-review input").first().check();
		await button("Return step").click();
		await page.getByLabel("Parent password").fill("fixture");
		await button("Confirm").click();
		await button("Show a parent").waitFor();
		assert.equal(await remaining.count(), 1);
		assert(await button("Show a parent").isDisabled());
		await remaining.first().check();
		await button("Show a parent").click();
		const tokens = () => history.filter(([p]) => p === "/auth/v1/token").length;
		const countBefore = tokens();
		await button("Award badge").click();
		await visible("Badge earned!");
		assert.equal(await page.getByLabel("Parent password").count(), 0);
		assert.equal(tokens(), countBefore);
		assert.equal(
			await page.getByLabel("Flip to see what I learned").count(),
			0,
		);
		await button("Done").click();
		await visible("1 badge earned");
		const other = await context.newPage();
		await other.goto(url);
		await other.getByRole("button", { name: "Lock parent access" }).click();
		await other.getByRole("button", { name: "Unlock parent access" }).waitFor();
		await page.bringToFront();
		await visible("My Library");
		await button("Unlock parent access").waitFor();
		assert.equal(await page.getByText("Explore", { exact: true }).count(), 0);
		await other.close();
		await page.goBack();
		await page.waitForTimeout(400);
		assert.equal(await page.getByText("My Quest").count(), 0);
		assert.deepEqual(external, []);
		await page.goto(url);
		await page.setViewportSize({ width: 390, height: 844 });
		await page.emulateMedia({ reducedMotion: "reduce" });
		await flip();
		await page
			.locator("[data-greeting]")
			.filter({ hasText: /الخير يا تيم!/ })
			.waitFor();
		await page.reload();
		await page
			.locator("[data-greeting]")
			.filter({ hasText: /الخير يا تيم!/ })
			.waitFor();
		await checkLayout("rtl home");
		await discovery.tap();
		await story.waitFor();
		await checkLayout("Arabic discovery");
		await button("إغلاق").tap();
		assert.equal(await page.locator("html").getAttribute("dir"), "rtl");
		assert(
			await page.evaluate(
				() => document.documentElement.scrollWidth <= innerWidth,
			),
		);
		await page.evaluate(() =>
			localStorage.removeItem(
				"taym.admin-pin.v1.00000000-0000-4000-8000-000000000001",
			),
		);
		await page.reload();
		await button("فتح وضع الوالدين").tap();
		await visible("اختر رمزًا من 4 أرقام");
		await button("إلغاء").tap();
		await flip();
		await page
			.locator("[data-greeting]")
			.filter({ hasText: /^Good (morning|afternoon|evening), Taym!$/ })
			.waitFor();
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

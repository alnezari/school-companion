import assert from "node:assert/strict";
export const fixture = {
	items: Array.from({ length: 24 }, (_, i) => ({
		id: String(i),
		kind: i === 15 ? "study" : i === 6 ? "fresh" : i === 7 ? "food" : "reading",
		at: String(i).padStart(2, "0") + ":00",
		enabled: true,
		en:
			{
				6: "Fresh & Dress",
				7: "Breakfast",
				15: "Study time",
				16: "Music",
				17: "Art",
				20: "Bedtime",
			}[i] || "Reading",
		ar: "وقت القراءة",
	})),
	revision: 1,
	day: "2020-10-10",
	done: [],
};
async function preview(page, button, name) {
	await page.locator(".rt-toggle").tap();
	await button("Preview " + name).tap();
	await button("End preview").waitFor();
	assert.equal(await page.locator(".rt-dialog").count(), 0);
}
export async function routineFlow(page, button, history, unlock) {
	const today = new Intl.DateTimeFormat("en-CA", {
		timeZone: "Asia/Riyadh",
	}).format(new Date());
	// Scope the simulated wall time to Home. Animation frames and session timers
	// must keep running on the browser's native clock throughout the suite.
	const clock = await page.addInitScript((noon) => {
		if (location.pathname !== "/") return;
		window.Date = new Proxy(Date, {
			construct: (DateCtor, args) =>
				Reflect.construct(DateCtor, args.length ? args : [noon]),
		});
	}, today + "T12:30:00+03:00");
	await page.reload();
	await page.locator(".rt-toggle").waitFor();
	await page.evaluate(() => document.fonts.ready);
	assert.equal(await page.locator(".pp-lang").textContent(), "ع");
	assert(
		await page.evaluate(() => {
			const box = (s) => document.querySelector(s).getBoundingClientRect();
			const date = box(".rt-date"),
				clock = box(".rt-clock bdi");
			return (
				box(".rt-greet").bottom <= clock.y &&
				Math.abs(date.x - clock.x) < 1 &&
				date.y >= clock.bottom &&
				box(".pp-tools svg").width === 24 &&
				getComputedStyle(document.querySelector(".pp-tools"))
					.backgroundColor !== "rgb(255, 255, 255)"
			);
		}),
	);
	const toggle = page.locator(".rt-toggle"),
		title = page.locator(".rt-heading strong");
	for (const width of [320, 390, 540]) {
		await page.setViewportSize({ width, height: 844 });
		const pencil = page.locator(".rt-pencil");
		const box = await pencil.boundingBox();
		await toggle.tap();
		assert.deepEqual(await pencil.boundingBox(), box);
		await toggle.tap();
	}
	await page.setViewportSize({ width: 820, height: 1180 });
	const writes = () =>
		history.filter(
			([path, method]) => path.endsWith("home_routine") && method !== "GET",
		).length;
	await preview(page, button, "Study time 3:00 PM");
	assert.equal(await title.textContent(), "Study time");
	const y = (await title.boundingBox()).y;
	await toggle.tap();
	await page.locator(".rt-past [data-mark=missed]").last().waitFor();
	await page.waitForFunction(
		() => getComputedStyle(document.querySelector(".rt-later")).opacity === "1",
	);
	for (const selector of [".rt-past", ".rt-later"]) {
		assert(
			await page.locator(selector).evaluate((el) => {
				const before = el.scrollTop;
				if (
					el.classList.contains("rt-past") &&
					Math.abs(el.scrollHeight - el.clientHeight - before) > 1
				)
					return false;
				el.scrollTop = before > 0 ? 0 : el.scrollHeight;
				return (
					before !== el.scrollTop &&
					getComputedStyle(el).maskImage.includes("linear-gradient")
				);
			}),
		);
	}
	assert(Math.abs((await title.boundingBox()).y - y) < 1);
	await button("Mark complete").tap();
	await page.locator(".rt-past [data-mark=done]").waitFor();
	assert.equal(await title.textContent(), "Free time");
	await toggle.tap();
	assert.match(await toggle.textContent(), /Free until 4:00 · Music/);
	await button("Undo completion").tap();
	assert.equal(await title.textContent(), "Study time");
	await preview(page, button, "Reading 7:00 PM");
	assert.equal(
		await page.locator(".rt-home").getAttribute("data-sky"),
		"evening",
	);
	await preview(page, button, "Breakfast 7:00 AM");
	assert.equal(await title.textContent(), "Breakfast");
	await button("End preview").tap();
	assert.equal(writes(), 0);
	await button("Edit routine").tap();
	await button("Move earlier Music").tap();
	await button("Add activity").tap();
	const fields = page.locator(".rt-fields");
	await fields.locator("input[type=time]").fill("13:35");
	await fields.locator("select").selectOption("art");
	await fields.locator("input[dir=ltr]:not([type=time])").fill("Paint");
	for (const [width, height] of [
		[820, 1180],
		[1180, 820],
		[390, 844],
		[820, 1180],
	]) {
		await page.setViewportSize({ width, height });
		assert(
			await fields.evaluate((el) => {
				const input = el.querySelector("input[type=time]");
				const field = input.getBoundingClientRect(),
					label = input.parentElement.getBoundingClientRect();
				const category = el.querySelector("select").getBoundingClientRect();
				return (
					field.left >= label.left - 1 &&
					field.right <= label.right + 1 &&
					(field.right + 5 < category.left || field.bottom + 5 < category.top)
				);
			}),
		);
	}
	await fields.getByLabel("Active").uncheck();
	await fields.getByLabel("Requires completion").uncheck();
	await button("Save").tap();
	await page.locator(".rt-dialog").waitFor({ state: "detached" });
	assert.equal(fixture.items.find((x) => x.en === "Music").at, "15:00");
	const added = fixture.items.find((x) => x.en === "Paint");
	assert(
		added &&
			!added.enabled &&
			added.requiresCompletion === false &&
			added.kind === "art" &&
			added.at === "13:35",
	);
	await button("Edit routine").tap();
	await page.locator(".rt-name").filter({ hasText: "Paint" }).tap();
	assert(!(await fields.getByLabel("Requires completion").isChecked()));
	await fields.getByLabel("Active").check();
	await button("Save").tap();
	await page.locator(".rt-dialog").waitFor({ state: "detached" });
	await preview(page, button, "Paint 1:35 PM");
	assert.equal(await title.textContent(), "Paint");
	assert.equal(await button("Mark complete").count(), 0);
	await preview(page, button, "Art 5:00 PM");
	await toggle.tap();
	await page
		.locator(".rt-past [data-mark=next]")
		.filter({ hasText: "Paint" })
		.waitFor();
	await button("End preview").tap();
	await button("Edit routine").tap();
	await page.locator(".rt-name").filter({ hasText: "Paint" }).tap();
	await button("Delete").tap();
	await button("Confirm removal").tap();
	await button("Save").tap();
	await page.locator(".rt-dialog").waitFor({ state: "detached" });
	assert.equal(fixture.items.length, 24);
	// Stale client writes must roll back without clobbering a second device.
	fixture.revision++;
	await button("Mark complete").tap();
	await page.locator(".rt-error").waitFor();
	assert.equal(fixture.done.length, 0);
	await page.locator(".rt-error").tap();
	await page.locator(".rt-error").waitFor({ state: "detached" });
	await button("Mark complete").tap();
	await page.locator(".rt-finish[data-checked=true]:enabled").waitFor();
	assert.equal(fixture.done.length, 1);
	await page.reload();
	await title.filter({ hasText: "Free time" }).waitFor();
	await button("Lock parent access").tap();
	await toggle.tap();
	const missed = button("Mark complete Reading 11:00 AM");
	await missed.locator(".rt-dot").tap();
	await page.locator(".rt-past [data-mark=done]").nth(1).waitFor();
	await page.waitForFunction(
		() => !document.querySelector(".rt-past button:disabled"),
	);
	assert.equal(await title.textContent(), "Free time");
	assert.deepEqual(fixture.done.slice().sort(), ["11", "12"]);
	await page.reload();
	await toggle.tap();
	await page.locator(".rt-past [data-mark=done]").nth(1).waitFor();
	await toggle.tap();
	await unlock();
	await clock.dispose();
	await page.reload();
	await button("Lock parent access").waitFor();
	await toggle.waitFor();
	console.log(
		"PASS anchored scroll, time preview, undo, edits, conflict recovery and persistence",
	);
}

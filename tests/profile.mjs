import { performance } from "node:perf_hooks";
export async function profile(browser, url, history, user) {
	console.log(browser.version());
	for (const dwell of [0, 1200])
		for (const target of ["My Library", "My School"])
			for (let i = 0; i < Number(process.env.SAMPLES || 5); i++) {
				const context = await browser.newContext({
					viewport: { width: 820, height: 1180 },
					hasTouch: true,
				});
				try {
					const page = await context.newPage();
					page.setDefaultTimeout(9000);
					let external = 0;
					await page.route(/^https:/, (route) => {
						external++;
						return route.abort();
					});
					await page.addInitScript(() => {
						window.stats = { long: 0, shift: 0 };
						for (const type of ["longtask", "layout-shift"])
							new PerformanceObserver((list) => {
								for (const e of list.getEntries())
									if (type === "longtask") window.stats.long++;
									else if (!e.hadRecentInput) window.stats.shift += e.value;
							}).observe({ type, buffered: true });
					});
					await page.goto(url + "/login");
					await page.getByText(/Use email/).click();
					await page.locator("input[type=email]").fill(user.email);
					await page.locator("input[type=password]").fill("fixture");
					history.length = 0;
					const start = performance.now();
					await page.locator("form button").first().click();
					const tile = page.getByRole("button", { name: target });
					await tile.waitFor();
					const home = Math.round(performance.now() - start);
					if (dwell) await page.waitForTimeout(dwell);
					const metrics = () =>
						page.evaluate(() => {
							const entries = [
								...performance.getEntriesByType("navigation"),
								...performance.getEntriesByType("resource"),
							];
							return {
								bytes: entries.reduce((a, e) => a + e.transferSize, 0),
								requests: entries.length,
								js: entries
									.filter((e) => e.name.includes(".js"))
									.reduce((a, e) => a + e.encodedBodySize, 0),
								...window.stats,
							};
						});
					const pre = await metrics();
					const before = history.length;
					const t = performance.now();
					await tile.evaluate((b) => b.click());
					await page.waitForFunction(
						(library) =>
							document.body.innerText.includes(
								library ? "Fixture Book" : "Mathematics",
							),
						target === "My Library",
					);
					const visible = Math.round(performance.now() - t);
					if (target === "My Library")
						await page.waitForFunction(() =>
							Array.from(document.images).some((i) => i.naturalWidth === 10),
						);
					const ready = Math.round(performance.now() - t);
					await page.waitForTimeout(500);
					const post = await metrics();
					if (i === 0 && dwell && process.env.SHOTS)
						await page.screenshot({
							path: process.env.SHOTS + target.replace(" ", "") + ".png",
						});
					let repeat;
					if (target === "My Library") {
						await page.getByRole("link", { name: "Home" }).first().click();
						await tile.waitFor();
						const t = performance.now();
						await tile.evaluate((b) => b.click());
						await page.waitForFunction(() =>
							document.body.innerText.includes("Fixture Book"),
						);
						repeat = Math.round(performance.now() - t);
					}
					console.log(
						JSON.stringify({
							target,
							dwell,
							home,
							before,
							pre,
							visible,
							ready,
							post,
							repeat,
							external,
							api: history.map((x) => x[0].split("/").pop()),
						}),
					);
				} finally {
					await context.close();
				}
			}
}

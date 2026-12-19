import assert from "node:assert/strict";
// Encode a synthetic EAN-13 with check digit 7 for the actual photo decoder.
function bars() {
	const left = [
		"0001101",
		"0011001",
		"0010011",
		"0111101",
		"0100011",
		"0110001",
		"0101111",
		"0111011",
		"0110111",
		"0001011",
	];
	const right = left.map((s) =>
		s.replace(/[01]/g, (c) => (c === "1" ? "0" : "1")),
	);
	const parity = "LGGLGL"; // leading 9
	return (
		"101" +
		[..."780306"]
			.map((n, i) =>
				parity[i] === "L" ? left[n] : [...right[n]].reverse().join(""),
			)
			.join("") +
		"01010" +
		[..."406157"].map((n) => right[n]).join("") +
		"101"
	);
}
const store = new Map();
const ids = [];
let added;
let active = false;
export async function bookApi(req, res, path) {
	if (!active) return false;
	const object = path.split("book-covers/")[1];
	const reply = (data, status = 200) => {
		res.statusCode = status;
		res.setHeader("Content-Type", "application/json");
		res.end(JSON.stringify(data));
		return true;
	};
	if (object?.startsWith("v1/")) {
		if (req.method === "POST") {
			const data = await new Response(req, {
				headers: { "content-type": req.headers["content-type"] },
			}).formData();
			const file = [...data.values()].find((v) => typeof v !== "string");
			assert.equal(file.type, "image/jpeg");
			if (store.has(object)) return reply({ error: "Duplicate" }, 409);
			store.set(object, Buffer.from(await file.arrayBuffer()));
			return reply({ Key: object });
		}
		if (req.method === "GET" && store.has(object)) {
			res.setHeader("Content-Type", "image/jpeg");
			res.end(store.get(object));
			return true;
		}
	}
	if (path.endsWith("/sign/book-covers")) {
		const { paths } = await new Response(req).json();
		return reply(
			paths.map((path) => ({
				path,
				signedURL: "/object/sign/book-covers/" + path,
			})),
		);
	}
	if (path === "/rest/v1/rpc/record_reading_page") {
		const { p_book, p_page, p_expected } = await new Response(req).json();
		assert.equal(p_book, added.id);
		assert.equal(p_expected, added.current_page);
		assert(p_page > 0 && p_page <= added.total_pages);
		added = {
			...added,
			current_page: p_page,
			completed_at:
				p_page === added.total_pages ? new Date().toISOString() : null,
			revision: added.revision + 1,
		};
		return reply(added);
	}
	if (path !== "/rest/v1/reading_books") return false;
	if (req.method === "POST") {
		const row = await new Response(req).json();
		ids.push(row.id);
		if (ids.length === 1) return reply({ message: "fixture" }, 409);
		added = {
			...row,
			revision: 0,
			current_page: 0,
			started_at: new Date().toISOString(),
			completed_at: null,
		};
		return reply({}, 201);
	}
	if (req.method === "PATCH") {
		assert(req.url.includes("revision=eq." + added.revision));
		const patch = await new Response(req).json();
		if (patch.current_page === 0) {
			assert(added.completed_at);
			assert(req.url.includes("completed_at=not.is.null"));
			assert(req.url.includes("current_page=eq." + added.current_page));
		}
		added = {
			...added,
			...patch,
			revision: added.revision + 1,
		};
		return reply(
			req.headers.accept?.includes("vnd.pgrst.object")
				? { id: added.id }
				: [{ id: added.id }],
		);
	}
	if (req.method === "DELETE") {
		assert(req.url.includes("revision=eq.5"));
		const id = added.id;
		added = null;
		return reply([{ id }]);
	}
	return reply(added ? [added] : []);
}
export async function bookFlow(page, button, visible) {
	active = true;
	const image = async (color) => {
		const url = await page.evaluate(
			({ bits, color }) => {
				const canvas = document.createElement("canvas");
				canvas.width = 520;
				canvas.height = 280;
				const ctx = canvas.getContext("2d");
				ctx.fillStyle = "white";
				ctx.fillRect(0, 0, 520, 280);
				ctx.fillStyle = color;
				[...bits].forEach((bit, i) => {
					if (bit === "1") ctx.fillRect(70 + i * 4, 20, 4, 230);
				});
				return canvas.toDataURL();
			},
			{ bits: bars(), color },
		);
		return {
			name: "test.png",
			mimeType: "image/png",
			buffer: Buffer.from(url.split(",")[1], "base64"),
		};
	};

	await page.route("**/api/books/recognize", (route) => {
		assert.equal(route.request().postDataJSON().isbn, "9780306406157");
		return route.fulfill({
			json: {
				match: {
					title: "Sample",
					isbn: "9780306406157",
					description: "A flight to the moon.",
					pages: 20,
					authors: [],
					subjects: [],
				},
			},
		});
	});
	await button("New Book").click();
	const inputs = page.locator("input[type=file]");
	await inputs.nth(1).setInputFiles(await image("black"));
	await visible("Sample");
	await inputs.first().setInputFiles(await image("navy"));
	await visible("Change cover");
	await button("Add the book").click();
	await page.getByRole("alert").filter({ hasText: "Could not save" }).waitFor();
	await button("Add the book").click();
	await button("Done").click();
	assert.equal(ids.length, 2);
	assert.equal(ids[0], ids[1]);
	assert.equal(store.size, 1);
	await page.getByText("Sample", { exact: true }).first().click();
	const dialog = page.getByRole("dialog");
	assert.equal(await dialog.getByRole("slider").count(), 0);
	assert.equal(await dialog.getByLabel("Pages read").count(), 0);
	await visible("A flight to the moon.");
	await button("Flip book cover").click();
	await button("Start reading").click();
	const reading = page.getByRole("region", { name: "Currently Reading" });
	const row = (name) =>
		page.getByRole("region", { name }).getByText("Sample", { exact: true });
	const fresh = row("New Books"),
		done = row("Finished Books");
	const current = reading.getByText("Sample", { exact: true });
	await dialog.getByRole("slider").waitFor();
	assert(await button("Save & Close").isDisabled());
	await button("Close book").click();
	await fresh.waitFor();
	assert.equal(await current.count(), 0);
	assert.equal(added.revision, 0);
	await fresh.click();
	await button("Start reading").click();
	await dialog.getByLabel("Pages read", { exact: true }).fill("1");
	await button("Save & Close").click();
	await button("Done").click();
	await current.waitFor();
	assert.equal(added.current_page, 1);
	await page.reload();
	await current.click();
	await dialog
		.getByLabel("Pages read", { exact: true })
		.fill(String(added.total_pages));
	await button("Save & Close").click();
	await button("5 hearts").click();
	await button("Easy").click();
	await button("Done").click();
	await done.click();
	await button("Return to New Books").click();
	await button("Cancel").click();
	assert.equal(added.metadata.enjoyment, 5);
	assert.equal(added.metadata.difficulty, "easy");
	await button("Return to New Books").click();
	await button("Return book").click();
	await fresh.waitFor();
	assert.equal(added.current_page, 0);
	assert.equal(added.completed_at, null);
	assert.equal(added.metadata.enjoyment, undefined);
	assert.equal(added.metadata.difficulty, undefined);
	assert.equal(added.metadata.readingStarted, undefined);
	assert.equal(added.metadata.description, "A flight to the moon.");
	await page.reload();
	await fresh.click();
	assert.equal(await current.count(), 0);
	assert.equal(await done.count(), 0);
	await button("Start reading").waitFor();
	console.log(
		"PASS zero-page start, first progress, completion, cancel, return to New Books and reload",
	);
	await button("Edit book").click();
	await inputs.first().setInputFiles(await image("green"));
	await button("Save changes").click();
	await page.getByText("Sample", { exact: true }).first().click();
	assert.equal(store.size, 2);
	await button("Delete book").click();
	await button("Delete").click();
	await page
		.getByText("Sample", { exact: true })
		.first()
		.waitFor({ state: "hidden" });
	assert.equal(added, null);
	console.log(
		"PASS ISBN scan, photo verification, add retry, edit and removal",
	);
}

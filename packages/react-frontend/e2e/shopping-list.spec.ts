import { test, expect, users, apartment4B } from "./fixtures.ts";
import { API_BASE } from "../playwright.config.ts";

// User story (#22): As a roommate, I want to specify which roommates are sharing a grocery item
// so that people are only charged for items they use.
test.describe("group shopping list", () => {
	test.beforeEach(async ({ page, signInAs }) => {
		await signInAs(users.jake.id);
		await page.goto(`/groups/${apartment4B.id}/list`);
		await expect(page.getByRole("button", { name: "Edit Orange Chicken" })).toBeVisible();
	});

	test("item autosave refreshes items without refetching group or members", async ({ page }) => {
		const base = `${API_BASE}/api/groups/${apartment4B.id}`;
		const response = await page.request.post(`${base}/items`, {
			data: { name: "Request count item", quantity: null, price: null, notes: null, tripId: null }
		});
		expect(response.ok()).toBeTruthy();
		const item = await response.json();
		try {
			await page.reload();
			await page.getByRole("button", { name: "Table view" }).click();
			const itemName = page.getByLabel("Name for Request count item");
			await expect(itemName).toBeVisible();
			await page.waitForLoadState("networkidle");
			const gets: string[] = [];
			page.on("request", (request) => {
				if (request.method() === "GET" && request.url().includes(`/api/groups/${apartment4B.id}`))
					gets.push(new URL(request.url()).pathname);
			});
			await itemName.fill("Request count item updated");
			const refresh = page.waitForResponse(
				(response) =>
					response.request().method() === "GET" &&
					new URL(response.url()).pathname === `/api/groups/${apartment4B.id}/items`
			);
			await itemName.blur();
			await refresh;
			await page.waitForLoadState("networkidle");
			expect(gets).toEqual([`/api/groups/${apartment4B.id}/items`]);
			await expect(page.getByLabel("Name for Request count item updated")).toBeVisible();
		} finally {
			expect((await page.request.delete(`${base}/items/${item.id}`)).ok()).toBeTruthy();
		}
	});

	test("remembers the view across reloads and shopping lists", async ({ page }) => {
		await page.getByRole("button", { name: "Table view" }).click();
		await page.reload();
		await expect(page.getByRole("button", { name: "Table view" })).toHaveAttribute(
			"aria-pressed",
			"true"
		);
		await page.getByRole("link", { name: "Trips", exact: true }).click();
		await page.getByRole("region", { name: "Group trips" }).getByRole("link").first().click();
		await expect(page.getByRole("button", { name: "Table view" })).toHaveAttribute(
			"aria-pressed",
			"true"
		);
		await page.getByRole("button", { name: "List view" }).click();
		await page.reload();
		await expect(page.getByRole("button", { name: "List view" })).toHaveAttribute(
			"aria-pressed",
			"true"
		);
	});

	test("confirms item deletion in list and sheet views", async ({ page }) => {
		for (const name of ["List deletion test", "Sheet deletion test"]) {
			await page.getByRole("button", { name: "Add an item" }).click();
			await page.getByRole("textbox", { name: "Name", exact: true }).fill(name);
			await page.getByRole("button", { name: "Add", exact: true }).click();
			await expect(page.getByRole("button", { name: `Edit ${name}` })).toBeVisible();
		}
		await page.getByRole("button", { name: "Edit List deletion test" }).click();
		await page.getByRole("textbox", { name: "Name", exact: true }).fill("Unsaved name");
		await page.getByRole("button", { name: "Delete", exact: true }).click();
		const dialog = page.getByRole("dialog", { name: "Delete item?" });
		await expect(dialog).toContainText("List deletion test");
		await dialog.getByRole("button", { name: "Cancel" }).click();
		await expect(page.getByRole("textbox", { name: "Name", exact: true })).toHaveValue(
			"Unsaved name"
		);
		await page.getByRole("button", { name: "Delete", exact: true }).click();
		await dialog.getByRole("button", { name: "Delete item" }).click();
		await expect(page.getByRole("button", { name: "Edit List deletion test" })).toHaveCount(0);

		await page.getByRole("button", { name: "Table view" }).click();
		await page.getByRole("button", { name: "Delete Sheet deletion test" }).click();
		await page.route("**/api/groups/*/items/*", async (route) => {
			if (route.request().method() === "DELETE")
				await route.fulfill({ status: 500, json: { message: "Delete failed" } });
			else await route.continue();
		});
		await dialog.getByRole("button", { name: "Delete item" }).click();
		await expect(dialog.getByRole("alert")).toBeVisible();
		await page.unrouteAll({ behavior: "wait" });
		await dialog.getByRole("button", { name: "Delete item" }).click();
		await expect(page.getByLabel("Name for Sheet deletion test")).toHaveCount(0);
		await page.reload();
		await expect(page.getByRole("button", { name: "Edit Sheet deletion test" })).toHaveCount(0);
	});

	test("shows quantity on the shopping list and price on a trip", async ({ page }) => {
		await expect(page.getByRole("columnheader", { name: "Quantity" })).toBeVisible();
		await expect(page.getByRole("columnheader", { name: "Shares" })).toBeVisible();
		await expect(page.getByRole("columnheader", { name: "Price" })).toHaveCount(0);
		await page.getByRole("link", { name: "Trips", exact: true }).click();
		await page.getByRole("region", { name: "Group trips" }).getByRole("link").first().click();
		await expect(page.getByRole("columnheader", { name: "Price" })).toBeVisible();
		await expect(page.getByRole("columnheader", { name: "Quantity" })).toHaveCount(0);
		await page.getByRole("button", { name: "Add an item" }).click();
		await expect(page.getByRole("textbox", { name: "Quantity", exact: true })).toBeVisible();
	});

	test("formats item prices on blur and after saving", async ({ page }) => {
		await page.getByRole("button", { name: "Add an item" }).click();
		await page.getByRole("textbox", { name: "Name", exact: true }).fill("Formatting test");
		const price = page.getByRole("textbox", { name: "Price", exact: true });
		await price.fill("5.2");
		await price.blur();
		await expect(price).toHaveValue("5.20");
		await price.fill("1.005");
		await price.blur();
		await expect(price).toHaveValue("1.01");
		await price.fill("invalid");
		await page.getByRole("button", { name: "Add", exact: true }).click();
		await expect(page.getByRole("alert")).toBeVisible();
		await price.fill("5.005");
		await price.press("Enter");
		await expect(page.getByRole("button", { name: "Edit Formatting test" })).toBeVisible();
		await page.getByRole("button", { name: "Table view" }).click();
		const tablePrice = page.getByLabel("Price for Formatting test");
		await expect(tablePrice).toHaveValue("5.01");
		await tablePrice.fill("0.495");
		await tablePrice.blur();
		await expect(tablePrice).toHaveValue("0.50");
		await expect
			.poll(async () => {
				const response = await page.request.get(`${API_BASE}/api/groups/${apartment4B.id}/items`);
				const items = await response.json();
				return items.find((item: { name: string }) => item.name === "Formatting test")?.price;
			})
			.toBe(0.5);
		await page.reload();
		await expect(page.getByLabel("Price for Formatting test")).toHaveValue("0.50");
	});

	test("uses matching list columns and dashes for empty values on the main list and trips", async ({
		page
	}) => {
		const base = `${API_BASE}/api/groups/${apartment4B.id}`;
		const trip = await (
			await page.request.post(`${base}/trips`, { data: { name: "Layout trip" } })
		).json();
		for (const [name, tripId] of [
			["Empty main item", null],
			["Empty trip item", trip.id]
		] as const) {
			const response = await page.request.post(`${base}/items`, {
				data: { name, tripId, quantity: null, price: null, notes: null }
			});
			expect(response.ok()).toBeTruthy();
		}
		await page.reload();
		const mainRow = page.getByRole("button", { name: "Edit Empty main item" });
		await expect(mainRow.locator("td").nth(1)).toHaveText("-");
		await expect(mainRow.locator("td").nth(2)).toHaveText("-");
		const mainHeader = page.getByRole("columnheader", { name: "Quantity" });
		const mainBox = await mainHeader.boundingBox();
		expect(await mainHeader.evaluate((element) => getComputedStyle(element).textAlign)).toBe(
			"left"
		);
		await page.goto(`/groups/${apartment4B.id}/trips/${trip.id}`);
		const tripRow = page.getByRole("button", { name: "Edit Empty trip item" });
		await expect(tripRow.locator("td").nth(1)).toHaveText("-");
		await expect(tripRow.locator("td").nth(2)).toHaveText("-");
		const priceHeader = page.getByRole("columnheader", { name: "Price" });
		const tripBox = await priceHeader.boundingBox();
		expect(await priceHeader.evaluate((element) => getComputedStyle(element).textAlign)).toBe(
			"left"
		);
		expect(tripBox?.x).toBeCloseTo(mainBox!.x, 0);
		expect(tripBox?.width).toBeCloseTo(mainBox!.width, 0);
		await tripRow.click();
		await page.getByRole("textbox", { name: "Price", exact: true }).fill("0");
		await page.getByRole("button", { name: "Save", exact: true }).click();
		await expect(tripRow.locator("td").nth(1)).toHaveText("$0.00");
	});

	test("protects an open list draft from view and sort changes", async ({ page }) => {
		await page.getByRole("button", { name: "Add an item" }).click();
		await page.getByRole("textbox", { name: "Name", exact: true }).fill("Draft item");
		await page.getByRole("button", { name: "Table view" }).click();
		await expect(page.getByRole("button", { name: "Save", exact: true })).toHaveCount(0);
		await expect(page.getByRole("button", { name: "Cancel", exact: true })).toHaveAttribute(
			"data-editor-highlight",
			""
		);
		await expect(page.getByRole("textbox", { name: "Name", exact: true })).toHaveValue(
			"Draft item"
		);
		await page.getByRole("button", { name: "Cancel", exact: true }).click();
		await expect(page.getByRole("button", { name: "Table view" })).toBeEnabled();
		await expect(page.getByLabel("Sort by")).toBeEnabled();
	});

	test("outside clicks dismiss clean drafts but preserve dirty drafts", async ({ page }) => {
		const row = page.getByRole("button", { name: "Edit Orange Chicken" });
		await page.getByRole("button", { name: "Add an item" }).click();
		await row.click();
		await expect(page.getByRole("textbox", { name: "Name", exact: true })).toHaveCount(0);
		await row.click();
		const name = page.getByRole("textbox", { name: "Name", exact: true });
		await name.fill("Changed");
		await page.getByRole("button", { name: "Table view" }).click();
		await expect(name).toHaveValue("Changed");
		await expect(page.getByRole("button", { name: "Save", exact: true })).toHaveAttribute(
			"data-editor-highlight",
			""
		);
		await name.fill("Orange Chicken");
		await page.getByRole("button", { name: "Table view" }).click();
		await expect(name).toHaveCount(0);
		await expect(page.getByRole("button", { name: "List view" })).toHaveAttribute(
			"aria-pressed",
			"true"
		);
	});

	test("adds an item shared with a roommate", async ({ page }) => {
		const list = page.getByRole("region", { name: "Group shopping list" });

		await page.getByRole("button", { name: "Add an item" }).click();
		await page.getByRole("textbox", { name: "Name", exact: true }).fill("Oat Milk");
		await page.getByRole("textbox", { name: "Quantity", exact: true }).fill("2 cartons");
		await page.getByRole("textbox", { name: "Notes", exact: true }).fill("Unsweetened");
		// Split it with Marilyn
		await page.getByRole("button", { name: `Add ${users.marilyn.name}` }).click();
		await expect(page.getByLabel(`Shares for ${users.marilyn.name}`)).toHaveValue("1");
		await page.getByRole("button", { name: "Add", exact: true }).click();

		const row = list.getByRole("button", { name: "Edit Oat Milk" });
		await expect(row).toBeVisible();
		await expect(row).toContainText("2 cartons");
		await row.click();
		await expect(page.getByRole("textbox", { name: "Notes", exact: true })).toHaveValue(
			"Unsweetened"
		);

		// Still there after a refresh, so it was saved by the API
		await page.reload();
		await expect(list.getByRole("button", { name: "Edit Oat Milk" })).toBeVisible();
	});

	test("shows up to 5 members before the +N count in list and table views", async ({ page }) => {
		// Only 3 people are seeded, so the API response is given 4 more people who left the group (shown as "?")
		await page.route(
			(url) => url.pathname.endsWith("/items"),
			async (route) => {
				if (route.request().method() !== "GET") return route.continue();
				const response = await route.fetch();
				const items = await response.json();
				for (const item of items) {
					if (item.name !== "Orange Chicken") continue;
					for (let i = 1; item.wantedBy.length < 7; i++) {
						const user = { id: `formeruser00000${i}`, name: `Former ${i}`, image: null };
						item.wantedBy.push({ itemId: item.id, userId: user.id, parts: 1, user });
					}
				}
				await route.fulfill({ response, json: items });
			}
		);
		await page.reload();

		const sharing = page
			.getByRole("button", { name: "Edit Orange Chicken" })
			.getByLabel("Sharing this item");
		await expect(sharing.locator("[data-slot=avatar]")).toHaveCount(5);
		await expect(sharing).toContainText("+2");
		// Nothing is cut off, even on a small phone
		await page.setViewportSize({ width: 360, height: 800 });
		expect(
			await sharing.evaluate(
				(group) => group.parentElement!.scrollWidth - group.parentElement!.clientWidth
			)
		).toBe(0);

		await page.setViewportSize({ width: 1280, height: 720 });
		await page.getByRole("button", { name: "Table view" }).click();
		const shares = page.getByRole("button", { name: "Edit shares for Orange Chicken" });
		await expect(shares.locator("[data-slot=avatar]")).toHaveCount(5);
		await expect(shares).toContainText("+2");
		// The table scrolls sideways on phones, so its narrowest shares column still fits everyone
		await page.setViewportSize({ width: 360, height: 800 });
		expect(await shares.evaluate((button) => button.scrollWidth - button.clientWidth)).toBe(0);
	});

	test("preserves a concurrent table edit when saving another field in list view", async ({
		page,
		context
	}) => {
		await page.getByRole("button", { name: "Edit Orange Chicken" }).click();
		await page.getByRole("textbox", { name: "Quantity", exact: true }).fill("concurrent quantity");

		const other = await context.newPage();
		await other.goto(`/groups/${apartment4B.id}/list`);
		await other.getByRole("button", { name: "Table view" }).click();
		await other.getByLabel("Notes for Orange Chicken").fill("concurrent note");
		const tableSave = other.waitForResponse(
			(response) => response.request().method() === "PATCH" && response.url().includes("/items/")
		);
		await other.getByLabel("Quantity for Orange Chicken").focus();
		expect((await tableSave).ok()).toBeTruthy();

		const listSave = page.waitForResponse(
			(response) => response.request().method() === "PATCH" && response.url().includes("/items/")
		);
		await page.getByRole("button", { name: "Save", exact: true }).click();
		const response = await listSave;
		expect(response.request().postDataJSON()).toEqual({ quantity: "concurrent quantity" });
		expect(response.ok()).toBeTruthy();
		await other.reload();
		await other.getByRole("button", { name: "Table view" }).click();
		await expect(other.getByLabel("Quantity for Orange Chicken")).toHaveValue(
			"concurrent quantity"
		);
		await expect(other.getByLabel("Notes for Orange Chicken")).toHaveValue("concurrent note");
		await other.close();
	});

	test("restores invalid and failed table edits without showing an error", async ({ page }) => {
		await page.getByRole("button", { name: "Table view" }).click();
		const name = page.getByLabel("Name for Orange Chicken");
		await name.fill("");
		await page.getByLabel("Quantity for Orange Chicken").focus();
		await expect(name).toHaveValue("Orange Chicken");

		await page.route("**/api/groups/*/items/*", async (route) => {
			if (route.request().method() === "PATCH") {
				await route.fulfill({ status: 500, json: { message: "Failed" } });
			} else await route.continue();
		});
		const quantity = page.getByLabel("Quantity for Orange Chicken");
		const original = await quantity.inputValue();
		await quantity.fill("not saved");
		await name.focus();
		await expect(quantity).toHaveValue(original);
		await expect(page.getByRole("alert")).toHaveCount(0);
	});

	test("does not erase a newer edit when an older save fails", async ({ page }) => {
		let release!: () => void;
		let started!: () => void;
		const held = new Promise<void>((resolve) => {
			release = resolve;
		});
		const received = new Promise<void>((resolve) => {
			started = resolve;
		});
		let first = true;
		await page.route("**/api/groups/*/items/*", async (route) => {
			if (route.request().method() === "PATCH" && first) {
				first = false;
				started();
				await held;
				await route.fulfill({ status: 500, json: { message: "Failed" } });
			} else await route.continue();
		});
		await page.getByRole("button", { name: "Table view" }).click();
		const quantity = page.getByLabel("Quantity for Orange Chicken");
		await quantity.fill("first edit");
		await page.getByLabel("Notes for Orange Chicken").focus();
		await received;
		await quantity.fill("newer edit");
		release();
		await expect(quantity).toHaveValue("newer edit");
		const saved = page.waitForResponse(
			(response) =>
				response.request().method() === "PATCH" &&
				response.request().postDataJSON()?.quantity === "newer edit"
		);
		await page.getByLabel("Notes for Orange Chicken").focus();
		expect((await saved).ok()).toBeTruthy();
		await page.reload();
		await page.getByRole("button", { name: "Table view" }).click();
		await expect(page.getByLabel("Quantity for Orange Chicken")).toHaveValue("newer edit");
	});

	test("restores the saved shares after a failed table update", async ({ page }) => {
		await page.route("**/api/groups/*/items/*/shares", async (route) => {
			if (route.request().method() === "PUT")
				await route.fulfill({ status: 500, json: { message: "Failed" } });
			else await route.continue();
		});
		await page.getByRole("button", { name: "Table view" }).click();
		const trigger = page.getByRole("button", { name: "Edit shares for Orange Chicken" });
		await trigger.click();
		const checkbox = page.getByRole("checkbox", { name: users.marilyn.name });
		const originallyChecked = await checkbox.isChecked();
		await checkbox.setChecked(!originallyChecked);
		const failed = page.waitForResponse(
			(response) => response.request().method() === "PUT" && response.url().endsWith("/shares")
		);
		await page.keyboard.press("Escape");
		await failed;
		await trigger.click();
		await expect(checkbox).toHaveJSProperty("checked", originallyChecked);
		await expect(page.getByRole("alert")).toHaveCount(0);
	});

	test("fits the table without empty horizontal space on desktop", async ({ page }) => {
		await page.setViewportSize({ width: 1440, height: 900 });
		await page.getByRole("button", { name: "Table view" }).click();
		const scroller = page.locator('[data-slot="table-container"]');
		await expect
			.poll(() => scroller.evaluate((element) => element.scrollWidth - element.clientWidth))
			.toBe(0);
		await page.getByRole("button", { name: "Add an item" }).click();
		await expect(page.getByRole("button", { name: "Cancel", exact: true })).toBeVisible();
		await expect
			.poll(() => scroller.evaluate((element) => element.scrollWidth - element.clientWidth))
			.toBe(0);
	});

	test("contains overscroll while the table remains horizontally scrollable", async ({ page }) => {
		await page.setViewportSize({ width: 390, height: 844 });
		await page.getByRole("button", { name: "Table view" }).click();
		const scroller = page.locator('[data-slot="table-container"]');
		await expect(scroller).toHaveCSS("overscroll-behavior-x", "contain");
		const result = await scroller.evaluate((element) => {
			const overflow = element.scrollWidth > element.clientWidth;
			element.scrollLeft = element.scrollWidth;
			return { overflow, scrollLeft: element.scrollLeft };
		});
		expect(result.overflow).toBe(true);
		expect(result.scrollLeft).toBeGreaterThan(0);
		await page.getByRole("button", { name: "Add an item" }).click();
		const controls = page.getByRole("group", { name: "Editing new item" });
		const newRow = await page.getByLabel("Name for New item").boundingBox();
		const nextRow = await page.getByLabel("Name for Orange Chicken").boundingBox();
		const controlBox = await controls.boundingBox();
		expect(controlBox!.y).toBeGreaterThan(newRow!.y);
		expect(controlBox!.y + controlBox!.height).toBeLessThanOrEqual(nextRow!.y);
		const before = await controls.getByRole("button", { name: "Add" }).boundingBox();
		await scroller.evaluate((element) => {
			element.scrollLeft = element.scrollWidth;
		});
		const after = await controls.getByRole("button", { name: "Add" }).boundingBox();
		expect(after?.x).toBe(before?.x);
		await expect(controls.getByRole("button", { name: "Cancel" })).toBeVisible();
	});

	test("switches to the table and adds an item inline", async ({ page }) => {
		await page.getByRole("button", { name: "Table view" }).click();
		await expect(page.getByRole("button", { name: "Table view" })).toHaveAttribute(
			"aria-pressed",
			"true"
		);
		await page.getByRole("button", { name: "Add an item" }).click();
		const controls = page.getByRole("group", { name: "Editing new item" });
		await controls.getByRole("button", { name: "Add" }).click();
		await expect(page.getByRole("alert")).toHaveText("Enter an item name.");
		await page.getByLabel("Name for New item").fill("Table Oats");
		await page.getByLabel("Notes for New item").fill("Rolled oats");
		await page.getByRole("button", { name: "Edit shares for New item" }).click();
		await expect(
			page.getByRole("dialog", { name: "Members and shares" }).locator(".overflow-y-auto")
		).toHaveCSS("overscroll-behavior-x", "contain");
		const shareCount = page.getByLabel(`Shares for ${users.marilyn.name} on New item`);
		await expect(shareCount).toBeDisabled();
		const before = await shareCount.boundingBox();
		await page.getByLabel(users.marilyn.name, { exact: true }).check();
		expect((await shareCount.boundingBox())?.width).toBe(before?.width);
		await page.keyboard.press("Escape");
		await page.getByLabel("Quantity for New item").fill("2 bags");
		await controls.getByRole("button", { name: "Add" }).click();
		await expect(page.getByLabel("Name for Table Oats")).toBeVisible();
		await page.getByLabel("Notes for Table Oats").click();
		await expect(page.getByLabel("Notes for Table Oats")).toHaveValue("Rolled oats");
		const patch = page.waitForResponse(
			(response) => response.request().method() === "PATCH" && response.url().includes("/items/")
		);
		await page.getByLabel("Quantity for Table Oats").fill("4 bags");
		await page.getByLabel("Notes for Table Oats").click();
		expect((await patch).request().postDataJSON()).toEqual({ quantity: "4 bags" });
		await expect(page.getByRole("button", { name: "Save", exact: true })).toHaveCount(0);
		await expect(page.getByRole("button", { name: "Cancel", exact: true })).toHaveCount(0);
		await page.reload();
		await page.getByRole("button", { name: "Table view" }).click();
		await expect(page.getByLabel("Quantity for Table Oats")).toHaveValue("4 bags");
		await page.getByRole("button", { name: "List view" }).click();
		await expect(page.getByRole("button", { name: "Edit Table Oats" })).toContainText("4 bags");
	});

	test("sheet keyboard saves a new item and keeps tab within an existing row", async ({ page }) => {
		await page.getByRole("button", { name: "Table view" }).click();
		await page.getByRole("button", { name: "Add an item" }).click();
		const name = page.getByLabel("Name for New item");
		await name.fill("Keyboard oats");
		await name.press("Tab");
		await expect(page.getByLabel("Quantity for New item")).toBeFocused();
		await page.getByLabel("Quantity for New item").press("Enter");
		const savedName = page.getByLabel("Name for Keyboard oats");
		await expect(savedName).toBeVisible();
		await expect(page.getByRole("group", { name: "Editing new item" })).toHaveCount(0);
		await savedName.fill("Keyboard rice");
		await savedName.press("Enter");
		await expect(savedName).not.toBeFocused();
		const shares = page.getByRole("button", { name: "Edit shares for Keyboard rice" });
		await expect(shares).toBeVisible();
		await shares.focus();
		await page.keyboard.press("Tab");
		await expect(page.getByRole("button", { name: "Delete Keyboard rice" })).toBeFocused();
		await page.keyboard.press("Tab");
		await expect(page.getByLabel("Name for Keyboard rice")).toBeFocused();
	});

	test("retries a new table item's shares without creating a duplicate", async ({ page }) => {
		let attempts = 0;
		const patches: unknown[] = [];
		page.on("request", (request) => {
			if (request.method() === "PATCH" && request.url().includes("/items/")) {
				patches.push(request.postDataJSON());
			}
		});
		await page.route("**/api/groups/*/items/*/shares", async (route) => {
			if (route.request().method() === "PUT" && ++attempts <= 2) {
				await route.fulfill({ status: 500, json: { message: "Share save failed" } });
			} else {
				await route.continue();
			}
		});
		await page.getByRole("button", { name: "Table view" }).click();
		await page.getByRole("button", { name: "Add an item" }).click();
		await page.getByLabel("Name for New item").fill("Retry item");
		await page
			.getByRole("group", { name: "Editing new item" })
			.getByRole("button", { name: "Add" })
			.click();
		await expect(page.getByRole("alert")).toHaveText("Share save failed");
		const failedAgain = page.waitForResponse(
			(response) => response.request().method() === "PUT" && response.url().endsWith("/shares")
		);
		await page
			.getByRole("group", { name: "Editing new item" })
			.getByRole("button", { name: "Add" })
			.click();
		await failedAgain;
		await expect(page.getByRole("alert")).toHaveText("Share save failed");
		expect(patches).toEqual([]);
		await page.getByLabel("Quantity for New item").fill("2 bags");
		await page
			.getByRole("group", { name: "Editing new item" })
			.getByRole("button", { name: "Add" })
			.click();
		await expect(page.getByLabel("Name for Retry item")).toHaveCount(1);
		expect(patches).toEqual([{ quantity: "2 bags" }]);
		await page.reload();
		await expect(page.getByLabel("Name for Retry item")).toHaveCount(1);
	});

	test("keeps the member picker visible and adds members in the inline editor", async ({
		page
	}) => {
		await page.getByRole("button", { name: "Add an item" }).click();
		const picker = page.getByRole("group", { name: "Add a group member" });
		await expect(picker).toHaveCSS("overscroll-behavior-x", "contain");
		await expect(picker.getByRole("button", { name: `Add ${users.marilyn.name}` })).toBeVisible();
		await page.getByRole("textbox", { name: "Name", exact: true }).click();
		await expect(picker).toBeVisible();
		await picker.getByRole("button", { name: `Add ${users.marilyn.name}` }).click();
		await expect(page.getByLabel(`Shares for ${users.marilyn.name}`)).toHaveValue("1");
	});

	test("redirects old editor links to the relevant list", async ({ page }) => {
		const group = `/groups/${apartment4B.id}`;
		for (const path of [`${group}/new-item`, `${group}/items/item000000000001/edit`]) {
			await page.goto(path);
			await expect(page).toHaveURL(`${group}/list`);
		}
		for (const path of [
			`${group}/trips/trip000000000002/new-item`,
			`${group}/trips/trip000000000002/items/item000000000001/edit`
		]) {
			await page.goto(path);
			await expect(page).toHaveURL(`${group}/trips/trip000000000002`);
		}
		await page.goto(`${group}/new-trip`);
		await expect(page).toHaveURL(`${group}/trips`);
		await page.goto("/groups/new-group");
		await expect(page).toHaveURL("/groups/");
	});

	test("saves an item with no members and keeps it unshared when edited", async ({ page }) => {
		await page.getByRole("button", { name: "Add an item" }).click();
		await page.getByRole("textbox", { name: "Name", exact: true }).fill("Paper Towels");
		await page.getByRole("button", { name: "Add", exact: true }).click();
		await page.getByRole("button", { name: "Edit Paper Towels" }).click();
		await expect(page.getByText("No one is sharing this item yet.")).toBeVisible();
		await page.reload();
		await page.getByRole("button", { name: "Table view" }).click();
		await page.getByRole("button", { name: "Edit shares for Paper Towels" }).click();
		await expect(page.getByRole("checkbox", { name: users.marilyn.name })).not.toBeChecked();
		await page.keyboard.press("Escape");
		await expect(page.getByLabel("Name for Paper Towels")).toBeVisible();
	});

	test("keeps trip status badges consistent and within a phone viewport", async ({ page }) => {
		await page.setViewportSize({ width: 320, height: 700 });
		const groupResponse = await page.request.post(`${API_BASE}/api/groups`, {
			data: { name: "Trip badge layout group" }
		});
		expect(groupResponse.ok()).toBeTruthy();
		const group = await groupResponse.json();
		const base = `${API_BASE}/api/groups/${group.id}`;
		const completed = await page.request.post(`${base}/trips`, {
			data: { name: "Complete trip", paidById: users.jake.id }
		});
		expect(completed.ok()).toBeTruthy();
		const tripResponse = await page.request.post(`${base}/trips`, {
			data: { name: "Many incomplete" }
		});
		expect(tripResponse.ok()).toBeTruthy();
		const trip = await tripResponse.json();
		for (let index = 0; index < 9; index++) {
			const response = await page.request.post(`${base}/items`, {
				data: {
					name: `Incomplete ${index}`,
					tripId: trip.id,
					quantity: null,
					price: null,
					notes: null
				}
			});
			expect(response.ok()).toBeTruthy();
		}
		await page.goto(`/groups/${group.id}/trips`);
		await expect(page.getByRole("link", { name: "View Many incomplete" })).toContainText(
			"9 missing prices or shares"
		);
		const tenth = await page.request.post(`${base}/items`, {
			data: { name: "Incomplete 9", tripId: trip.id, quantity: null, price: null, notes: null }
		});
		expect(tenth.ok()).toBeTruthy();
		await page.reload();
		await expect(page.getByRole("link", { name: "View Many incomplete" })).toContainText(
			"9+ missing prices or shares"
		);
		await expect(
			page.getByRole("link", { name: "View Many incomplete" })
		).toHaveAccessibleDescription("9+ missing prices or shares");
		await expect(
			page.getByRole("link", { name: "View Complete trip" })
		).toHaveAccessibleDescription("Prices and shares entered");
		await page.getByRole("button", { name: "Create a trip" }).click();
		await page.getByRole("textbox", { name: "Trip name", exact: true }).fill("Phone layout trip");
		await page.getByRole("button", { name: "Add", exact: true }).click();
		const statuses = page.getByRole("region", { name: "Group trips" }).locator("a > span");
		await expect(
			page.getByRole("link", { name: "View Phone layout trip" })
		).toHaveAccessibleDescription("Missing payer");
		await expect(statuses).toHaveCount(3);
		const boxes = await statuses.evaluateAll((elements) =>
			elements.map((element) => {
				const rect = element.getBoundingClientRect();
				return {
					width: rect.width,
					height: rect.height,
					left: rect.left,
					right: rect.right,
					scrollWidth: element.scrollWidth,
					clientWidth: element.clientWidth
				};
			})
		);
		for (const box of boxes) {
			expect(box.width).toBe(boxes[0].width);
			expect(box.height).toBe(boxes[0].height);
			expect(box.left).toBeGreaterThanOrEqual(0);
			expect(box.right).toBeLessThanOrEqual(320);
			expect(box.scrollWidth).toBeLessThanOrEqual(box.clientWidth);
		}
		expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
			320
		);
		expect((await page.request.delete(base)).ok()).toBeTruthy();
	});

	test("allows table view on an empty trip", async ({ page }) => {
		await page.getByRole("link", { name: "Trips", exact: true }).click();
		await page.getByRole("button", { name: "Create a trip" }).click();
		await page.getByRole("textbox", { name: "Trip name", exact: true }).fill("Empty Test Trip");
		await page.getByRole("button", { name: "Add", exact: true }).click();
		await page.getByRole("link", { name: /Empty Test Trip/ }).click();
		await page.getByRole("button", { name: "Table view" }).click();
		await page.getByRole("button", { name: "Add an item" }).click();
		await page.getByLabel("Name for New item").fill("Unshared trip item");
		await page.getByLabel("Price for New item").fill("5");
		await page
			.getByRole("group", { name: "Editing new item" })
			.getByRole("button", { name: "Add" })
			.click();
		await expect(page.getByLabel("Name for Unshared trip item")).toBeVisible();
		await page.getByLabel("Paid by").selectOption(users.jake.id);
		await expect(page.getByLabel("Paid by")).toBeEnabled();
		await page.getByRole("link", { name: "Balances", exact: true }).click();
		await expect(page.getByRole("heading", { name: "Who owes who" })).toBeVisible();
		await page.getByRole("link", { name: "Trips", exact: true }).click();
		await expect(page.getByRole("link", { name: /Empty Test Trip/ })).toContainText(
			"1 missing prices or shares"
		);
		await page.getByRole("link", { name: /Empty Test Trip/ }).click();
		await page.getByRole("button", { name: "Table view" }).click();
		await page.getByRole("button", { name: "Edit shares for Unshared trip item" }).click();
		await page.getByRole("checkbox", { name: users.marilyn.name }).check();
		const sharesSaved = page.waitForResponse(
			(response) => response.request().method() === "PUT" && response.url().endsWith("/shares")
		);
		await page.keyboard.press("Escape");
		await sharesSaved;
		await page.getByRole("link", { name: "Trips", exact: true }).click();
		await expect(page.getByRole("link", { name: /Empty Test Trip/ })).toContainText(
			"Prices and shares entered"
		);
	});

	test("keeps the add button floating in the same place above the tabs", async ({ page }) => {
		// A new group, so filling its list doesn't change the seeded data the other tests use
		const groupResponse = await page.request.post(`${API_BASE}/api/groups`, {
			data: { name: "Floating button group" }
		});
		expect(groupResponse.ok()).toBeTruthy();
		const group = await groupResponse.json();
		await page.setViewportSize({ width: 390, height: 844 });
		await page.goto(`/groups/${group.id}/list`);
		await expect(page.getByText("No items yet")).toBeVisible();

		const addButton = page.getByRole("button", { name: "Add an item" });
		const tabs = page.getByRole("navigation", { name: "Group sections" });
		const emptyBox = (await addButton.boundingBox())!;
		// Within a pixel, the browser rounds the scroll position
		const expectSamePlace = async () => {
			const box = (await addButton.boundingBox())!;
			expect(Math.abs(box.x - emptyBox.x)).toBeLessThanOrEqual(1);
			expect(Math.abs(box.y - emptyBox.y)).toBeLessThanOrEqual(1);
		};
		expect(emptyBox.y + emptyBox.height).toBeLessThanOrEqual((await tabs.boundingBox())!.y);

		for (let i = 1; i <= 30; i++) {
			const res = await page.request.post(`${API_BASE}/api/groups/${group.id}/items`, {
				data: { name: `Floating ${i}`, quantity: null, notes: null, price: null, tripId: null }
			});
			expect(res.ok()).toBeTruthy();
		}
		await page.reload();
		const lastItem = page.getByRole("button", { name: /^Edit Floating \d+$/ }).last();
		await expect(lastItem).toBeAttached();

		// Same place on screen with a long list, before and after scrolling to the end
		await expectSamePlace();
		await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
		await expect(lastItem).toBeInViewport();
		await expectSamePlace();
		// The last item is never hidden behind the button
		const lastBox = (await lastItem.boundingBox())!;
		expect(lastBox.y + lastBox.height).toBeLessThanOrEqual(emptyBox.y);
		await addButton.click();
		await expect(page.getByRole("textbox", { name: "Name", exact: true })).toBeVisible();

		// On a wide screen it lines up with the right edge of the page content, not the window
		await page.getByRole("button", { name: "Cancel", exact: true }).click();
		await page.setViewportSize({ width: 1440, height: 900 });
		const buttonBox = (await addButton.boundingBox())!;
		const listBox = (await page
			.getByRole("region", { name: "Group shopping list" })
			.boundingBox())!;
		expect(buttonBox.x + buttonBox.width).toBeCloseTo(listBox.x + listBox.width, 0);
	});
});

import { test, expect, users, apartment4B } from "./fixtures.ts";

// User story (#22): As a roommate, I want to specify which roommates are sharing a grocery item
// so that people are only charged for items they use.
test.describe("group shopping list", () => {
	test.beforeEach(async ({ page, signInAs }) => {
		await signInAs(users.jake.id);
		await page.goto(`/groups/${apartment4B.id}/list`);
		await expect(page.getByRole("button", { name: "Edit Orange Chicken" })).toBeVisible();
	});

	test("shows quantity on the shopping list and price on a trip", async ({ page }) => {
		await expect(page.getByRole("columnheader", { name: "Quantity" })).toBeVisible();
		await expect(page.getByRole("columnheader", { name: "Price" })).toHaveCount(0);
		await page.getByRole("link", { name: "Trips", exact: true }).click();
		await page.getByRole("region", { name: "Group trips" }).getByRole("link").first().click();
		await expect(page.getByRole("columnheader", { name: "Price" })).toBeVisible();
		await expect(page.getByRole("columnheader", { name: "Quantity" })).toHaveCount(0);
		await page.getByRole("button", { name: "Add an item" }).click();
		await expect(page.getByRole("textbox", { name: "Quantity", exact: true })).toBeVisible();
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
		const before = await controls.getByRole("button", { name: "Save" }).boundingBox();
		await scroller.evaluate((element) => {
			element.scrollLeft = element.scrollWidth;
		});
		const after = await controls.getByRole("button", { name: "Save" }).boundingBox();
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
		await controls.getByRole("button", { name: "Save" }).click();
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
		await controls.getByRole("button", { name: "Save" }).click();
		await expect(page.getByLabel("Name for Table Oats")).toBeVisible();
		await page.getByLabel("Notes for Table Oats").click();
		await expect(page.getByLabel("Notes for Table Oats")).toHaveValue("Rolled oats");
		await page.getByLabel("Quantity for Table Oats").fill("3 bags");
		await page
			.getByRole("group", { name: "Editing Table Oats" })
			.getByRole("button", { name: "Cancel" })
			.click();
		await page.getByLabel("Quantity for Table Oats").click();
		await expect(page.getByLabel("Quantity for Table Oats")).toBeFocused();
		await expect(page.getByLabel("Quantity for Table Oats")).toHaveValue("2 bags");
		await page.getByLabel("Quantity for Table Oats").fill("4 bags");
		await page
			.getByRole("group", { name: "Editing Table Oats" })
			.getByRole("button", { name: "Save" })
			.click();
		await expect(page.getByRole("group", { name: "Editing Table Oats" })).toHaveCount(0);
		await page.reload();
		await page.getByRole("button", { name: "Table view" }).click();
		await page.getByLabel("Quantity for Table Oats").click();
		await expect(page.getByLabel("Quantity for Table Oats")).toHaveValue("4 bags");
		await page
			.getByRole("group", { name: "Editing Table Oats" })
			.getByRole("button", { name: "Cancel" })
			.click();
		await page.getByRole("button", { name: "List view" }).click();
		await expect(page.getByRole("button", { name: "Edit Table Oats" })).toContainText("4 bags");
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
		await page
			.getByRole("group", { name: "Editing Paper Towels" })
			.getByRole("button", { name: "Save" })
			.click();
		await expect(page.getByLabel("Name for Paper Towels")).toBeVisible();
	});

	test("allows table view on an empty trip", async ({ page }) => {
		await page.getByRole("link", { name: "Trips", exact: true }).click();
		await page.getByRole("button", { name: "Create a trip" }).click();
		await page.getByRole("textbox", { name: "Trip name" }).fill("Empty Test Trip");
		await page.getByRole("button", { name: "Add", exact: true }).click();
		await page.getByRole("link", { name: /Empty Test Trip/ }).click();
		await page.getByRole("button", { name: "Table view" }).click();
		await page.getByRole("button", { name: "Add an item" }).click();
		await page.getByLabel("Name for New item").fill("Unshared trip item");
		await page.getByLabel("Price for New item").fill("5");
		await page
			.getByRole("group", { name: "Editing new item" })
			.getByRole("button", { name: "Save" })
			.click();
		await expect(page.getByLabel("Name for Unshared trip item")).toBeVisible();
		await page.getByLabel("Paid by").selectOption(users.jake.id);
		await expect(page.getByLabel("Paid by")).toBeEnabled();
		await page.getByRole("link", { name: "Balances", exact: true }).click();
		await expect(
			page.getByText(
				"Some items on paid trips are missing a price or members and aren’t included in balances."
			)
		).toBeVisible();
		await page.getByRole("link", { name: "Trips", exact: true }).click();
		await expect(page.getByRole("link", { name: /Empty Test Trip/ })).toContainText("1 pending");
		await page.getByRole("link", { name: /Empty Test Trip/ }).click();
		await page.getByRole("button", { name: "Table view" }).click();
		await page.getByRole("button", { name: "Edit shares for Unshared trip item" }).click();
		await page.getByRole("checkbox", { name: users.marilyn.name }).check();
		await page.keyboard.press("Escape");
		await page
			.getByRole("group", { name: "Editing Unshared trip item" })
			.getByRole("button", { name: "Save" })
			.click();
		await expect(page.getByRole("group", { name: "Editing Unshared trip item" })).toHaveCount(0);
		await page.getByRole("link", { name: "Trips", exact: true }).click();
		await expect(page.getByRole("link", { name: /Empty Test Trip/ })).toContainText("All priced");
	});
});

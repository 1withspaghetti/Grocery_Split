import { test, expect, users, apartment4B } from "./fixtures.ts";

test.beforeEach(async ({ signInAs }) => {
	await signInAs(users.jake.id);
});

test("group drafts guard outside clicks and allow joining", async ({ page }) => {
	await page.goto("/groups/");
	await page.getByRole("button", { name: "Create a group", exact: true }).click();
	await page
		.getByRole("group", { name: "Group action" })
		.getByRole("button", { name: "Create group" })
		.click();
	const name = page.getByLabel("Group name");
	await name.fill("Draft");
	await page.getByRole("link", { name: /Apartment 4B/ }).click();
	await expect(name).toHaveValue("Draft");
	await expect(page.getByRole("button", { name: "Cancel" })).toHaveAttribute(
		"data-editor-highlight",
		""
	);
	await name.fill("");
	await page.getByRole("button", { name: "Join group", exact: true }).click();
	await page.getByLabel("Invite code").fill("testcode");
	await page.getByRole("button", { name: "Join group", exact: true }).last().click();
	await expect(page.getByRole("alert")).toHaveText("This invite code is invalid or has expired.");
	await expect(page).toHaveURL(/\/groups\/$/);
});

test("trip drafts protect the form and clean clicks only dismiss", async ({ page }) => {
	await page.goto(`/groups/${apartment4B.id}/trips`);
	await page.getByRole("button", { name: "Create a trip" }).click();
	const name = page.getByRole("textbox", { name: "Trip name", exact: true });
	await name.fill("Draft trip");
	await page.getByRole("link", { name: "List", exact: true }).click();
	await expect(name).toHaveValue("Draft trip");
	await expect(page.getByRole("button", { name: "Cancel" })).toHaveAttribute(
		"data-editor-highlight",
		""
	);
	await name.fill("");
	await page.getByRole("link", { name: "List", exact: true }).click();
	await expect(name).toHaveCount(0);
	await expect(page).toHaveURL(/\/trips$/);
});

test("browser back leaves a dirty draft and unloads still request a warning", async ({ page }) => {
	await page.goto("/groups/");
	await page.getByRole("link", { name: /Apartment 4B/ }).click();
	await page.getByRole("button", { name: "Add an item" }).click();
	const name = page.getByLabel("Name", { exact: true });
	await name.fill("Draft item");
	const unloadBlocked = await page.evaluate(() => {
		const event = new Event("beforeunload", { cancelable: true });
		return !window.dispatchEvent(event);
	});
	expect(unloadBlocked).toBe(true);
	await page.getByRole("button", { name: "Add", exact: true }).focus();
	await page.keyboard.press("Tab");
	await expect(name).toBeFocused();
	await page.goBack();
	await expect(page).toHaveURL(/\/groups\/$/);
	await expect(name).toHaveCount(0);
});

test("item fields and share controls are disabled while saving and recover on failure", async ({
	page
}) => {
	let release!: () => void;
	const held = new Promise<void>((resolve) => {
		release = resolve;
	});
	await page.route("**/api/groups/*/items", async (route) => {
		if (route.request().method() !== "POST") return route.continue();
		await held;
		await route.fulfill({
			status: 500,
			contentType: "application/json",
			body: JSON.stringify({ message: "Save failed" })
		});
	});
	await page.goto(`/groups/${apartment4B.id}/list`);
	await page.getByRole("button", { name: "Add an item" }).click();
	const name = page.getByLabel("Name", { exact: true });
	await name.fill("Pending item");
	await page.getByRole("button", { name: `Add ${users.marilyn.name}` }).click();
	await page.getByRole("button", { name: "Add", exact: true }).click();
	for (const field of [
		name,
		page.getByLabel("Quantity", { exact: true }),
		page.getByLabel("Price", { exact: true }),
		page.getByLabel("Notes", { exact: true }),
		page.getByLabel("Trip", { exact: true }),
		page.getByLabel(`Shares for ${users.marilyn.name}`),
		page.getByRole("button", { name: `Remove ${users.marilyn.name}` }),
		page.getByRole("button", { name: `Add ${users.jake.name}` })
	]) {
		await expect(field).toBeDisabled();
	}
	release();
	await expect(page.getByRole("alert")).toBeVisible();
	await expect(name).toBeEnabled();
	await expect(name).toHaveValue("Pending item");
	await expect(page.getByLabel(`Shares for ${users.marilyn.name}`)).toBeEnabled();
});

test("trip name is disabled while saving and recovers on failure", async ({ page }) => {
	let release!: () => void;
	const held = new Promise<void>((resolve) => {
		release = resolve;
	});
	await page.route("**/api/groups/*/trips", async (route) => {
		if (route.request().method() !== "POST") return route.continue();
		await held;
		await route.fulfill({
			status: 500,
			contentType: "application/json",
			body: JSON.stringify({ message: "Save failed" })
		});
	});
	await page.goto(`/groups/${apartment4B.id}/trips`);
	await page.getByRole("button", { name: "Create a trip" }).click();
	const name = page.getByRole("textbox", { name: "Trip name", exact: true });
	await name.fill("Pending trip");
	await page.getByRole("button", { name: "Add", exact: true }).click();
	await expect(name).toBeDisabled();
	release();
	await expect(page.getByRole("alert")).toBeVisible();
	await expect(name).toBeEnabled();
	await expect(name).toHaveValue("Pending trip");
});

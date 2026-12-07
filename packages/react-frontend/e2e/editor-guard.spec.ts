import { test, expect, users, apartment4B } from "./fixtures.ts";
import { API_BASE } from "../playwright.config.ts";

test.beforeEach(async ({ signInAs }) => {
	await signInAs(users.jake.id);
});

test("ownership selection resets when leaving the form and transfers explicitly", async ({
	page,
	signInAs
}) => {
	const group = await (
		await page.request.post(`${API_BASE}/api/groups`, { data: { name: "Ownership test" } })
	).json();
	const base = `${API_BASE}/api/groups/${group.id}`;
	const { code } = await (await page.request.post(`${base}/invites`)).json();
	await signInAs(users.marilyn.id);
	expect((await page.request.post(`${API_BASE}/api/invites/${code}`)).ok()).toBeTruthy();
	await signInAs(users.jake.id);
	await page.goto(`/groups/${group.id}/settings`);
	const member = page.getByRole("radio", { name: users.marilyn.name });
	const transfer = page.getByRole("button", { name: "Transfer ownership" });
	await page.getByText(users.marilyn.name, { exact: true }).click();
	await page.getByRole("heading", { name: "Invite members" }).click();
	await expect(member).not.toBeChecked();
	await expect(transfer).toBeDisabled();
	await page.getByText(users.marilyn.name, { exact: true }).click();
	await transfer.click();
	await expect(page.getByText("Ownership transferred.")).toBeVisible();
	const updated = await (await page.request.get(base)).json();
	expect(updated.ownerId).toBe(users.marilyn.id);
});

test("payment forms dismiss clean drafts and guard changes", async ({ page }) => {
	const base = `${API_BASE}/api/groups/${apartment4B.id}`;
	const response = await page.request.post(`${base}/transactions`, {
		data: { fromId: users.marilyn.id, toId: users.jake.id, amount: 17, note: null }
	});
	expect(response.ok()).toBeTruthy();
	await page.goto(`/groups/${apartment4B.id}/balances`);
	const outside = page.getByRole("link", { name: "List", exact: true });
	await page.getByRole("button", { name: "Add a payment" }).click();
	const add = page.getByRole("form", { name: "Add a payment" });
	await outside.click();
	await expect(add).toHaveCount(0);
	await page.getByRole("button", { name: "Add a payment" }).click();
	await add.getByRole("radio", { name: `Sender: ${users.jake.name}` }).check({ force: true });
	await outside.click();
	await expect(add).toBeVisible();
	await expect(add.getByRole("button", { name: "Cancel" })).toHaveAttribute(
		"data-editor-highlight",
		""
	);
	await add.getByRole("button", { name: "Cancel" }).click();
	const logButton = page.getByRole("button", { name: /Mark as paid to/ }).first();
	await logButton.click();
	const log = page.getByRole("form", { name: /Log a payment to/ });
	await outside.click();
	await expect(log).toHaveCount(0);
	await logButton.click();
	await log.getByLabel("Note (optional)").fill("Draft");
	await outside.click();
	await expect(log).toBeVisible();
	await log.getByRole("button", { name: "Cancel" }).click();
	await page
		.getByRole("button", { name: /Edit payment from Marilyn to Jake/ })
		.first()
		.click();
	const edit = page.getByRole("form", { name: "Edit payment" });
	await edit.getByLabel("Note (optional)").fill("Draft");
	await outside.click();
	await expect(edit).toBeVisible();
	await edit.getByRole("button", { name: "Delete" }).click();
	await expect(page.getByRole("dialog", { name: "Delete payment?" })).toBeVisible();
	await page
		.getByRole("dialog", { name: "Delete payment?" })
		.getByRole("button", { name: "Cancel" })
		.click();
	await edit.getByRole("button", { name: "Cancel" }).click();
});

test("group name resets when leaving the rename form and still saves explicitly", async ({
	page
}) => {
	await page.goto(`/groups/${apartment4B.id}/settings`);
	const name = page.getByLabel("Group name");
	const original = await name.inputValue();
	await name.fill("Unsaved name");
	await page.getByRole("heading", { name: "Invite members" }).click();
	await expect(name).toHaveValue(original);
	await name.fill("Saved name");
	await page.getByRole("button", { name: "Save name" }).click();
	await expect(page.getByRole("status").filter({ hasText: "Group name saved." })).toBeVisible();
	await expect(name).toHaveValue("Saved name");
	await name.fill(original);
	await page.getByRole("button", { name: "Save name" }).click();
	await expect(name).toHaveValue(original);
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

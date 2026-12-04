import { test, expect, users, apartment4B } from "./fixtures.ts";

test("creates, edits, and confirms deletion of a trip", async ({ page, signInAs }) => {
	await signInAs(users.jake.id);
	await page.goto(`/groups/${apartment4B.id}/trips`);
	await page.getByRole("button", { name: "Create a trip" }).click();
	await page.getByLabel("Trip name", { exact: true }).fill("Trip to edit");
	await page.getByRole("button", { name: "Add", exact: true }).click();
	await expect(page.getByRole("textbox", { name: "Trip name for Trip to edit" })).toBeVisible();
	const name = page.getByRole("textbox", { name: "Trip name for Trip to edit" });
	const card = name.locator('xpath=ancestor::*[@data-slot="card"]');
	const height = await card.evaluate((element) => element.getBoundingClientRect().height);
	await name.focus();
	expect(await card.evaluate((element) => element.getBoundingClientRect().height)).toBe(height);
	await name.fill("Renamed trip");
	await name.press("Enter");
	await expect(page.getByRole("textbox", { name: "Trip name for Renamed trip" })).toBeVisible();
	await page.reload();
	await expect(page.getByRole("textbox", { name: "Trip name for Renamed trip" })).toBeVisible();
	await page.getByRole("button", { name: "Delete Renamed trip" }).click();
	const confirmation = page.getByRole("dialog", { name: "Delete Renamed trip?" });
	await expect(confirmation).toContainText("items will return");
	await confirmation.getByRole("button", { name: "Cancel" }).click();
	await expect(confirmation).toBeHidden();
	await page.getByRole("button", { name: "Delete Renamed trip" }).click();
	await confirmation.getByRole("button", { name: "Delete trip" }).click();
	await expect(page.getByRole("textbox", { name: "Trip name for Renamed trip" })).toHaveCount(0);
	await page.reload();
	await expect(page.getByRole("textbox", { name: "Trip name for Renamed trip" })).toHaveCount(0);
});

test("restores the saved trip name after an invalid or failed edit", async ({ page, signInAs }) => {
	await signInAs(users.jake.id);
	await page.goto(`/groups/${apartment4B.id}/trips`);
	await page.route("**/api/groups/*/trips/*", async (route) => {
		if (route.request().method() !== "PATCH") return route.continue();
		await route.fulfill({
			status: 500,
			contentType: "application/json",
			body: '{"message":"Save failed"}'
		});
	});
	const name = page.getByRole("textbox", { name: "Trip name for Costco" });
	await name.fill("");
	await name.press("Enter");
	await expect(name).toHaveValue("Costco");
	await name.fill("Failed rename");
	await name.press("Enter");
	await expect(name).toHaveValue("Costco");
	await expect(page.getByRole("alert")).toHaveCount(0);
});

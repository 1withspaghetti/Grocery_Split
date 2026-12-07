import { test, expect, users, apartment4B } from "./fixtures.ts";
import { API_BASE } from "../playwright.config.ts";

// User story (#16): As a roommate, I want to create a household group so that I can manage
// grocery purchases with the people I live with.
test.describe("my groups", () => {
	test("sends a signed out visitor to the sign in page with redirect query", async ({ page }) => {
		await page.goto("/groups");

		await expect(page).toHaveURL("/?to=%2Fgroups");
		await expect(page.getByRole("button", { name: "Sign in with Google" })).toBeVisible();
	});

	test("shows the Grocery Split logo on the sign in page", async ({ page }) => {
		await page.goto("/");

		const logo = page.getByRole("img", { name: "Grocery Split logo" });
		await expect(logo).toBeVisible();
		// The image actually loaded (not a broken image icon)
		expect(await logo.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
	});

	test("sends a signed out invite recipient to sign in and preserves the code", async ({
		page,
		signInAs
	}) => {
		await page.goto("/invite/AAAAAA");
		await expect(page).toHaveURL("/?to=%2Fgroups%3Finvite%3DAAAAAA");
		await expect(page.getByRole("button", { name: "Sign in with Google" })).toBeVisible();
		await signInAs(users.jake.id);
		await page.goto("/groups?invite=AAAAAA");
		await expect(page.getByRole("textbox", { name: "Invite code" })).toHaveValue("AAAAAA");
	});

	test("shows a signed in user only the groups they belong to", async ({ page, signInAs }) => {
		await signInAs(users.jake.id);
		await page.goto("/groups");

		const groups = page.getByRole("region", { name: "Your groups" });
		await expect(page.getByRole("heading", { name: "My Groups" })).toBeVisible();
		await expect(groups.getByRole("heading", { name: apartment4B.name })).toBeVisible();
		// Jake isn't a member of "Bunch of Friends"
		await expect(groups.getByRole("heading", { name: "Bunch of Friends" })).toHaveCount(0);
	});

	test("switches between creating and joining a group", async ({ page, signInAs }) => {
		await signInAs(users.jake.id);
		await page.goto("/groups");
		await page.getByRole("button", { name: "Create a group" }).click();

		const choices = page.getByRole("group", { name: "Group action" });
		await expect(choices.getByRole("button", { name: "Join group" })).toHaveAttribute(
			"aria-pressed",
			"true"
		);
		await expect(page.getByRole("textbox", { name: "Invite code" })).toBeVisible();
		await expect(page.getByRole("textbox", { name: "Group name" })).toHaveCount(0);
		await choices.getByRole("button", { name: "Create group" }).click();
		await expect(page.getByRole("textbox", { name: "Group name" })).toBeVisible();
		await choices.getByRole("button", { name: "Join group" }).click();
		await expect(page.getByRole("textbox", { name: "Invite code" })).toBeVisible();
		await page.getByRole("button", { name: "Cancel" }).click();
		await expect(choices).toHaveCount(0);
	});

	test("creates a group that is still there after a refresh", async ({ page, signInAs }) => {
		await signInAs(users.marilyn.id);
		await page.goto("/groups");

		await page.getByRole("button", { name: "Create a group" }).click();
		await page
			.getByRole("group", { name: "Group action" })
			.getByRole("button", { name: "Create group" })
			.click();
		await page.getByRole("textbox", { name: "Group name" }).fill("Dorm Room 12");
		await page.locator("form").getByRole("button", { name: "Create group", exact: true }).click();

		const groups = page.getByRole("region", { name: "Your groups" });
		await expect(groups.getByRole("heading", { name: "Dorm Room 12" })).toBeVisible();
		// The form closes once the group is saved
		await expect(page.getByRole("textbox", { name: "Group name" })).toHaveCount(0);

		// Reloading fetches the list from the API again, so this proves it was saved to the database
		await page.reload();
		await expect(groups.getByRole("heading", { name: "Dorm Room 12" })).toBeVisible();
	});
	test("confirms group deletion and returns to the groups list", async ({ page, signInAs }) => {
		await signInAs(users.jake.id);
		await page.goto("/groups");
		await page.getByRole("button", { name: "Create a group" }).click();
		await page
			.getByRole("group", { name: "Group action" })
			.getByRole("button", { name: "Create group" })
			.click();
		await page.getByRole("textbox", { name: "Group name" }).fill("Group to delete");
		await page.locator("form").getByRole("button", { name: "Create group", exact: true }).click();
		await page.getByRole("heading", { name: "Group to delete" }).click();
		await page.getByRole("button", { name: "Group settings" }).click();
		await expect(page.getByText("Member Management")).toBeVisible();
		await page.getByRole("button", { name: "Delete group" }).click();
		const dialog = page.getByRole("dialog");
		await expect(dialog).toContainText("cannot be undone");
		await dialog.getByRole("button", { name: "Cancel" }).click();
		await expect(dialog).toBeHidden();
		await page.getByRole("button", { name: "Delete group" }).click();
		await dialog.getByRole("button", { name: "Delete group" }).click();
		await expect(page).toHaveURL("/groups");
		await expect(page.getByRole("heading", { name: "Group to delete" })).toHaveCount(0);
		await page.reload();
		await expect(page.getByRole("heading", { name: "Group to delete" })).toHaveCount(0);
	});

	test("generates a code that survives reload and joins another user", async ({
		page,
		signInAs
	}) => {
		await signInAs(users.marilyn.id);
		const initialInviteResponse = await page.request.post(
			`${API_BASE}/api/groups/group00000000002/invites`
		);
		expect(initialInviteResponse.ok()).toBeTruthy();
		const initialInvite = await initialInviteResponse.json();
		await page.goto("/groups/group00000000002/settings");
		const codeInput = page.getByRole("textbox", { name: "Invite code" });
		await expect(codeInput).toHaveValue(initialInvite.code);
		await page.getByRole("button", { name: "Generate code" }).click();
		await expect(codeInput).not.toHaveValue(initialInvite.code);
		await expect(codeInput).toHaveValue(/^[a-zA-Z0-9]{6}$/);
		const code = await codeInput.inputValue();
		await page.reload();
		await expect(codeInput).toHaveValue(code);
		await signInAs(users.jake.id);
		await page.goto("/groups");
		await page.getByRole("button", { name: "Create a group" }).click();
		await page.getByRole("textbox", { name: "Invite code" }).fill(code);
		await page.locator("form").getByRole("button", { name: "Join group" }).click();
		await expect(page).toHaveURL(/\/groups\/group00000000002\/list/);
	});

	test("shows invalid and already joined code warnings on the form", async ({ page, signInAs }) => {
		await signInAs(users.jake.id);
		const inviteResponse = await page.request.post(
			`${API_BASE}/api/groups/${apartment4B.id}/invites`
		);
		expect(inviteResponse.ok()).toBeTruthy();
		const invite = await inviteResponse.json();
		await page.goto("/groups");
		await page.getByRole("button", { name: "Create a group" }).click();
		const form = page.locator("form");
		const input = page.getByRole("textbox", { name: "Invite code" });
		await form.getByRole("button", { name: "Join group" }).click();
		await expect(form.getByRole("alert")).toHaveText("This invite code is invalid or has expired.");
		await input.fill("bad-code");
		await form.getByRole("button", { name: "Join group" }).click();
		await expect(form.getByRole("alert")).toHaveText("This invite code is invalid or has expired.");
		await input.fill("CCCCCC");
		await form.getByRole("button", { name: "Join group" }).click();
		await expect(form.getByRole("alert")).toHaveText("This invite code is invalid or has expired.");
		await input.fill(invite.code);
		await form.getByRole("button", { name: "Join group" }).click();
		await expect(form.getByRole("alert")).toContainText("already a member");
		await expect(page).toHaveURL(/\/groups\/?$/);
	});

	test("opens shared invite links in the join form", async ({ page, signInAs }) => {
		await signInAs(users.jake.id);
		await page.goto("/invite/BBBBBB");
		await expect(page.getByRole("textbox", { name: "Invite code" })).toHaveValue("BBBBBB");
	});

	test("does not let a member delete the group", async ({ page, signInAs }) => {
		await signInAs(users.marilyn.id);
		await page.goto(`/groups/${apartment4B.id}/settings`);
		await expect(page.getByRole("button", { name: "Delete group" })).toBeDisabled();
	});
});

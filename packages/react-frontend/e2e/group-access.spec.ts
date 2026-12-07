import { test, expect, users } from "./fixtures.ts";
import { API_BASE } from "../playwright.config.ts";

for (const scenario of ["removed", "deleted"] as const) {
	test(`redirects an open group page when the group is ${scenario}`, async ({
		page,
		browser,
		request,
		signInAs
	}) => {
		await signInAs(users.jake.id);
		const ownerApi = page.request;
		const groupResponse = await ownerApi.post(`${API_BASE}/api/groups`, {
			data: { name: `Access ${scenario}` }
		});
		expect(groupResponse.ok()).toBeTruthy();
		const group = await groupResponse.json();
		const base = `${API_BASE}/api/groups/${group.id}`;
		const invite = await ownerApi.post(`${base}/invites`);
		const { code } = await invite.json();
		const memberContext = await browser.newContext();
		try {
			const login = await request.post(`${API_BASE}/api/test/login`, {
				data: { userId: users.marilyn.id }
			});
			expect(login.ok()).toBeTruthy();
			await memberContext.addCookies(await login.json());
			const memberPage = await memberContext.newPage();
			expect((await memberPage.request.post(`${API_BASE}/api/invites/${code}`)).ok()).toBeTruthy();
			await memberPage.goto(`/groups/${group.id}/${scenario === "removed" ? "list" : "settings"}`);
			await expect(
				memberPage.getByRole("heading", {
					name: scenario === "removed" ? group.name : "Group settings"
				})
			).toBeVisible();
			if (scenario === "deleted") {
				await memberPage.getByLabel("Group name").fill("Attempted edit");
			}
			const response =
				scenario === "removed"
					? await ownerApi.delete(`${base}/members/${users.marilyn.id}`)
					: await ownerApi.delete(base);
			expect(response.status()).toBe(204);
			// The server rejects writes even before the app detects the lost access.
			expect(
				(await memberPage.request.patch(base, { data: { name: "Unauthorized" } })).status()
			).toBe(404);
			if (scenario === "removed") {
				await memberPage.getByRole("link", { name: "Balances" }).click();
			} else {
				await memberPage.getByRole("button", { name: "Save name" }).click();
			}
			await expect(memberPage).toHaveURL(/\/groups\/?$/);
		} finally {
			await memberContext.close();
		}
	});
}

test("redirects inaccessible group links but keeps temporary failures on the page", async ({
	page,
	signInAs
}) => {
	await signInAs(users.jake.id);
	await page.goto("/groups/group99999999999/list");
	await expect(page).toHaveURL(/\/groups\/?$/);
	const groupResponse = await page.request.post(`${API_BASE}/api/groups`, {
		data: { name: "Temporary failure" }
	});
	const group = await groupResponse.json();
	await page.route(`${API_BASE}/api/groups/${group.id}`, (route) =>
		route.fulfill({ status: 503, body: "Unavailable" })
	);
	await page.goto(`/groups/${group.id}/list`);
	await expect(page.getByRole("heading", { name: "Could not load group" })).toBeVisible({
		timeout: 15_000
	});
	await expect(page).toHaveURL(new RegExp(`/groups/${group.id}/list$`));
});

test("a resource 404 does not redirect when the group is still accessible", async ({
	page,
	signInAs
}) => {
	await signInAs(users.jake.id);
	const group = await (
		await page.request.post(`${API_BASE}/api/groups`, { data: { name: "Still a member" } })
	).json();
	const groupUrl = `${API_BASE}/api/groups/${group.id}`;
	await page.goto(`/groups/${group.id}/settings`);
	await page.route(groupUrl, (route) =>
		route.request().method() === "PATCH"
			? route.fulfill({ status: 404, json: { message: "Not Found" } })
			: route.continue()
	);
	await page.getByLabel("Group name").fill("Other name");
	const check = page.waitForResponse(
		(response) => response.url() === groupUrl && response.request().method() === "GET"
	);
	await page.getByRole("button", { name: "Save name" }).click();
	expect((await check).ok()).toBeTruthy();
	await expect(page).toHaveURL(new RegExp(`/groups/${group.id}/settings$`));
});

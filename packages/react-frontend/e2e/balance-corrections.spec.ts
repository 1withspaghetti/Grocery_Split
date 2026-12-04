import { test, expect, users } from "./fixtures.ts";
import { API_BASE } from "../playwright.config.ts";

test("recalculates a settled purchase into a reverse debt after a price correction", async ({
	page,
	signInAs
}) => {
	await signInAs(users.jake.id);
	const api = page.request;
	const createGroup = await api.post(`${API_BASE}/api/groups`, {
		data: { name: "Correction test" }
	});
	expect(createGroup.ok()).toBeTruthy();
	const group = await createGroup.json();
	const base = `${API_BASE}/api/groups/${group.id}`;
	const invite = await api.post(`${base}/invites`);
	expect(invite.ok()).toBeTruthy();
	const { code } = await invite.json();
	await signInAs(users.marilyn.id);
	expect((await api.post(`${API_BASE}/api/invites/${code}`)).ok()).toBeTruthy();
	await signInAs(users.jake.id);
	const tripResponse = await api.post(`${base}/trips`, {
		data: { name: "Correction trip", paidById: users.jake.id }
	});
	expect(tripResponse.ok()).toBeTruthy();
	const trip = await tripResponse.json();
	const itemResponse = await api.post(`${base}/items`, {
		data: { name: "Correction item", quantity: null, notes: null, price: 10, tripId: trip.id }
	});
	expect(itemResponse.ok()).toBeTruthy();
	const item = await itemResponse.json();
	expect(
		(
			await api.put(`${base}/items/${item.id}/shares`, {
				data: [{ userId: users.marilyn.id, parts: 1 }]
			})
		).ok()
	).toBeTruthy();
	await signInAs(users.marilyn.id);
	const paymentResponse = await api.post(`${base}/transactions`, {
		data: { fromId: users.marilyn.id, toId: users.jake.id, amount: 10, note: null }
	});
	expect(paymentResponse.ok()).toBeTruthy();
	const payment = await paymentResponse.json();
	await signInAs(users.jake.id);
	expect(
		(
			await api.post(`${base}/transactions`, {
				data: { fromId: users.marilyn.id, toId: users.jake.id, amount: 1, note: null }
			})
		).status()
	).toBe(403);
	expect(
		(await api.patch(`${base}/transactions/${payment.id}`, { data: { amount: 5 } })).status()
	).toBe(403);
	expect((await api.delete(`${base}/transactions/${payment.id}`)).status()).toBe(403);

	await page.goto(`/groups/${group.id}/balances`);
	await expect(page.getByText("Everyone is settled up")).toBeVisible();
	await page.goto(`/groups/${group.id}/trips/${trip.id}`);
	await page.getByRole("button", { name: "Table view" }).click();
	const price = page.getByLabel("Price for Correction item");
	await price.fill("6");
	const saved = page.waitForResponse(
		(response) =>
			response.request().method() === "PATCH" && response.url().endsWith(`/items/${item.id}`)
	);
	await price.blur();
	expect((await saved).ok()).toBeTruthy();
	await page.getByRole("link", { name: "Balances", exact: true }).click();
	const debt = page.getByRole("list", { name: "Who owes who" });
	await expect(debt).toContainText("Jake owes Marilyn");
	await expect(debt).toContainText("$4.00");
	await expect(page.getByRole("button", { name: "Mark as paid to Marilyn" })).toBeVisible();
	await page.reload();
	await expect(page.getByRole("list", { name: "Who owes who" })).toContainText("$4.00");
	await expect(page.getByRole("button", { name: "Edit payment from Marilyn to Jake" })).toHaveCount(
		0
	);
	await expect(
		page.getByRole("button", { name: "Delete payment from Marilyn to Jake" })
	).toHaveCount(0);
	await signInAs(users.marilyn.id);
	await page.reload();
	await expect(page.getByRole("button", { name: "Mark as paid to Marilyn" })).toHaveCount(0);
	await page.getByRole("button", { name: "Edit payment from Marilyn to Jake" }).click();
	const form = page.getByRole("form", { name: "Edit payment" });
	await form.getByLabel("Amount paid").fill("8");
	await form.getByLabel("Note (optional)").fill("Corrected payment");
	await form.getByRole("button", { name: "Save payment" }).click();
	await expect(page.getByRole("list", { name: "Who owes who" })).toContainText("$2.00");
	await expect(page.getByText("Corrected payment")).toBeVisible();
	expect(
		(
			await api.patch(`${base}/transactions/${payment.id}`, { data: { fromId: users.jake.id } })
		).status()
	).toBe(403);
	await page.getByRole("button", { name: "Delete payment from Marilyn to Jake" }).click();
	await page.getByRole("button", { name: "Delete payment", exact: true }).click();
	await expect(page.getByRole("list", { name: "Who owes who" })).toContainText("Marilyn owes Jake");
	await expect(page.getByRole("list", { name: "Who owes who" })).toContainText("$6.00");
	await page.getByRole("button", { name: "Mark as paid to Jake" }).click();
	const logForm = page.getByRole("form", { name: "Log a payment to Jake" });
	await logForm.getByLabel("Amount paid").fill("7");
	await logForm.getByRole("button", { name: "Log payment" }).click();
	await expect(logForm.getByRole("alert")).toContainText("You only owe Jake $6.00");
	await logForm.getByLabel("Amount paid").fill("6");
	await logForm.getByRole("button", { name: "Log payment" }).click();
	await expect(page.getByText("Everyone is settled up")).toBeVisible();
});

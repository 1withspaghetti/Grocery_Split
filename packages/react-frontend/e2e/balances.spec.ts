import type { APIRequestContext, Page } from "@playwright/test";
import { API_BASE } from "../playwright.config.ts";
import { test, expect, users, apartment4B } from "./fixtures.ts";

// User story (#147): As a roommate, I want debts that go around in a circle to cancel out,
// so the group settles up with the fewest payments.
//
// Each test adds its own debts to Apartment 4B through the API, checks the Balances page against what
// it showed before, then deletes everything it added so other tests aren't affected.
const group = `${API_BASE}/api/groups/${apartment4B.id}`;
const names = [users.jake.name, users.marilyn.name, users.conner.name];

let api: APIRequestContext;
const created = { items: [] as string[], trips: [] as string[], transactions: new Set<string>() };

test.beforeEach(async ({ playwright }) => {
	// Jake's session for setting up and cleaning up through the API
	const login = await playwright.request.newContext();
	const res = await login.post(`${API_BASE}/api/test/login`, { data: { userId: users.jake.id } });
	const cookie = (await res.json()).map(
		(c: { name: string; value: string }) => `${c.name}=${c.value}`
	);
	api = await playwright.request.newContext({ extraHTTPHeaders: { cookie: cookie.join("; ") } });
	await login.dispose();

	const transactions = await (await api.get(`${group}/transactions`)).json();
	created.transactions = new Set(transactions.map((t: { id: string }) => t.id));
});

test.afterEach(async () => {
	for (const id of created.items) await api.delete(`${group}/items/${id}`);
	for (const id of created.trips) await api.delete(`${group}/trips/${id}`);
	// Payments logged during the test
	const transactions = await (await api.get(`${group}/transactions`)).json();
	for (const { id } of transactions as { id: string }[]) {
		if (!created.transactions.has(id)) await api.delete(`${group}/transactions/${id}`);
	}
	created.items = [];
	created.trips = [];
	await api.dispose();
});

// "debtor owes payer $amount": payer paid for a trip with one item that only the debtor shares
async function owes(debtorId: string, payerId: string, amount: number) {
	const trip = await api.post(`${group}/trips`, {
		data: { name: "Balances test trip", paidById: payerId }
	});
	expect(trip.ok()).toBeTruthy();
	const tripId = (await trip.json()).id;
	created.trips.push(tripId);

	const item = await api.post(`${group}/items`, {
		data: { name: "Balances test item", quantity: null, notes: null, price: amount, tripId }
	});
	expect(item.ok()).toBeTruthy();
	const itemId = (await item.json()).id;
	created.items.push(itemId);

	const shares = await api.put(`${group}/items/${itemId}/shares`, {
		data: [{ userId: debtorId, parts: 1 }]
	});
	expect(shares.ok()).toBeTruthy();
}

const whoOwesWho = (page: Page) =>
	page.getByRole("list", { name: "Who owes who" }).getByRole("listitem");

// Each member's total in cents from the Totals list (positive if they're owed money)
async function totals(page: Page) {
	const result = new Map<string, number>();
	for (const name of names) {
		const text = await page
			.getByRole("list", { name: "Totals" })
			.getByRole("listitem")
			.filter({ hasText: name })
			.innerText();
		const amount = text.match(/\$([\d,]+\.\d\d)/);
		const cents = amount ? Math.round(Number(amount[1].replace(",", "")) * 100) : 0;
		result.set(name, text.includes("owes") ? -cents : cents);
	}
	return result;
}

async function openBalances(page: Page) {
	await page.goto(`/groups/${apartment4B.id}/balances`);
	await expect(page.getByRole("heading", { name: "Totals" })).toBeVisible();
}

test.describe("balances", () => {
	test("debts that go around in a circle cancel out", async ({ page, signInAs }) => {
		await signInAs(users.jake.id);
		await openBalances(page);
		const before = await totals(page);
		const rowsBefore = await whoOwesWho(page).allInnerTexts();

		// Jake owes Marilyn, Marilyn owes Conner, Conner owes Jake, $10 each
		await owes(users.jake.id, users.marilyn.id, 10);
		await owes(users.marilyn.id, users.conner.id, 10);
		await owes(users.conner.id, users.jake.id, 10);
		await openBalances(page);

		// Nobody's total changes, and no new payments show up
		expect(await totals(page)).toEqual(before);
		expect(await whoOwesWho(page).allInnerTexts()).toEqual(rowsBefore);
		await expect(
			page.getByText(
				/^(Simplified \d+ debts? into \d+ payments?|\d+ debts? cancelled each other out)/
			)
		).toBeVisible();
	});

	test("an uneven circle becomes fewer payments that settle everyone", async ({
		page,
		signInAs
	}) => {
		await signInAs(users.conner.id);
		await openBalances(page);
		const before = await totals(page);

		// Marilyn owes Jake $10, Conner owes Marilyn $5, Jake owes Conner $2
		await owes(users.marilyn.id, users.jake.id, 10);
		await owes(users.conner.id, users.marilyn.id, 5);
		await owes(users.jake.id, users.conner.id, 2);
		await openBalances(page);

		// Jake gets back $8 more, Marilyn owes $5 more, Conner owes $3 more
		const after = await totals(page);
		expect(after.get("Jake")! - before.get("Jake")!).toBe(800);
		expect(after.get("Marilyn")! - before.get("Marilyn")!).toBe(-500);
		expect(after.get("Conner")! - before.get("Conner")!).toBe(-300);
		// Three people never need more than two payments
		expect(await whoOwesWho(page).count()).toBeLessThanOrEqual(2);

		// Conner pays everything the page tells him to, and is settled up
		const payButtons = page.getByRole("button", { name: /^Mark as paid to/ });
		const conner = page
			.getByRole("list", { name: "Totals" })
			.getByRole("listitem")
			.filter({ hasText: users.conner.name });
		while ((await payButtons.count()) > 0) {
			await payButtons.first().click();
			await page.getByRole("button", { name: "Log payment" }).click();
			// The form closes once the payment is saved
			await expect(page.getByRole("button", { name: "Log payment" })).toHaveCount(0);
		}
		await expect(conner).toContainText("settled up");
		// Marilyn's total isn't changed by Conner's payments
		expect((await totals(page)).get("Marilyn")).toBe(after.get("Marilyn"));
	});
});

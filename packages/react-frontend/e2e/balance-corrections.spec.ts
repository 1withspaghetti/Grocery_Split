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
	const otherPayment = await api.post(`${base}/transactions`, {
		data: { fromId: users.marilyn.id, toId: users.jake.id, amount: 1, note: null }
	});
	expect(otherPayment.status()).toBe(201);
	const otherPaymentId = (await otherPayment.json()).id;
	expect(
		(await api.patch(`${base}/transactions/${otherPaymentId}`, { data: { amount: 2 } })).status()
	).toBe(200);
	expect((await api.delete(`${base}/transactions/${otherPaymentId}`)).status()).toBe(204);

	await page.goto(`/groups/${group.id}/balances`);
	await expect(page.getByText("Everyone is settled up")).toBeVisible();
	await page.goto(`/groups/${group.id}/trips/${trip.id}`);
	await page.getByRole("button", { name: "Edit Correction item" }).click();
	await page
		.getByRole("dialog", { name: "Edit Correction item" })
		.getByRole("button", { name: "Delete" })
		.click();
	await expect(page.getByRole("dialog", { name: "Delete item?" })).toContainText(
		"recorded payments will remain"
	);
	await page
		.getByRole("dialog", { name: "Delete item?" })
		.getByRole("button", { name: "Cancel" })
		.click();
	await page
		.getByRole("dialog", { name: "Edit Correction item" })
		.getByRole("button", { name: "Cancel" })
		.click();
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
	await expect(debt).toContainText(/Jake.*owes.*Marilyn/);
	await expect(debt).toContainText("$4.00");
	await expect(page.getByRole("button", { name: "Mark as paid to Marilyn" })).toBeVisible();
	await page.reload();
	await expect(page.getByRole("list", { name: "Who owes who" })).toContainText("$4.00");
	await expect(
		page.getByRole("button", { name: "Edit payment from Marilyn to Jake" })
	).toBeVisible();
	await expect(
		page.getByRole("button", { name: "Delete payment from Marilyn to Jake" })
	).toHaveCount(0);
	await signInAs(users.marilyn.id);
	await page.reload();
	await expect(page.getByRole("button", { name: "Mark as paid to Marilyn" })).toBeVisible();
	await page.getByRole("button", { name: "Edit payment from Marilyn to Jake" }).click();
	const form = page.getByRole("form", { name: "Edit payment" });
	await expect(form).toContainText("Changing the amount recalculates group balances");
	await form.getByLabel("Amount paid").fill("8");
	await form.getByLabel("Note (optional)").fill("Corrected payment");
	await form.getByRole("button", { name: "Save" }).click();
	await expect(page.getByRole("list", { name: "Who owes who" })).toContainText("$2.00");
	await expect(page.getByText("Corrected payment")).toBeVisible();
	expect(
		(
			await api.patch(`${base}/transactions/${payment.id}`, { data: { fromId: users.jake.id } })
		).status()
	).toBe(400);
	await page.getByRole("button", { name: "Edit payment from Marilyn to Jake" }).click();
	await page
		.getByRole("form", { name: "Edit payment" })
		.getByRole("button", { name: "Delete", exact: true })
		.click();
	const deletePayment = page.getByRole("dialog", { name: "Delete payment?" });
	await expect(deletePayment).toContainText("Group balances will be recalculated");
	await deletePayment.getByRole("button", { name: "Delete payment", exact: true }).click();
	await expect(page.getByRole("list", { name: "Who owes who" })).toContainText(
		/Marilyn.*owes.*Jake/
	);
	await expect(page.getByRole("list", { name: "Who owes who" })).toContainText("$6.00");
	await page.getByRole("button", { name: "Mark as paid to Jake" }).click();
	const logForm = page.getByRole("form", { name: "Log a payment to Jake" });
	await logForm.getByLabel("Amount paid").fill("7");
	await logForm.getByRole("button", { name: "Log payment" }).click();
	await expect(page.getByRole("list", { name: "Who owes who" })).toContainText(
		/Jake.*owes.*Marilyn/
	);
	await expect(page.getByRole("list", { name: "Who owes who" })).toContainText("$1.00");
	await page.getByRole("button", { name: "Edit payment from Marilyn to Jake" }).click();
	await page.getByRole("form", { name: "Edit payment" }).getByLabel("Amount paid").fill("6");
	await page
		.getByRole("form", { name: "Edit payment" })
		.getByRole("button", { name: "Save" })
		.click();
	await expect(page.getByText("Everyone is settled up")).toBeVisible();
	await page.goto(`/groups/${group.id}/trips`);
	await page.getByRole("button", { name: "Delete Correction trip" }).click();
	const deleteTrip = page.getByRole("dialog", { name: "Delete Correction trip?" });
	await expect(deleteTrip).toContainText("recorded payments will remain. Balances may reverse");
	await deleteTrip.getByRole("button", { name: "Delete trip" }).click();
	await page.getByRole("link", { name: "Balances", exact: true }).click();
	await expect(page.getByRole("list", { name: "Who owes who" })).toContainText(
		/Jake.*owes.*Marilyn/
	);
	await expect(page.getByRole("list", { name: "Who owes who" })).toContainText("$6.00");
});

test("warns before deleting a paid trip and preserves a concurrent rename when changing its payer", async ({
	page,
	signInAs
}) => {
	await signInAs(users.jake.id);
	const api = page.request;
	const groupResponse = await api.post(`${API_BASE}/api/groups`, {
		data: { name: "Trip warning test" }
	});
	const group = await groupResponse.json();
	const base = `${API_BASE}/api/groups/${group.id}`;
	const tripResponse = await api.post(`${base}/trips`, {
		data: { name: "Original name", paidById: users.jake.id }
	});
	const trip = await tripResponse.json();
	await page.goto(`/groups/${group.id}/trips/${trip.id}`);
	await expect(page.getByLabel("Paid by")).toHaveValue(users.jake.id);
	// Keep the UI's old name cached while another client renames the trip.
	expect(
		(await api.patch(`${base}/trips/${trip.id}`, { data: { name: "Concurrent name" } })).ok()
	).toBeTruthy();
	const patch = page.waitForRequest(
		(request) => request.method() === "PATCH" && request.url().endsWith(`/trips/${trip.id}`)
	);
	await page.getByLabel("Paid by").selectOption("");
	expect((await patch).postDataJSON()).toEqual({ paidById: null });
	await expect
		.poll(async () => (await (await api.get(`${base}/trips/${trip.id}`)).json()).paidById)
		.toBeNull();
	expect((await (await api.get(`${base}/trips/${trip.id}`)).json()).name).toBe("Concurrent name");
	await page.getByLabel("Paid by").selectOption(users.jake.id);
	await expect
		.poll(async () => (await (await api.get(`${base}/trips/${trip.id}`)).json()).paidById)
		.toBe(users.jake.id);
	await page.goto(`/groups/${group.id}/trips`);
	await page.getByRole("button", { name: "Delete Concurrent name" }).click();
	await expect(page.getByRole("dialog", { name: "Delete Concurrent name?" })).toContainText(
		"recorded payments will remain. Balances may reverse"
	);
});

test("shows former members and settled members in totals from the debt array", async ({
	page,
	signInAs
}) => {
	await signInAs(users.jake.id);
	const api = page.request;
	const groupResponse = await api.post(`${API_BASE}/api/groups`, {
		data: { name: "Former member balances" }
	});
	expect(groupResponse.ok()).toBeTruthy();
	const group = await groupResponse.json();
	const base = `${API_BASE}/api/groups/${group.id}`;
	const inviteResponse = await api.post(`${base}/invites`);
	expect(inviteResponse.ok()).toBeTruthy();
	const { code } = await inviteResponse.json();
	for (const userId of [users.marilyn.id, "user000000000003"]) {
		await signInAs(userId);
		expect((await api.post(`${API_BASE}/api/invites/${code}`)).ok()).toBeTruthy();
	}
	await signInAs(users.jake.id);
	const tripResponse = await api.post(`${base}/trips`, {
		data: { name: "Paid trip", paidById: users.jake.id }
	});
	expect(tripResponse.ok()).toBeTruthy();
	const trip = await tripResponse.json();
	const itemResponse = await api.post(`${base}/items`, {
		data: { name: "Shared item", quantity: null, notes: null, price: 0.3, tripId: trip.id }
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
	expect((await api.delete(`${base}/members/${users.marilyn.id}`)).ok()).toBeTruthy();

	await page.goto(`/groups/${group.id}/balances`);
	const totals = page.getByRole("list", { name: "Totals" });
	await expect(totals.getByRole("listitem").filter({ hasText: "Jake" })).toContainText(
		"owed $0.30"
	);
	await expect(totals.getByRole("listitem").filter({ hasText: "Former member" })).toContainText(
		"owes $0.30"
	);
	await expect(totals.getByRole("listitem").filter({ hasText: "Conner" })).toContainText(
		"settled up"
	);
});

test("members can add and manage payments for others", async ({ page, signInAs }) => {
	await page.setViewportSize({ width: 320, height: 800 });
	await signInAs(users.jake.id);
	const api = page.request;
	const group = await (
		await api.post(`${API_BASE}/api/groups`, { data: { name: "General payments" } })
	).json();
	const base = `${API_BASE}/api/groups/${group.id}`;
	const { code } = await (await api.post(`${base}/invites`)).json();
	await signInAs(users.marilyn.id);
	expect((await api.get(`${base}/transactions`)).status()).toBe(404);
	expect(
		(
			await api.post(`${base}/transactions`, {
				data: { fromId: users.marilyn.id, toId: users.jake.id, amount: 4, note: null }
			})
		).status()
	).toBe(404);
	expect((await api.post(`${API_BASE}/api/invites/${code}`)).ok()).toBeTruthy();
	await signInAs(users.jake.id);
	await page.goto(`/groups/${group.id}/balances`);
	await page.getByRole("button", { name: "Add a payment" }).click();
	const form = page.getByRole("form", { name: "Add a payment" });
	await form.getByRole("radio", { name: "Sender: Marilyn" }).check({ force: true });
	await form.getByRole("radio", { name: "Recipient: Marilyn" }).check({ force: true });
	await expect(form.getByRole("radio", { name: "Sender: Marilyn" })).not.toBeChecked();
	await form.getByRole("radio", { name: "Sender: Marilyn" }).check({ force: true });
	await expect(form.getByRole("radio", { name: "Recipient: Marilyn" })).not.toBeChecked();
	await form.getByRole("radio", { name: "Recipient: Jake" }).check({ force: true });
	await form.getByLabel("Amount paid").fill("100000.50");
	await form.getByLabel("Note (optional)").fill("Shared payment");
	await form.getByRole("button", { name: "Add payment" }).click();
	await expect(form.getByRole("alert")).toContainText("no more than $99,999.00");
	await form.getByLabel("Amount paid").fill("99999");
	await form.getByRole("button", { name: "Add payment" }).click();
	await expect(page.getByRole("list", { name: "Payment history" })).toContainText("Shared payment");
	const largeAmount = page
		.getByRole("list", { name: "Payment history" })
		.locator('p[title^="$99,999.00"]');
	await expect(largeAmount).toHaveCount(1);
	expect(await largeAmount.evaluate((element) => element.scrollWidth > element.clientWidth)).toBe(
		true
	);
	await expect(page.getByRole("list", { name: "Who owes who" })).toContainText(
		/Jake.*owes.*Marilyn/
	);
	const payments = await (await api.get(`${base}/transactions`)).json();
	const paymentId = payments[0].id;
	expect(
		(
			await api.post(`${base}/transactions`, {
				data: { fromId: users.jake.id, toId: users.jake.id, amount: 1, note: null }
			})
		).status()
	).toBe(400);
	await signInAs("user000000000003");
	expect(
		(await api.patch(`${base}/transactions/${paymentId}`, { data: { amount: 2 } })).status()
	).toBe(404);
	expect((await api.delete(`${base}/transactions/${paymentId}`)).status()).toBe(404);
	await signInAs(users.jake.id);
	await page.reload();
	await page.getByRole("button", { name: "Edit payment from Marilyn to Jake" }).click();
	const edit = page.getByRole("form", { name: "Edit payment" });
	await edit.getByLabel("Amount paid").fill("999");
	await edit.getByRole("button", { name: "Save" }).click();
	await expect(page.getByRole("list", { name: "Who owes who" })).toContainText("$999.00");
	const debtAmount = page.getByRole("list", { name: "Who owes who" }).locator('p[title="$999.00"]');
	const paidAmount = page
		.getByRole("list", { name: "Payment history" })
		.locator('p[title^="$999.00"]');
	expect(await debtAmount.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(
		true
	);
	const debtArrow = await page
		.getByRole("list", { name: "Who owes who" })
		.locator("svg.lucide-arrow-right")
		.boundingBox();
	const paidArrow = await page
		.getByRole("list", { name: "Payment history" })
		.locator("svg.lucide-arrow-right")
		.boundingBox();
	expect(debtArrow?.x).toBe(paidArrow?.x);
	expect((await debtAmount.boundingBox())?.x).toBe((await paidAmount.boundingBox())?.x);
	await page.getByRole("button", { name: "Edit payment from Marilyn to Jake" }).click();
	await page
		.getByRole("form", { name: "Edit payment" })
		.getByRole("button", { name: "Delete" })
		.click();
	await page
		.getByRole("dialog", { name: "Delete payment?" })
		.getByRole("button", { name: "Delete payment" })
		.click();
	await expect(page.getByText("Everyone is settled up")).toBeVisible();
});

test("refreshes cached trip totals, balances and items after item edits and trip deletion", async ({
	page,
	signInAs
}) => {
	await signInAs(users.jake.id);
	const api = page.request;
	const created = await api.post(`${API_BASE}/api/groups`, {
		data: { name: "Cache refresh test" }
	});
	expect(created.ok()).toBeTruthy();
	const group = await created.json();
	const base = `${API_BASE}/api/groups/${group.id}`;
	try {
		const invite = await api.post(`${base}/invites`);
		const { code } = await invite.json();
		await signInAs(users.marilyn.id);
		expect((await api.post(`${API_BASE}/api/invites/${code}`)).ok()).toBeTruthy();
		await signInAs(users.jake.id);
		const tripResponse = await api.post(`${base}/trips`, {
			data: { name: "Cache trip", paidById: users.jake.id }
		});
		const trip = await tripResponse.json();
		const itemResponse = await api.post(`${base}/items`, {
			data: { name: "Cache item", quantity: null, notes: null, price: 10, tripId: trip.id }
		});
		const item = await itemResponse.json();
		expect(
			(
				await api.put(`${base}/items/${item.id}/shares`, {
					data: [{ userId: users.marilyn.id, parts: 1 }]
				})
			).ok()
		).toBeTruthy();

		await page.goto(`/groups/${group.id}/trips`);
		await expect(page.getByRole("link", { name: "View Cache trip" })).toContainText("$10.00");
		await page.getByRole("link", { name: "Balances", exact: true }).click();
		await expect(page.getByRole("list", { name: "Who owes who" })).toContainText("$10.00");
		await page.getByRole("link", { name: "List", exact: true }).click();
		await expect(page.getByRole("button", { name: "Edit Cache item" })).toHaveCount(0);
		await page.getByRole("link", { name: "Trips", exact: true }).click();
		await page.getByRole("link", { name: "View Cache trip" }).click();
		await page.getByRole("button", { name: "Table view" }).click();
		const price = page.getByLabel("Price for Cache item");
		await price.fill("12");
		const priceSaved = page.waitForResponse(
			(response) =>
				response.request().method() === "PATCH" && response.url().endsWith(`/items/${item.id}`)
		);
		await price.blur();
		expect((await priceSaved).ok()).toBeTruthy();
		await page.getByRole("button", { name: "Edit shares for Cache item" }).click();
		await page.getByRole("checkbox", { name: users.jake.name }).check();
		const sharesSaved = page.waitForResponse(
			(response) =>
				response.request().method() === "PUT" && response.url().endsWith(`/items/${item.id}/shares`)
		);
		await page.keyboard.press("Escape");
		expect((await sharesSaved).ok()).toBeTruthy();
		await page.getByRole("link", { name: "Trips", exact: true }).click();
		await expect(page.getByRole("link", { name: "View Cache trip" })).toContainText("$12.00");
		await page.getByRole("link", { name: "Balances", exact: true }).click();
		await expect(page.getByRole("list", { name: "Who owes who" })).toContainText("$6.00");
		await page.getByRole("link", { name: "Trips", exact: true }).click();
		await page.getByRole("button", { name: "Delete Cache trip" }).click();
		await page
			.getByRole("dialog", { name: "Delete Cache trip?" })
			.getByRole("button", { name: "Delete trip" })
			.click();
		await page.getByRole("link", { name: "List", exact: true }).click();
		await expect(page.getByLabel("Name for Cache item")).toBeVisible();
		await page.getByRole("link", { name: "Balances", exact: true }).click();
		await expect(page.getByText("Everyone is settled up")).toBeVisible();
	} finally {
		expect((await api.delete(base)).ok()).toBeTruthy();
	}
});

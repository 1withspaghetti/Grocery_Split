import { env } from "cloudflare:workers";
import { describe, it, expect, beforeAll } from "vitest";
import { auth } from "../src/lib/auth";
import type { TestHelpers } from "better-auth/plugins";
import { seed, relations } from "@grocery-split/db";
import { drizzle } from "drizzle-orm/d1";
import { applyD1Migrations } from "cloudflare:test";
import { api } from "./utils";
import type { PopulatedItem } from "@grocery-split/validation";

describe("items routes", () => {
	let authTestHelper: TestHelpers;
	beforeAll(async () => {
		// Cloudflare creates individual databases for each test file, se migrates and seeding needs to be applied for each file
		await applyD1Migrations(env.DB, env.TEST_MIGRATIONS);
		await seed(drizzle(env.DB, { relations }));

		const ctx = await auth.$context;
		authTestHelper = ctx.test;
	});

	// Fetches an item list and returns just the names, so the order is easy to compare
	async function listNames(query: string) {
		const headers = await authTestHelper.getAuthHeaders({ userId: "user000000000001" });
		const res = await api.get(`/api/groups/group00000000001/items${query}`, { headers });
		expect(res.status).toBe(200);
		return ((await res.json()) as PopulatedItem[]).map((item) => item.name);
	}

	it("responds with not authorized and proper message for GET /api/groups/0/items", async () => {
		const res = await api.get("/api/groups/0/items");
		expect(res.status).toBe(401);
		expect(await res.json()).toStrictEqual({ message: "Not authorized" });
	});

	// GET /api/groups/:id/items sorting

	it("lists the main list newest first by default", async () => {
		// Both seeded items share a createdAt, so the id breaks the tie
		expect(await listNames("")).toStrictEqual(["Cheese", "Orange Chicken"]);
	});

	it("lists the main list oldest first when requested", async () => {
		expect(await listNames("?sort=createdAt&order=asc")).toStrictEqual([
			"Orange Chicken",
			"Cheese"
		]);
	});

	it("lists the main list by name", async () => {
		expect(await listNames("?sort=name")).toStrictEqual(["Cheese", "Orange Chicken"]);
		expect(await listNames("?sort=name&order=desc")).toStrictEqual(["Orange Chicken", "Cheese"]);
	});

	it.for([{ query: "?sort=quantity" }, { query: "?sort=name&order=up" }, { query: "?order=DESC" }])(
		"fails to list items with invalid sorting $query",
		async ({ query }) => {
			const headers = await authTestHelper.getAuthHeaders({ userId: "user000000000001" });
			const res = await api.get(`/api/groups/group00000000001/items${query}`, { headers });
			expect(res.status).toBe(400);
		}
	);

	it("creates priced items in a trip to sort", async () => {
		const headers = await authTestHelper.getAuthHeaders({ userId: "user000000000001" });
		for (const [name, price] of [
			["Eggs", 5.5],
			["bread", 2],
			["Apples", 3.25]
		] as const) {
			const body = { name, quantity: null, notes: null, price, tripId: "trip000000000002" };
			const res = await api.post("/api/groups/group00000000001/items", body, { headers });
			expect(res.status).toBe(201);
		}
	});

	it("lists a trip by price with unpriced items last", async () => {
		// "Milk 2%" is seeded without a price
		expect(await listNames("?tripId=trip000000000002&sort=price")).toStrictEqual([
			"bread",
			"Apples",
			"Eggs",
			"Milk 2%"
		]);
		expect(await listNames("?tripId=trip000000000002&sort=price&order=desc")).toStrictEqual([
			"Eggs",
			"Apples",
			"bread",
			"Milk 2%"
		]);
	});

	it("lists a trip by name ignoring case", async () => {
		expect(await listNames("?tripId=trip000000000002&sort=name")).toStrictEqual([
			"Apples",
			"bread",
			"Eggs",
			"Milk 2%"
		]);
	});
	it("clears and restores item shares", async () => {
		const headers = await authTestHelper.getAuthHeaders({ userId: "user000000000001" });
		const list = await api.get("/api/groups/group00000000001/items", { headers });
		const item = ((await list.json()) as PopulatedItem[])[0];
		const path = `/api/groups/group00000000001/items/${item.id}/shares`;
		const cleared = await api.put(path, [], { headers });
		expect(cleared.status).toBe(200);
		expect(await cleared.json()).toStrictEqual([]);
		const fetched = await api.get(path, { headers });
		expect(await fetched.json()).toStrictEqual([]);
		const restored = await api.put(path, [{ userId: "user000000000001", parts: 1 }], { headers });
		expect(restored.status).toBe(200);
		const clearedAgain = await api.put(path, [], { headers });
		expect(clearedAgain.status).toBe(200);
		expect(await clearedAgain.json()).toStrictEqual([]);
	});

	it("requires an explicit null trip when creating an unassigned item", async () => {
		const headers = await authTestHelper.getAuthHeaders({ userId: "user000000000001" });
		const path = "/api/groups/group00000000001/items";
		const body = { name: "Unassigned", quantity: null, notes: null, price: null };
		const missingTrip = await api.post(path, body, { headers });
		expect(missingTrip.status).toBe(400);
		const created = await api.post(path, { ...body, tripId: null }, { headers });
		expect(created.status).toBe(201);
		expect(await created.json()).toMatchObject({ ...body, tripId: null });
	});

	it("preserves omitted fields and clears a trip only when explicitly requested", async () => {
		const headers = await authTestHelper.getAuthHeaders({ userId: "user000000000001" });
		const base = "/api/groups/group00000000001/items";
		const tripId = "trip000000000002";
		const created = await api.post(
			base,
			{ name: "Patch item", quantity: "2", notes: null, price: 4, tripId },
			{ headers }
		);
		expect(created.status).toBe(201);
		const item = (await created.json()) as PopulatedItem;
		const path = `${base}/${item.id}`;
		const updated = await api.patch(path, { name: "Renamed item" }, { headers });
		expect(updated.status).toBe(200);
		expect(await updated.json()).toMatchObject({
			name: "Renamed item",
			quantity: "2",
			price: 4,
			tripId
		});
		const cleared = await api.patch(path, { tripId: null }, { headers });
		expect(cleared.status).toBe(200);
		expect(await cleared.json()).toMatchObject({
			name: "Renamed item",
			quantity: "2",
			price: 4,
			tripId: null
		});
		const empty = await api.patch(path, {}, { headers });
		expect(empty.status).toBe(400);
	});
});

import { env } from "cloudflare:workers";
import { applyD1Migrations } from "cloudflare:test";
import { drizzle } from "drizzle-orm/d1";
import { and, eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { relations, schema, seed } from "@grocery-split/db";
import { auth } from "../src/lib/auth";
import { api } from "./utils";

const groupId = "group00000000001";
const endpoint = `/api/groups/${groupId}/transactions/grocery-debts`;

function totalsFromDebts(debts: { fromId: string; toId: string; amount: number }[]) {
	const cents = new Map<string, number>();
	for (const { fromId, toId, amount } of debts) {
		const amountInCents = Math.round(amount * 100);
		cents.set(fromId, (cents.get(fromId) ?? 0) - amountInCents);
		cents.set(toId, (cents.get(toId) ?? 0) + amountInCents);
	}
	return Object.fromEntries([...cents].map(([id, total]) => [id, total / 100]));
}

describe("group balances", () => {
	beforeAll(async () => {
		await applyD1Migrations(env.DB, env.TEST_MIGRATIONS);
		await seed(drizzle(env.DB, { relations }));
	});

	it("enforces authentication and group membership", async () => {
		expect((await api.get(endpoint)).status).toBe(401);
		const headers = await (await auth.$context).test.getAuthHeaders({ userId: "user000000000001" });
		expect(
			(await api.get("/api/groups/group00000000002/transactions/grocery-debts", { headers })).status
		).toBe(404);
	});

	it("reconciles fractional debts with payments and former members", async () => {
		const db = drizzle(env.DB, { relations });
		await db.delete(schema.transaction).where(eq(schema.transaction.groupId, groupId));
		await db.delete(schema.item).where(eq(schema.item.groupId, groupId));
		await db.insert(schema.item).values([
			{
				id: "item000000000011",
				groupId,
				tripId: "trip000000000001",
				name: "split",
				price: 0.01,
				createdById: "user000000000001"
			},
			{
				id: "item000000000012",
				groupId,
				tripId: "trip000000000001",
				name: "unpriced",
				createdById: "user000000000001"
			}
		]);
		await db.insert(schema.wantedItem).values([
			{ itemId: "item000000000011", userId: "user000000000002", parts: 1 },
			{ itemId: "item000000000011", userId: "user000000000003", parts: 1 }
		]);
		await db.insert(schema.transaction).values({
			id: "tran000000000011",
			groupId,
			fromId: "user000000000002",
			toId: "user000000000001",
			amount: 0.02,
			createdById: "user000000000002"
		});
		await db
			.delete(schema.membership)
			.where(
				and(
					eq(schema.membership.groupId, groupId),
					eq(schema.membership.userId, "user000000000002")
				)
			);
		const headers = await (await auth.$context).test.getAuthHeaders({ userId: "user000000000001" });
		const res = await api.get(endpoint, { headers });
		expect(res.status).toBe(200);
		expect(await res.json()).toEqual([
			{ fromId: "user000000000001", toId: "user000000000002", amount: 0.01 },
			{ fromId: "user000000000003", toId: "user000000000002", amount: 0.01 }
		]);
	});

	it("cancels circular debts and excludes items without shares", async () => {
		const db = drizzle(env.DB, { relations });
		await db.delete(schema.transaction).where(eq(schema.transaction.groupId, groupId));
		await db.delete(schema.item).where(eq(schema.item.groupId, groupId));
		await db.insert(schema.item).values({
			id: "item000000000013",
			groupId,
			tripId: "trip000000000001",
			name: "No shares",
			price: 1,
			createdById: "user000000000001"
		});
		await db.insert(schema.transaction).values([
			{
				id: "tran000000000021",
				groupId,
				fromId: "user000000000001",
				toId: "user000000000002",
				amount: 1,
				createdById: "user000000000001"
			},
			{
				id: "tran000000000022",
				groupId,
				fromId: "user000000000002",
				toId: "user000000000003",
				amount: 1,
				createdById: "user000000000002"
			},
			{
				id: "tran000000000023",
				groupId,
				fromId: "user000000000003",
				toId: "user000000000001",
				amount: 1,
				createdById: "user000000000003"
			}
		]);
		const headers = await (await auth.$context).test.getAuthHeaders({ userId: "user000000000001" });
		const res = await api.get(endpoint, { headers });
		expect(res.status).toBe(200);
		expect(await res.json()).toEqual([]);
	});

	it.for([
		{ price: 10, parts: [1, 1, 1], totals: [6.67, -3.33, -3.34] },
		{ price: 0.05, parts: [1, 1, 2], totals: [0.04, -0.01, -0.03] },
		{ price: 0.01, parts: [1, 1, 0], totals: [0.01, -0.01, 0] },
		{ price: 99999, parts: [0, 2147483647, 2147483646], totals: [99999, -49999.5, -49999.5] }
	])("allocates $price with share weights $parts", async ({ price, parts, totals }) => {
		const db = drizzle(env.DB, { relations });
		await db.delete(schema.transaction).where(eq(schema.transaction.groupId, groupId));
		await db.delete(schema.item).where(eq(schema.item.groupId, groupId));
		await db.insert(schema.item).values({
			id: "item000000000014",
			groupId,
			tripId: "trip000000000001",
			name: "Split",
			price,
			createdById: "user000000000001"
		});
		const ids = ["user000000000001", "user000000000002", "user000000000003"];
		await db
			.insert(schema.wantedItem)
			.values(
				ids.flatMap((userId, index) =>
					parts[index] ? [{ itemId: "item000000000014", userId, parts: parts[index] }] : []
				)
			);
		const headers = await (await auth.$context).test.getAuthHeaders({ userId: ids[0] });
		const res = await api.get(endpoint, { headers });
		expect(res.status).toBe(200);
		const result = (await res.json()) as { fromId: string; toId: string; amount: number }[];
		const actual = totalsFromDebts(result);
		expect(ids.map((id) => actual[id] ?? 0)).toEqual(totals);
	});

	it("reconciles after combining several fractional-cent purchases", async () => {
		const db = drizzle(env.DB, { relations });
		await db.delete(schema.transaction).where(eq(schema.transaction.groupId, groupId));
		await db.delete(schema.item).where(eq(schema.item.groupId, groupId));
		const itemIds = ["item000000000021", "item000000000022", "item000000000023"];
		await db.insert(schema.item).values(
			itemIds.map((id) => ({
				id,
				groupId,
				tripId: "trip000000000001",
				name: "Split",
				price: 0.01,
				createdById: "user000000000001"
			}))
		);
		await db.insert(schema.wantedItem).values(
			itemIds.flatMap((itemId) => [
				{ itemId, userId: "user000000000002", parts: 1 },
				{ itemId, userId: "user000000000003", parts: 1 }
			])
		);
		const headers = await (await auth.$context).test.getAuthHeaders({ userId: "user000000000001" });
		const res = await api.get(endpoint, { headers });
		expect(res.status).toBe(200);
		const result = (await res.json()) as { fromId: string; toId: string; amount: number }[];
		expect(totalsFromDebts(result)).toEqual({
			user000000000001: 0.03,
			user000000000002: -0.01,
			user000000000003: -0.02
		});
	});
});

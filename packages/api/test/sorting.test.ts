import { env } from "cloudflare:workers";
import { applyD1Migrations } from "cloudflare:test";
import { drizzle } from "drizzle-orm/d1";
import { beforeAll, describe, expect, it } from "vitest";
import { relations, schema, seed } from "@grocery-split/db";
import { auth } from "../src/lib/auth";
import { api } from "./utils";

describe("API list ordering", () => {
	const groupId = "group00000000003";
	const ids = ["user000000000001", "user000000000002", "user000000000003", "user000000000004"];
	let headers: Headers;

	beforeAll(async () => {
		await applyD1Migrations(env.DB, env.TEST_MIGRATIONS);
		const db = drizzle(env.DB, { relations });
		await seed(db);
		await db
			.insert(schema.user)
			.values({ id: ids[3], name: "Fourth", email: "fourth@example.com" });
		await db.insert(schema.group).values([
			{ id: groupId, name: "zebra", ownerId: ids[0] },
			{ id: "group00000000004", name: "apple", ownerId: ids[0] },
			{ id: "group00000000005", name: "Apple", ownerId: ids[0] }
		]);
		await db
			.insert(schema.membership)
			.values([
				...ids.map((userId) => ({ userId, groupId })),
				{ userId: ids[0], groupId: "group00000000004" },
				{ userId: ids[0], groupId: "group00000000005" }
			]);
		await db.insert(schema.transaction).values([
			{
				id: "tran000000000011",
				groupId,
				fromId: ids[0],
				toId: ids[2],
				amount: 10,
				createdById: ids[0],
				createdAt: 100
			},
			{
				id: "tran000000000012",
				groupId,
				fromId: ids[1],
				toId: ids[2],
				amount: 1,
				createdById: ids[0],
				createdAt: 200
			},
			{
				id: "tran000000000013",
				groupId,
				fromId: ids[1],
				toId: ids[3],
				amount: 8,
				createdById: ids[0],
				createdAt: 200
			}
		]);
		headers = await (await auth.$context).test.getAuthHeaders({ userId: ids[0] });
	});

	it("lists groups alphabetically, ignoring case and breaking ties by ID", async () => {
		const res = await api.get("/api/groups", { headers });
		expect(res.status).toBe(200);
		expect(((await res.json()) as { id: string }[]).map((group) => group.id)).toEqual([
			"group00000000001",
			"group00000000004",
			"group00000000005",
			groupId
		]);
	});

	it("lists newest payments first, with descending IDs for ties", async () => {
		const res = await api.get(`/api/groups/${groupId}/transactions`, { headers });
		expect(res.status).toBe(200);
		expect(((await res.json()) as { id: string }[]).map((payment) => payment.id)).toEqual([
			"tran000000000013",
			"tran000000000012",
			"tran000000000011"
		]);
	});

	it("returns suggested payments largest first without changing the settlement", async () => {
		const res = await api.get(`/api/groups/${groupId}/transactions/grocery-debts`, { headers });
		expect(res.status).toBe(200);
		expect(await res.json()).toEqual([
			{ fromId: ids[2], toId: ids[0], amount: 10 },
			{ fromId: ids[3], toId: ids[1], amount: 8 },
			{ fromId: ids[2], toId: ids[1], amount: 1 }
		]);
	});
});

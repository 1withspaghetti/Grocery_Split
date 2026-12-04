import { env } from "cloudflare:workers";
import { describe, it, expect, beforeAll } from "vitest";
import { auth } from "../src/lib/auth";
import type { TestHelpers } from "better-auth/plugins";
import { seed, relations, schema } from "@grocery-split/db";
import { drizzle } from "drizzle-orm/d1";
import { eq } from "drizzle-orm";
import { applyD1Migrations } from "cloudflare:test";
import { api } from "./utils";
import type { Invite, User } from "@grocery-split/validation";

describe("invites routes", () => {
	let authTestHelper: TestHelpers;
	const db = drizzle(env.DB, { relations });

	beforeAll(async () => {
		// Cloudflare creates individual databases for each test file, se migrates and seeding needs to be applied for each file
		await applyD1Migrations(env.DB, env.TEST_MIGRATIONS);
		await seed(db);

		const ctx = await auth.$context;
		authTestHelper = ctx.test;
	});

	async function memberIds(groupId: string, userId: string) {
		const headers = await authTestHelper.getAuthHeaders({ userId });
		const res = await api.get(`/api/groups/${groupId}/members`, { headers });
		expect(res.status).toBe(200);
		return ((await res.json()) as User[]).map((user) => user.id).sort();
	}

	async function inviteExists(code: string) {
		const rows = await db.select().from(schema.invite).where(eq(schema.invite.code, code));
		return rows.length > 0;
	}

	// Security

	it("responds with not authorized and proper message for POST /api/invites/:code", async () => {
		const res = await api.post("/api/invites/AAAAAA", {});
		expect(res.status).toBe(401);
		expect(await res.json()).toStrictEqual({ message: "Not authorized" });
	});

	it.for([
		{ code: "waytoolonginvitecode" }, // Over 16 characters
		{ code: "bad-code" },
		{ code: "bad%20code" },
		{ code: "%27%20OR%201%3D1--" } // ' OR 1=1--
	])("fails to join with an invalid invite code $code", async ({ code }) => {
		const headers = await authTestHelper.getAuthHeaders({ userId: "user000000000001" });
		const res = await api.post(`/api/invites/${code}`, {}, { headers });
		expect(res.status).toBe(400);
		expect(await res.json()).toStrictEqual({ message: "Invalid Invite Code" });
	});

	it("fails to join with a non-existent invite code", async () => {
		const headers = await authTestHelper.getAuthHeaders({ userId: "user000000000001" });
		const res = await api.post("/api/invites/CCCCCC", {}, { headers });
		expect(res.status).toBe(404);
		expect(await res.json()).toStrictEqual({ message: "Invalid or expired invite code" });
	});

	it("only allows joining with POST", async () => {
		const headers = await authTestHelper.getAuthHeaders({ userId: "user000000000001" });
		const res = await api.get("/api/invites/AAAAAA", { headers });
		expect(res.status).toBe(404);
	});

	// Expiry (#102)

	it("fails to join with an expired invite and deletes it", async () => {
		const headers = await authTestHelper.getAuthHeaders({ userId: "user000000000001" });
		const res = await api.post("/api/invites/AAAAAB", {}, { headers });
		expect(res.status).toBe(404);
		expect(await res.json()).toStrictEqual({ message: "Invalid or expired invite code" });
		expect(await inviteExists("AAAAAB")).toBe(false);
	});

	it("does not add the user to the group for an expired invite", async () => {
		const headers = await authTestHelper.getAuthHeaders({ userId: "user000000000001" });
		const res = await api.get("/api/groups/group00000000002", { headers });
		expect(res.status).toBe(404);
		expect(await memberIds("group00000000002", "user000000000002")).toStrictEqual([
			"user000000000002",
			"user000000000003"
		]);
	});

	it("responds with not found for an expired invite that was already deleted", async () => {
		const headers = await authTestHelper.getAuthHeaders({ userId: "user000000000001" });
		const res = await api.post("/api/invites/AAAAAB", {}, { headers });
		expect(res.status).toBe(404);
		expect(await res.json()).toStrictEqual({ message: "Invalid or expired invite code" });
	});

	// Joining

	it("joins the group with a valid invite", async () => {
		const headers = await authTestHelper.getAuthHeaders({ userId: "user000000000001" });
		// The body is ignored, so it can't be used to pick another group, user or owner
		const body = {
			groupId: "group00000000001",
			userId: "user000000000003",
			ownerId: "user000000000001"
		};
		const res = await api.post("/api/invites/AAAAAA", body, { headers });
		expect(res.status).toBe(200);
		expect(await res.json()).toStrictEqual({
			id: "group00000000002",
			name: "Bunch of Friends",
			ownerId: "user000000000002"
		});
	});

	it("can access the group after joining, without becoming its owner", async () => {
		const headers = await authTestHelper.getAuthHeaders({ userId: "user000000000001" });
		const res = await api.get("/api/groups/group00000000002", { headers });
		expect(res.status).toBe(200);
		expect(await res.json()).toStrictEqual({
			id: "group00000000002",
			name: "Bunch of Friends",
			ownerId: "user000000000002"
		});
		expect(await memberIds("group00000000002", "user000000000001")).toStrictEqual([
			"user000000000001",
			"user000000000002",
			"user000000000003"
		]);
	});

	it("keeps a valid invite after it's used so others can join", async () => {
		expect(await inviteExists("AAAAAA")).toBe(true);
	});

	it("does not add a duplicate membership when joining again", async () => {
		const headers = await authTestHelper.getAuthHeaders({ userId: "user000000000001" });
		const res = await api.post("/api/invites/AAAAAA", {}, { headers });
		expect(res.status).toBe(409);
		expect(await res.json()).toStrictEqual({ message: "You are already a member of this group." });
		expect(await memberIds("group00000000002", "user000000000001")).toStrictEqual([
			"user000000000001",
			"user000000000002",
			"user000000000003"
		]);
	});

	it("reports when already a member", async () => {
		const headers = await authTestHelper.getAuthHeaders({ userId: "user000000000002" });
		const res = await api.post("/api/invites/BBBBBB", {}, { headers });
		expect(res.status).toBe(409);
		expect(await res.json()).toStrictEqual({ message: "You are already a member of this group." });
		expect(await memberIds("group00000000001", "user000000000002")).toStrictEqual([
			"user000000000001",
			"user000000000002",
			"user000000000003"
		]);
	});
	it("creates a one-week code and replaces only the creator's code in the same group", async () => {
		const headers = await authTestHelper.getAuthHeaders({ userId: "user000000000002" });
		const otherHeaders = await authTestHelper.getAuthHeaders({ userId: "user000000000003" });
		const firstGroup = "/api/groups/group00000000001/invites";
		const secondGroup = "/api/groups/group00000000002/invites";
		await db.insert(schema.invite).values({
			code: "EXPIRE",
			groupId: "group00000000002",
			createdById: "user000000000002",
			expires: Date.now() - 1000
		});
		const other = await api.post(firstGroup, {}, { headers: otherHeaders });
		expect(await inviteExists("EXPIRE")).toBe(false);
		expect(other.status).toBe(200);
		const otherInvite = (await other.json()) as Invite;
		const before = Date.now();
		const first = await api.post(firstGroup, { expires: before + 999999999 }, { headers });
		expect(first.status).toBe(200);
		const firstInvite = (await first.json()) as Invite;
		expect(firstInvite.expires).toBeGreaterThanOrEqual(before + 7 * 24 * 60 * 60 * 1000);
		expect(firstInvite.expires).toBeLessThanOrEqual(Date.now() + 7 * 24 * 60 * 60 * 1000);
		const list = await api.get(firstGroup, { headers });
		expect(list.status).toBe(200);
		expect((await list.json()) as Invite[]).toEqual(
			expect.arrayContaining([expect.objectContaining({ code: firstInvite.code })])
		);
		const second = await api.post(secondGroup, {}, { headers });
		expect(second.status).toBe(200);
		const secondInvite = (await second.json()) as Invite;
		expect(secondInvite.code).not.toBe(firstInvite.code);
		expect(await inviteExists(firstInvite.code)).toBe(true);
		const replacement = await api.post(firstGroup, {}, { headers });
		expect(replacement.status).toBe(200);
		const replacementInvite = (await replacement.json()) as Invite;
		expect(await inviteExists(firstInvite.code)).toBe(false);
		expect(await inviteExists(replacementInvite.code)).toBe(true);
		expect(await inviteExists(otherInvite.code)).toBe(true);
		expect(await inviteExists(secondInvite.code)).toBe(true);
		const joinOld = await api.post(
			`/api/invites/${firstInvite.code}`,
			{},
			{ headers: otherHeaders }
		);
		expect(joinOld.status).toBe(404);
		const join = await api.post(`/api/invites/${secondInvite.code}`, {}, { headers: otherHeaders });
		expect(join.status).toBe(409);
		const patch = await api.patch(
			`${secondGroup}/${secondInvite.code}`,
			{ expires: Date.now() + 999999999 },
			{ headers }
		);
		expect(patch.status).toBe(404);
	});
});

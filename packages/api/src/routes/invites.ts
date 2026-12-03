import { Hono } from "hono";
import { validator, type Group, type Invite } from "@grocery-split/validation";
import { schema } from "@grocery-split/db";
import { desc, eq } from "drizzle-orm";
import { HTTPException } from "hono/http-exception";
import type { AppEnv } from "../index.ts";
import { enforceAuth } from "../middleware/auth.ts";
import { zValidator } from "../middleware/zValidator.ts";
import { db } from "../lib/db.ts";
import { firstOrNotFound } from "../lib/firstOrNotFound.ts";
import { validateGroupAndCodeParam, validateGroupParam } from "../middleware/validateParams.ts";
import { customAlphabet } from "nanoid";

// Located at the root api level, not requiring a groupId, auth isn't already enforced
const invitesJoin = new Hono<AppEnv<false>>()
	.use(enforceAuth)

	// Join the invite's group with its code. Joining a group you're already in just returns the group
	.post("/:code", zValidator("param", validator.inviteParams), async (c) => {
		const { user } = c.var.session;
		const { code } = c.req.valid("param");

		const invite = firstOrNotFound(
			await db
				.select({ groupId: schema.invite.groupId, expires: schema.invite.expires })
				.from(schema.invite)
				.where(eq(schema.invite.code, code)),
			"Invite Not Found"
		);

		// Expired invites can't be used, so they're deleted when someone tries to
		if (invite.expires <= Date.now()) {
			await db.delete(schema.invite).where(eq(schema.invite.code, code));
			throw new HTTPException(410, { message: "Invite Expired" });
		}

		const [res] = await db.batch([
			db.select().from(schema.group).where(eq(schema.group.id, invite.groupId)),
			db
				.insert(schema.membership)
				.values({ groupId: invite.groupId, userId: user.id })
				.onConflictDoNothing()
		]);

		return c.json(firstOrNotFound(res) as Group);
	});

export { invitesJoin };

const MAX_INVITE_EXPIRATION = 1000 * 60 * 60 * 24 * 30; // 30 Days
const inviteGenerator = customAlphabet(
	"0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ",
	6
);

// Located at /groups/:groupId so it requires a group context and also auth is already enforced
const invites = new Hono<AppEnv<true>>()
	// List all invites in the current group, newest first (id breaks ties so the order is stable)
	.get("/", validateGroupParam, async (c) => {
		const res = await db
			.select()
			.from(schema.invite)
			.where(eq(schema.invite.groupId, c.var.groupId))
			.orderBy(desc(schema.trip.createdAt), desc(schema.trip.id));

		return c.json(res as Invite[]);
	})

	// Getting invite of a group by code
	.get("/:code", validateGroupAndCodeParam, async (c) => {
		const res = await db.select().from(schema.invite).where(eq(schema.invite.code, c.var.code));

		return c.json(firstOrNotFound(res) as Invite);
	})

	// Creating invite codes
	.post("/", validateGroupParam, zValidator("json", validator.invite), async (c) => {
		const { user } = c.var.session;
		const data = c.req.valid("json");

		const now = Date.now();
		if (data.expires < now || data.expires > now + MAX_INVITE_EXPIRATION)
			throw new HTTPException(400, { message: "Invalid Expiration " });

		const res = await db
			.insert(schema.invite)
			.values({
				...data,
				code: inviteGenerator(),
				groupId: c.var.groupId,
				createdById: user.id
			})
			.returning();

		return c.json(firstOrNotFound(res) as Invite);
	})

	// Updating an invite
	.patch("/:code", validateGroupAndCodeParam, zValidator("json", validator.invite), async (c) => {
		const data = c.req.valid("json");

		const now = Date.now();
		if (data.expires < now || data.expires > now + MAX_INVITE_EXPIRATION)
			throw new HTTPException(400, { message: "Invalid Expiration " });

		const res = await db
			.update(schema.invite)
			.set({
				...data
			})
			.where(eq(schema.invite.code, c.var.code))
			.returning();

		return c.json(firstOrNotFound(res) as Invite);
	})

	// Delete an invite by code
	.delete("/:code", validateGroupAndCodeParam, async (c) => {
		await db.delete(schema.invite).where(eq(schema.invite.code, c.var.code));

		return c.body(null, 204);
	});

export default invites;

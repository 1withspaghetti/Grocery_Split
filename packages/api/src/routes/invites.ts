import { Hono } from "hono";
import { validator, type Group, type Invite } from "@grocery-split/validation";
import { schema } from "@grocery-split/db";
import { and, desc, eq, gt, lte, or } from "drizzle-orm";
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

	// Join the invite's group with its code.
	.post("/:code", zValidator("param", validator.inviteParams), async (c) => {
		const { user } = c.var.session;
		const { code } = c.req.valid("param");

		const invite = firstOrNotFound(
			await db
				.select({ groupId: schema.invite.groupId, expires: schema.invite.expires })
				.from(schema.invite)
				.where(eq(schema.invite.code, code)),
			"Invalid or expired invite code"
		);

		// Expired invites can't be used, so they're deleted when someone tries to
		if (invite.expires <= Date.now()) {
			await db
				.delete(schema.invite)
				.where(and(eq(schema.invite.code, code), lte(schema.invite.expires, Date.now())));
			throw new HTTPException(404, { message: "Invalid or expired invite code" });
		}

		const [res, membership] = await db.batch([
			db.select().from(schema.group).where(eq(schema.group.id, invite.groupId)),
			db
				.insert(schema.membership)
				.values({ groupId: invite.groupId, userId: user.id })
				.onConflictDoNothing()
				.returning()
		]);
		if (membership.length === 0)
			throw new HTTPException(409, { message: "You are already a member of this group." });

		return c.json(firstOrNotFound(res) as Group);
	});

export { invitesJoin };

// Invite codes last a week
const INVITE_LIFETIME = 1000 * 60 * 60 * 24 * 7;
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
			.where(and(eq(schema.invite.groupId, c.var.groupId), gt(schema.invite.expires, Date.now())))
			.orderBy(desc(schema.invite.createdAt), desc(schema.invite.code));

		return c.json(res as Invite[]);
	})

	// Getting invite of a group by code
	.get("/:code", validateGroupAndCodeParam, async (c) => {
		const res = await db.select().from(schema.invite).where(eq(schema.invite.code, c.var.code));

		return c.json(firstOrNotFound(res) as Invite);
	})

	// Creating invite codes
	.post("/", validateGroupParam, async (c) => {
		const { user } = c.var.session;
		const [, res] = await db.batch([
			db
				.delete(schema.invite)
				.where(
					or(
						lte(schema.invite.expires, Date.now()),
						and(eq(schema.invite.createdById, user.id), eq(schema.invite.groupId, c.var.groupId))
					)
				),
			db
				.insert(schema.invite)
				.values({
					code: inviteGenerator(),
					groupId: c.var.groupId,
					createdById: user.id,
					expires: Date.now() + INVITE_LIFETIME
				})
				.returning()
		]);
		return c.json(firstOrNotFound(res) as Invite);
	})

	// Delete an invite by code
	.delete("/:code", validateGroupAndCodeParam, async (c) => {
		await db.delete(schema.invite).where(eq(schema.invite.code, c.var.code));

		return c.body(null, 204);
	});

export default invites;

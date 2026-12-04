import { createMiddleware } from "hono/factory";
import type { AppEnv } from "../index.ts";
import { schema } from "@grocery-split/db";
import { and, count, eq, inArray } from "drizzle-orm";
import { HTTPException } from "hono/http-exception";
import { db } from "../lib/db.ts";
import { validator } from "@grocery-split/validation";

// If groupId is in the parameter, makes sure the requesting user is a part of that group
export const validateGroupParam = createMiddleware<
	AppEnv<true> & { Variables: { groupId: string } },
	"/:groupId"
>(async (c, next) => {
	const { user } = c.var.session;

	const { success, data, error } = await validator.groupParams.safeParseAsync(c.req.param());
	if (!success) throw new HTTPException(400, { message: error.issues[0].message });

	const [exists] = await db
		.select({ count: count() })
		.from(schema.membership)
		.where(and(eq(schema.membership.groupId, data.groupId), eq(schema.membership.userId, user.id)));
	if (!exists || exists.count == 0) throw new HTTPException(404, { message: "Not Found" });

	c.set("groupId", data.groupId);

	await next();
});

// If groupId and tripId are in the parameter, makes sure the requesting user is a part of that group and that thr tip is part of that group
export const validateGroupAndTripParam = createMiddleware<
	AppEnv<true> & { Variables: { groupId: string; tripId: string } },
	":groupId/:tripId"
>(async (c, next) => {
	const { user } = c.var.session;

	const { success, data, error } = await validator.groupTripParams.safeParseAsync(c.req.param());
	if (!success) throw new HTTPException(400, { message: error.issues[0].message });

	const [exists] = await db
		.select({ count: count() })
		.from(schema.membership)
		.innerJoin(schema.trip, eq(schema.membership.groupId, schema.trip.groupId))
		.where(
			and(
				eq(schema.membership.userId, user.id),
				eq(schema.membership.groupId, data.groupId),
				eq(schema.trip.id, data.tripId)
			)
		);
	if (!exists || exists.count == 0) throw new HTTPException(404, { message: "Not Found" });

	c.set("groupId", data.groupId);
	c.set("tripId", data.tripId);

	await next();
});

export const validateGroupAndItemParam = createMiddleware<
	AppEnv<true> & { Variables: { groupId: string; itemId: string } },
	":groupId/:itemId"
>(async (c, next) => {
	const { user } = c.var.session;

	const { success, data, error } = await validator.groupItemParams.safeParseAsync(c.req.param());
	if (!success) throw new HTTPException(400, { message: error.issues[0].message });

	const [exists] = await db
		.select({ count: count() })
		.from(schema.membership)
		.innerJoin(schema.item, eq(schema.membership.groupId, schema.item.groupId))
		.where(
			and(
				eq(schema.membership.userId, user.id),
				eq(schema.membership.groupId, data.groupId),
				eq(schema.item.id, data.itemId)
			)
		);
	if (!exists || exists.count == 0) throw new HTTPException(404, { message: "Not Found" });

	c.set("groupId", data.groupId);
	c.set("itemId", data.itemId);

	await next();
});

export const validateGroupAndTransactionParam = createMiddleware<
	AppEnv<true> & { Variables: { groupId: string; transactionId: string } },
	":groupId/:transactionId"
>(async (c, next) => {
	const { user } = c.var.session;

	const { success, data, error } = await validator.groupTransactionParams.safeParseAsync(
		c.req.param()
	);
	if (!success) throw new HTTPException(400, { message: error.issues[0].message });

	const [exists] = await db
		.select({ count: count() })
		.from(schema.membership)
		.innerJoin(schema.transaction, eq(schema.membership.groupId, schema.transaction.groupId))
		.where(
			and(
				eq(schema.membership.userId, user.id),
				eq(schema.membership.groupId, data.groupId),
				eq(schema.transaction.id, data.transactionId)
			)
		);
	if (!exists || exists.count == 0) throw new HTTPException(404, { message: "Not Found" });

	c.set("groupId", data.groupId);
	c.set("transactionId", data.transactionId);

	await next();
});

export const validateGroupAndCodeParam = createMiddleware<
	AppEnv<true> & { Variables: { groupId: string; code: string } },
	":groupId/:code"
>(async (c, next) => {
	const { user } = c.var.session;

	const { success, data, error } = await validator.groupCodeParams.safeParseAsync(c.req.param());
	if (!success) throw new HTTPException(400, { message: error.issues[0].message });

	const [exists] = await db
		.select({ count: count() })
		.from(schema.membership)
		.innerJoin(schema.invite, eq(schema.membership.groupId, schema.invite.groupId))
		.where(
			and(
				eq(schema.membership.userId, user.id),
				eq(schema.membership.groupId, data.groupId),
				eq(schema.invite.code, data.code)
			)
		);
	if (!exists || exists.count == 0) throw new HTTPException(404, { message: "Not Found" });

	c.set("groupId", data.groupId);
	c.set("code", data.code);

	await next();
});

// If groupId and userId are in the parameter, makes sure both the requesting user and that user are part of the group
export const validateGroupAndMemberParam = createMiddleware<
	AppEnv<true> & { Variables: { groupId: string; memberId: string } },
	":groupId/:userId"
>(async (c, next) => {
	const { user } = c.var.session;

	const { success, data, error } = await validator.groupMemberParams.safeParseAsync(c.req.param());
	if (!success) throw new HTTPException(400, { message: error.issues[0].message });

	const [exists] = await db
		.select({ count: count() })
		.from(schema.membership)
		.where(
			and(
				eq(schema.membership.groupId, data.groupId),
				inArray(schema.membership.userId, [user.id, data.userId])
			)
		);
	// Both memberships have to exist (only one row when someone is removing themselves)
	const needed = user.id === data.userId ? 1 : 2;
	if (!exists || exists.count < needed) throw new HTTPException(404, { message: "Not Found" });

	c.set("groupId", data.groupId);
	c.set("memberId", data.userId);

	await next();
});

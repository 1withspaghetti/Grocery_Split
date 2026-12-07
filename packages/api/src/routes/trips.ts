import { Hono } from "hono";
import type { AppEnv } from "../index.ts";
import { validateGroupAndTripParam, validateGroupParam } from "../middleware/validateParams.ts";
import { db } from "../lib/db.ts";
import { schema } from "@grocery-split/db";
import { and, count, desc, eq, getColumns, sum, sql } from "drizzle-orm";
import { HTTPException } from "hono/http-exception";
import { validator, type PopulatedTrip, type Trip } from "@grocery-split/validation";
import { zValidator } from "../middleware/zValidator.ts";
import { nanoid } from "../lib/nanoid.ts";
import { firstOrNotFound } from "../lib/firstOrNotFound.ts";

// Whoever paid for a trip has to be a member of its group
async function validatePaidById(groupId: string, userId: string | null | undefined) {
	if (userId === null || userId === undefined) return;

	const [member] = await db
		.select({ id: schema.membership.userId })
		.from(schema.membership)
		.where(and(eq(schema.membership.userId, userId), eq(schema.membership.groupId, groupId)));

	if (!member) throw new HTTPException(404, { message: "User Not Found" });
}

// Is a route defined in ./groups.ts so auth is already enforced
const trips = new Hono<AppEnv<true>>()
	// List all trips in the current group, newest first (id breaks ties so the order is stable)
	.get("/", validateGroupParam, async (c) => {
		const res = await db
			.select({
				...getColumns(schema.trip),
				count: count(schema.item.id),
				pricedCount: count(schema.item.price),
				incompleteCount: sql<number>`count(case when ${schema.item.id} is not null and (${schema.item.price} is null or not exists (select 1 from ${schema.wantedItem} where ${schema.wantedItem.itemId} = ${schema.item.id})) then 1 end)`,
				totalPrice: sum(schema.item.price).mapWith(Number)
			})
			.from(schema.trip)
			.where(eq(schema.trip.groupId, c.var.groupId))
			.leftJoin(schema.item, eq(schema.trip.id, schema.item.tripId))
			.groupBy(schema.trip.id)
			.orderBy(desc(schema.trip.createdAt), desc(schema.trip.id));

		return c.json(res as PopulatedTrip[]);
	})

	// Getting trip by id
	.get("/:tripId", validateGroupAndTripParam, async (c) => {
		// We know the user must be a part of this group due to the enforceUserInGroup middleware
		const res = await db
			.select({
				...getColumns(schema.trip),
				count: count(schema.item.id),
				pricedCount: count(schema.item.price),
				incompleteCount: sql<number>`count(case when ${schema.item.id} is not null and (${schema.item.price} is null or not exists (select 1 from ${schema.wantedItem} where ${schema.wantedItem.itemId} = ${schema.item.id})) then 1 end)`,
				totalPrice: sum(schema.item.price).mapWith(Number)
			})
			.from(schema.trip)
			.leftJoin(schema.item, eq(schema.trip.id, schema.item.tripId))
			.groupBy(schema.trip.id)
			.where(eq(schema.trip.id, c.var.tripId));

		return c.json(firstOrNotFound(res) as PopulatedTrip);
	})

	// Creating trips
	.post("/", validateGroupParam, zValidator("json", validator.trip), async (c) => {
		const { user } = c.var.session;
		const data = c.req.valid("json");

		await validatePaidById(c.var.groupId, data.paidById);

		const res = await db
			.insert(schema.trip)
			.values({
				...data,
				id: nanoid(),
				groupId: c.var.groupId,
				createdById: user.id
			})
			.returning();

		if (res.length < 1) throw new HTTPException(500, { message: "Trip Not Found" });
		return c.json(res[0] as Trip);
	})

	// Updating trip
	.patch(
		"/:tripId",
		validateGroupAndTripParam,
		zValidator("json", validator.trip.partial()),
		async (c) => {
			const data = c.req.valid("json");
			if (Object.keys(data).length == 0)
				throw new HTTPException(400, { message: "Nothing to update" });

			if (data.paidById !== undefined) await validatePaidById(c.var.groupId, data.paidById);

			// Update the actual trip
			const res = await db
				.update(schema.trip)
				.set(data)
				.where(eq(schema.trip.id, c.var.tripId))
				.returning();

			return c.json(firstOrNotFound(res) as Trip);
		}
	)

	// Unassign items before deleting the trip so they remain on the main shopping list.
	.delete("/:tripId", validateGroupAndTripParam, async (c) => {
		await db.batch([
			db.update(schema.item).set({ tripId: null }).where(eq(schema.item.tripId, c.var.tripId)),
			db.delete(schema.trip).where(eq(schema.trip.id, c.var.tripId))
		]);

		return c.body(null, 204);
	});

export default trips;

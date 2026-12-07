import { Hono } from "hono";
import type { AppEnv } from "../index.ts";
import { db } from "../lib/db.ts";
import { schema } from "@grocery-split/db";
import { validator, type Transaction } from "@grocery-split/validation";
import { eq, and, or, ne, sum, isNotNull, sql } from "drizzle-orm";
import { zValidator } from "../middleware/zValidator.ts";
import {
	validateGroupAndTransactionParam,
	validateGroupParam
} from "../middleware/validateParams.ts";
import { firstOrNotFound } from "../lib/firstOrNotFound.ts";
import { nanoid } from "../lib/nanoid.ts";
import { HTTPException } from "hono/http-exception";
import { calculateBalances, simplifyDebts } from "../lib/balances.ts";

// Payments can be to or from a group member, or someone who left or was removed but still has
// trips, shares or payments in the group, so what they owe or are owed can still be settled
async function validateUserId(groupId: string, userId: string | null | undefined) {
	if (userId === null || userId === undefined) return;

	const [[member], [paidTrip], [share], [payment]] = await Promise.all([
		db
			.select({ id: schema.membership.userId })
			.from(schema.membership)
			.where(and(eq(schema.membership.userId, userId), eq(schema.membership.groupId, groupId))),
		db
			.select({ id: schema.trip.id })
			.from(schema.trip)
			.where(and(eq(schema.trip.paidById, userId), eq(schema.trip.groupId, groupId)))
			.limit(1),
		db
			.select({ id: schema.wantedItem.itemId })
			.from(schema.wantedItem)
			.innerJoin(schema.item, eq(schema.wantedItem.itemId, schema.item.id))
			.where(and(eq(schema.wantedItem.userId, userId), eq(schema.item.groupId, groupId)))
			.limit(1),
		db
			.select({ id: schema.transaction.id })
			.from(schema.transaction)
			.where(
				and(
					eq(schema.transaction.groupId, groupId),
					or(eq(schema.transaction.fromId, userId), eq(schema.transaction.toId, userId))
				)
			)
			.limit(1)
	]);

	if (!member && !paidTrip && !share && !payment)
		throw new HTTPException(404, { message: "Trip Not Found" });
}

// Is a route defined in ./groups.ts so auth is already enforced
const transactions = new Hono<AppEnv<true>>()

	// Current group balances, including payments and former members.
	.get("/grocery-debts", validateGroupParam, async (c) => {
		// As in the original purchase-debt query, sum proportional shares by pair.
		// Use trip payers and share owners directly so former members remain included.
		const wantedItemTotals = db
			.select({ itemId: schema.wantedItem.itemId, total: sum(schema.wantedItem.parts).as("total") })
			.from(schema.wantedItem)
			.groupBy(schema.wantedItem.itemId)
			.as("wantedItemTotals");
		const [purchaseDebts, transactions] = await Promise.all([
			db
				.select({
					toId: schema.trip.paidById,
					fromId: schema.wantedItem.userId,
					cents: sql<number>`SUM(ROUND(${schema.item.price} * 100) * 1.0 * ${schema.wantedItem.parts} / NULLIF(${wantedItemTotals.total}, 0))`
				})
				.from(schema.trip)
				.innerJoin(schema.item, eq(schema.trip.id, schema.item.tripId))
				.innerJoin(schema.wantedItem, eq(schema.item.id, schema.wantedItem.itemId))
				.innerJoin(wantedItemTotals, eq(schema.wantedItem.itemId, wantedItemTotals.itemId))
				.where(
					and(
						eq(schema.trip.groupId, c.var.groupId),
						eq(schema.item.groupId, c.var.groupId),
						isNotNull(schema.trip.paidById),
						isNotNull(schema.item.price),
						ne(schema.wantedItem.userId, schema.trip.paidById)
					)
				)
				.groupBy(schema.trip.paidById, schema.wantedItem.userId),
			db
				.select({
					fromId: schema.transaction.fromId,
					toId: schema.transaction.toId,
					amount: schema.transaction.amount
				})
				.from(schema.transaction)
				.where(eq(schema.transaction.groupId, c.var.groupId))
		]);
		const totals = calculateBalances(
			purchaseDebts.map((debt) => ({ ...debt, toId: debt.toId! })),
			transactions
		);
		return c.json(simplifyDebts(totals));
	})

	// Getting all items in the main list (if ?trip=null), or only a specific trip (?trip=id_here)
	// Sorted with ?sort=createdAt|name|price&order=asc|desc, defaults to oldest first so new items are added to the bottom
	.get("/", validateGroupParam, zValidator("query", validator.transactionSort), async (c) => {
		const { sort, order } = c.req.valid("query");

		const res = await db.query.transaction.findMany({
			where: {
				groupId: c.var.groupId
			},
			orderBy: (item, { asc, desc }) => {
				const direction = order === "asc" ? asc : desc;
				// Transactions with the same value fall back to oldest first (id breaks ties so the order is stable)
				const tiebreak = [asc(item.createdAt), asc(item.id)];

				switch (sort) {
					case "amount":
						return [direction(item.amount), ...tiebreak];
					default:
						return [direction(item.createdAt), direction(item.id)];
				}
			}
		});

		return c.json(res as Transaction[]);
	})

	.get("/:transactionId", validateGroupAndTransactionParam, async (c) => {
		const res = await db.query.transaction.findMany({
			where: {
				id: c.var.transactionId
			}
		});

		return c.json(firstOrNotFound(res, "Transaction Not Found") as Transaction);
	})

	// Create a transaction in a group
	.post("/", validateGroupParam, zValidator("json", validator.transaction), async (c) => {
		const { user } = c.var.session;
		const data = c.req.valid("json");
		if (data.fromId !== user.id)
			throw new HTTPException(403, { message: "Only the payer can record a payment" });

		await Promise.all([
			validateUserId(c.var.groupId, data.fromId),
			validateUserId(c.var.groupId, data.toId)
		]);

		const res = await db
			.insert(schema.transaction)
			.values({
				...data,
				id: nanoid(),
				groupId: c.var.groupId,
				createdById: user.id
			})
			.returning();

		return c.json(firstOrNotFound(res, "Transaction Not Found") as Transaction, 201);
	})

	// Update an transaction's fields.
	.patch(
		"/:transactionId",
		validateGroupAndTransactionParam,
		zValidator("json", validator.transaction.partial()),
		async (c) => {
			const { user } = c.var.session;
			const data = c.req.valid("json");
			if (Object.keys(data).length == 0)
				throw new HTTPException(400, { message: "Nothing to update" });
			if (data.fromId !== undefined && data.fromId !== user.id)
				throw new HTTPException(403, { message: "Only the payer can edit a payment" });

			if (data.fromId !== undefined) await validateUserId(c.var.groupId, data.fromId);
			if (data.toId !== undefined) await validateUserId(c.var.groupId, data.toId);

			const res = await db
				.update(schema.transaction)
				.set(data)
				.where(
					and(
						eq(schema.transaction.id, c.var.transactionId),
						eq(schema.transaction.fromId, user.id)
					)
				)
				.returning();

			if (!res.length)
				throw new HTTPException(403, { message: "Only the payer can edit a payment" });
			return c.json(res[0] as Transaction);
		}
	)

	// Delete a transaction from the group
	.delete("/:transactionId", validateGroupAndTransactionParam, async (c) => {
		const { user } = c.var.session;
		const deleted = await db
			.delete(schema.transaction)
			.where(
				and(eq(schema.transaction.id, c.var.transactionId), eq(schema.transaction.fromId, user.id))
			)
			.returning();
		if (!deleted.length)
			throw new HTTPException(403, { message: "Only the payer can delete a payment" });

		return c.body(null, 204);
	});

export default transactions;

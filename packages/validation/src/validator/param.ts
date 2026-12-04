import z from "zod";
import { idValidator } from "./id.ts";
import { code } from "./invite.ts";

export const groupParams = z.object({
	groupId: idValidator
});

export const groupTripParams = z.object({
	groupId: idValidator,
	tripId: idValidator
});

export const groupItemParams = z.object({
	groupId: idValidator,
	itemId: idValidator
});

export const groupTransactionParams = z.object({
	groupId: idValidator,
	transactionId: idValidator
});

export const groupMemberParams = z.object({
	groupId: idValidator,
	userId: idValidator
});

export const groupCodeParams = z.object({
	groupId: idValidator,
	code
});

export const inviteParams = z.object({
	code
});

export const tripQuery = z.object({
	tripId: idValidator.optional()
});

// How an item list is sorted, defaults to oldest first so new items are added to the bottom
export const itemSort = z.object({
	sort: z.enum(["createdAt", "name", "price"]).default("createdAt"),
	order: z.enum(["asc", "desc"]).default("asc")
});

export type ItemSort = z.infer<typeof itemSort>;

export const itemListQuery = tripQuery.extend(itemSort.shape);

export const transactionSort = z.object({
	sort: z.enum(["createdAt", "amount"]).default("createdAt"),
	order: z.enum(["asc", "desc"]).default("asc")
});

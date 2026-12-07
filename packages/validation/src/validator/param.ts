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

// Default to newest first, while name and price default to ascending.
const itemSortFields = z.object({
	sort: z.enum(["createdAt", "name", "price"]).default("createdAt"),
	order: z.enum(["asc", "desc"]).optional()
});
const withItemSortDefaults = <
	T extends { sort: "createdAt" | "name" | "price"; order?: "asc" | "desc" }
>(
	value: T
) => ({
	...value,
	order: value.order ?? (value.sort === "createdAt" ? ("desc" as const) : ("asc" as const))
});
export const itemSort = itemSortFields.transform(withItemSortDefaults);

export type ItemSort = z.infer<typeof itemSort>;

export const itemListQuery = tripQuery.extend(itemSortFields.shape).transform(withItemSortDefaults);

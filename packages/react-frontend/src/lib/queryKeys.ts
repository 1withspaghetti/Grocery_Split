import type { ItemSort } from "@grocery-split/validation";

// Prefixes group related queries so mutations can invalidate only the data they affect.
const groups = () => ["groups"] as const;
const group = (groupId: string) => [...groups(), groupId] as const;
const trips = (groupId: string) => [...group(groupId), "trips"] as const;
const itemLists = (groupId: string) => [...group(groupId), "itemLists"] as const;
const items = (groupId: string) => [...group(groupId), "items"] as const;
const transactions = (groupId: string) => [...group(groupId), "transactions"] as const;

export const queryKeys = {
	groups,
	group,
	members: (groupId: string) => [...group(groupId), "members"] as const,
	invites: (groupId: string) => [...group(groupId), "invites"] as const,
	trips,
	trip: (groupId: string, tripId?: string) => [...trips(groupId), tripId] as const,
	itemLists,
	itemList: (groupId: string, tripId: string | undefined, { sort, order }: ItemSort) =>
		[...itemLists(groupId), tripId, sort, order] as const,
	items,
	item: (groupId: string, itemId: string) => [...items(groupId), itemId] as const,
	transactions,
	balances: (groupId: string) => [...transactions(groupId), "grocery-debts"] as const
};

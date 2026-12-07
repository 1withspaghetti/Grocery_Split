import { queryOptions } from "@tanstack/react-query";
import { DetailedError, parseResponse } from "hono/client";
import { client } from "@/lib/client";
import { queryKeys } from "@/lib/queryKeys";
import { validator, type ItemSort } from "@grocery-split/validation";

const groups = client.api.groups;
const group = groups[":groupId"];

export const groupsQuery = queryOptions({
	queryKey: queryKeys.groups(),
	queryFn: () => parseResponse(groups.$get())
});

export const groupQuery = (groupId: string) =>
	queryOptions({
		queryKey: queryKeys.group(groupId),
		queryFn: () => parseResponse(group.$get({ param: { groupId } }))
	});

export const membersQuery = (groupId: string) =>
	queryOptions({
		queryKey: queryKeys.members(groupId),
		queryFn: () => parseResponse(group.members.$get({ param: { groupId } }))
	});

export const tripsQuery = (groupId: string) =>
	queryOptions({
		queryKey: queryKeys.trips(groupId),
		queryFn: () => parseResponse(group.trips.$get({ param: { groupId } }))
	});

export const tripQuery = (groupId: string, tripId?: string) =>
	queryOptions({
		queryKey: queryKeys.trip(groupId, tripId),
		enabled: tripId !== undefined,
		queryFn: () =>
			parseResponse(group.trips[":tripId"].$get({ param: { groupId, tripId: tripId! } }))
	});

export const itemsQuery = (
	groupId: string,
	tripId?: string,
	{ sort, order }: ItemSort = validator.itemSort.parse({})
) =>
	queryOptions({
		queryKey: queryKeys.itemList(groupId, tripId, { sort, order }),
		queryFn: () =>
			parseResponse(group.items.$get({ param: { groupId }, query: { tripId, sort, order } }))
	});

export const itemQuery = (groupId: string, itemId: string) =>
	queryOptions({
		queryKey: queryKeys.item(groupId, itemId),
		queryFn: () => parseResponse(group.items[":itemId"].$get({ param: { groupId, itemId } }))
	});

export const transactionsQuery = (groupId: string) =>
	queryOptions({
		queryKey: queryKeys.transactions(groupId),
		queryFn: () =>
			parseResponse(
				group.transactions.$get({ param: { groupId }, query: validator.transactionSort.parse({}) })
			)
	});

export const balancesQuery = (groupId: string) =>
	queryOptions({
		queryKey: queryKeys.balances(groupId),
		queryFn: () => parseResponse(group.transactions["grocery-debts"].$get({ param: { groupId } }))
	});

// The API sends { message } with its errors, use that when it's there
export function errorMessage(error: Error) {
	if (error instanceof DetailedError) {
		const data = error.detail?.data as { message?: string } | undefined;
		if (data?.message) return data.message;
	}
	return "Something went wrong. Try again.";
}

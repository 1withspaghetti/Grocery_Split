import type { QueryClient } from "@tanstack/react-query";
import { queryKeys } from "@/lib/queryKeys";

// Item lists and individual items have separate prefixes.
export async function invalidateItems(client: QueryClient, groupId: string) {
	await Promise.all([
		client.invalidateQueries({ queryKey: queryKeys.itemLists(groupId) }),
		client.invalidateQueries({ queryKey: queryKeys.items(groupId) })
	]);
}

// Trip summaries include item totals. Mark them stale without refetching the trip header
// on every item edit; they will refresh when next observed.
export function invalidateTripSummaries(
	client: QueryClient,
	groupId: string,
	{ deferred = false }: { deferred?: boolean } = {}
) {
	return client.invalidateQueries({
		queryKey: queryKeys.trips(groupId),
		refetchType: deferred ? "none" : "active"
	});
}

export function invalidateBalances(
	client: QueryClient,
	groupId: string,
	{ deferred = false }: { deferred?: boolean } = {}
) {
	return client.invalidateQueries({
		queryKey: queryKeys.balances(groupId),
		exact: true,
		refetchType: deferred ? "none" : "active"
	});
}

export async function invalidateItemChange(client: QueryClient, groupId: string) {
	await Promise.all([
		invalidateItems(client, groupId),
		invalidateTripSummaries(client, groupId, { deferred: true }),
		invalidateBalances(client, groupId, { deferred: true })
	]);
}

export async function invalidateTripChange(
	client: QueryClient,
	groupId: string,
	{
		affectsItems = false,
		affectsBalances = false
	}: {
		affectsItems?: boolean;
		affectsBalances?: boolean;
	} = {}
) {
	await Promise.all([
		invalidateTripSummaries(client, groupId),
		...(affectsItems ? [invalidateItems(client, groupId)] : []),
		...(affectsBalances ? [invalidateBalances(client, groupId)] : [])
	]);
}

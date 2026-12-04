import { useState } from "react";
import { useParams, useSearchParams } from "react-router";
import { CircleX, List, ListChecks, Loader2, Table2 } from "lucide-react";
import { Card } from "@/components/ui/card";
import AddButton from "@/components/AddButton";
import EmptyState from "@/components/EmptyState";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { parseResponse } from "hono/client";
import DeleteConfirmationDialog from "@/components/DeleteConfirmationDialog";
import { client } from "@/lib/client";
import ShoppingList from "@/components/ShoppingList";
import ShoppingTable from "@/components/ShoppingTable";
import InlineItemForm from "@/components/InlineItemForm";
import ItemSortSelect from "@/components/ItemSortSelect";
import { errorMessage, itemsQuery } from "@/lib/queries";
import { validator, type ItemSort, type PopulatedItem } from "@grocery-split/validation";

const VIEW_STORAGE_KEY = "shopping-list-view";

function readViewPreference(): "list" | "table" {
	try {
		return localStorage.getItem(VIEW_STORAGE_KEY) === "table" ? "table" : "list";
	} catch {
		return "list";
	}
}

function GroupShoppingList() {
	const { groupId, tripId } = useParams();
	const showPrice = tripId !== undefined;
	const [view, setView] = useState<"list" | "table">(readViewPreference);
	const [editor, setEditor] = useState<string | "new" | null>(null);
	const adding = editor === "new";
	const queryClient = useQueryClient();
	const [deletingItem, setDeletingItem] = useState<PopulatedItem | null>(null);
	const deletion = useMutation({
		mutationFn: (item: PopulatedItem) =>
			parseResponse(
				client.api.groups[":groupId"].items[":itemId"].$delete({
					param: { groupId: groupId!, itemId: item.id }
				})
			),
		onSuccess: () => {
			void queryClient.invalidateQueries({ queryKey: ["groups", groupId] });
			setDeletingItem(null);
			setEditor(null);
		}
	});
	function requestDelete(item: PopulatedItem) {
		deletion.reset();
		setDeletingItem(item);
	}

	// The sort is kept in the url (?sort=name&order=asc) so it survives a refresh
	const [searchParams, setSearchParams] = useSearchParams();
	const parsedSort = validator.itemSort.safeParse(Object.fromEntries(searchParams));
	// Invalid links, and price on the main list (where prices are hidden), fall back to the default sort
	const sort =
		parsedSort.success && (showPrice || parsedSort.data.sort !== "price")
			? parsedSort.data
			: validator.itemSort.parse({});

	function setSort({ sort, order }: ItemSort) {
		setSearchParams(
			(params) => {
				params.set("sort", sort);
				params.set("order", order);
				return params;
			},
			{ replace: true }
		);
	}

	const items = useQuery(itemsQuery(groupId!, tripId, sort));

	return (
		<section
			aria-label={tripId ? "Trip items" : "Group shopping list"}
			className="flex flex-1 flex-col gap-4">
			<p className="text-sm text-muted-foreground">
				Changing who paid or an item's price, shares, or trip can recalculate balances even after
				payments have been recorded; table edits save automatically.
			</p>
			{items.isSuccess && (
				<div className="flex items-center justify-between gap-2">
					<div
						role="group"
						aria-label="View mode"
						className="flex shrink-0 rounded-xl bg-input/50 p-1">
						{(
							[
								["list", List],
								["table", Table2]
							] as const
						).map(([mode, Icon]) => (
							<button
								key={mode}
								type="button"
								aria-label={`${mode === "list" ? "List" : "Table"} view`}
								aria-pressed={mode === view}
								onClick={() => {
									setView(mode);
									try {
										localStorage.setItem(VIEW_STORAGE_KEY, mode);
									} catch {
										// The view still works when browser storage is unavailable.
									}
									setEditor(null);
								}}
								title={`${mode === "table" ? "Table" : "List"} view`}
								className={`flex size-8 items-center justify-center rounded-lg focus-visible:outline-2 focus-visible:outline-ring ${mode === view ? "bg-background text-foreground shadow-sm" : "text-muted-foreground"}`}>
								<Icon aria-hidden="true" className="size-4" />
							</button>
						))}
					</div>
					<ItemSortSelect value={sort} onChange={setSort} showPrice={showPrice} />
				</div>
			)}
			{!items.isLoading ? (
				items.isSuccess ? (
					items.data.length || adding ? (
						view === "table" ? (
							<ShoppingTable
								groupId={groupId!}
								tripId={tripId}
								items={items.data}
								adding={adding}
								onDone={() => setEditor(null)}
								onDelete={requestDelete}
							/>
						) : (
							<ShoppingList
								groupId={groupId!}
								tripId={tripId}
								items={items.data}
								displayField={showPrice ? "price" : "quantity"}
								editingItemId={editor === "new" ? undefined : (editor ?? undefined)}
								onEdit={(itemId) => setEditor(itemId || null)}
								onDelete={requestDelete}
								confirmingDelete={deletingItem !== null}
								createRow={
									adding ? (
										<InlineItemForm
											groupId={groupId!}
											tripId={tripId}
											onCancel={() => setEditor(null)}
										/>
									) : undefined
								}
							/>
						)
					) : (
						<EmptyState icon={ListChecks} title="No items yet" />
					)
				) : (
					<Card className="items-center gap-3 rounded-2xl px-6 py-12 text-center shadow-sm">
						<CircleX aria-hidden="true" className="size-8 text-primary" />
						<h3 className="text-lg font-semibold">
							Error fetching data: {items.error?.message || "Unknown Error"}
						</h3>
					</Card>
				)
			) : (
				<Card className="items-center gap-3 rounded-2xl px-6 py-12 text-center shadow-sm">
					<Loader2 aria-hidden="true" className="size-8 text-primary" />
					<h3 className="text-lg font-semibold">Loading...</h3>
				</Card>
			)}
			<DeleteConfirmationDialog
				open={deletingItem !== null}
				onOpenChange={(open) => {
					if (!open) setDeletingItem(null);
				}}
				title="Delete item?"
				description={`Delete ${deletingItem?.name ?? "this item"}? If it is on a paid trip, the purchase will no longer count toward balances, but recorded payments will remain. Balances may reverse. This cannot be undone.`}
				confirmLabel="Delete item"
				pending={deletion.isPending}
				error={deletion.error ? errorMessage(deletion.error) : undefined}
				onConfirm={() => {
					if (deletingItem) deletion.mutate(deletingItem);
				}}
			/>
			<AddButton label="Add an item" disabled={editor !== null} onClick={() => setEditor("new")} />
		</section>
	);
}

export default GroupShoppingList;

import { invalidateItemChange } from "@/lib/invalidation";
import { Fragment, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { parseResponse } from "hono/client";
import { validator, type PopulatedItem } from "@grocery-split/validation";
import { Button } from "@/components/ui/button";
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow
} from "@/components/ui/table";
import { client } from "@/lib/client";
import { formatPriceInput } from "@/lib/utils";
import { errorMessage, membersQuery, tripsQuery } from "@/lib/queries";
import { useEditorGuard } from "@/hooks/useEditorGuard";
import AutosaveItemRow from "@/components/AutosaveItemRow";
import { ItemTableCells, ItemSharesCell, type ItemValues } from "@/components/ItemTableCells";

type Draft = ItemValues & { shares: Record<string, number> };
type NewItem = ReturnType<typeof validator.item.parse>;
function makeDraft(tripId?: string): Draft {
	return {
		name: "",
		quantity: "",
		price: "",
		notes: "",
		tripId: tripId ?? "",
		shares: {}
	};
}
function sameDraft(a: Draft, b: Draft) {
	return (
		a.name === b.name &&
		a.quantity === b.quantity &&
		a.price === b.price &&
		a.notes === b.notes &&
		a.tripId === b.tripId &&
		JSON.stringify(Object.entries(a.shares).sort(([x], [y]) => x.localeCompare(y))) ===
			JSON.stringify(Object.entries(b.shares).sort(([x], [y]) => x.localeCompare(y)))
	);
}
export default function ShoppingTable({
	groupId,
	tripId,
	items,
	adding,
	onDone,
	onDelete
}: {
	groupId: string;
	tripId?: string;
	items: PopulatedItem[];
	adding: boolean;
	onDone: () => void;
	onDelete: (item: PopulatedItem) => void;
}) {
	const queryClient = useQueryClient();
	const members = useQuery(membersQuery(groupId));
	const trips = useQuery(tripsQuery(groupId));
	const [draft, setDraft] = useState<Draft>(() => makeDraft(tripId));
	const [error, setError] = useState("");
	const savedId = useRef<string | undefined>(undefined);
	const savedFields = useRef<NewItem | undefined>(undefined);
	const [initialDraft, setInitialDraft] = useState(() => makeDraft(tripId));
	function cancel() {
		setError("");
		savedId.current = undefined;
		savedFields.current = undefined;
		setDraft(makeDraft(tripId));
		setInitialDraft(makeDraft(tripId));
		onDone();
	}
	function update(patch: Partial<Draft>) {
		setDraft((current) => ({ ...current, ...patch }));
	}
	const save = useMutation({
		mutationFn: async () => {
			const json = validator.item.parse({
				name: draft.name.trim(),
				quantity: draft.quantity.trim() || null,
				notes: draft.notes.trim() || null,
				price: draft.price.trim() ? Number(formatPriceInput(draft.price)) : null,
				tripId: draft.tripId || null
			});
			const shares = validator.itemShares.parse(
				Object.entries(draft.shares).map(([userId, parts]) => ({ userId, parts }))
			);
			if (savedId.current && savedFields.current) {
				const previous = savedFields.current;
				const changed = Object.fromEntries(
					Object.entries(json).filter(([key, value]) => previous[key as keyof NewItem] !== value)
				);
				if (Object.keys(changed).length) {
					await parseResponse(
						client.api.groups[":groupId"].items[":itemId"].$patch({
							param: { groupId, itemId: savedId.current },
							json: changed
						})
					);
					savedFields.current = json;
				}
			} else {
				const saved = await parseResponse(
					client.api.groups[":groupId"].items.$post({ param: { groupId }, json })
				);
				savedId.current = saved.id;
				savedFields.current = json;
			}
			await parseResponse(
				client.api.groups[":groupId"].items[":itemId"].shares.$put({
					param: { groupId, itemId: savedId.current },
					json: shares
				})
			);
		},
		onSuccess: () => {
			void invalidateItemChange(queryClient, groupId);
			cancel();
		},
		onError: (reason) => setError(errorMessage(reason))
	});
	const { announcement } = useEditorGuard(
		adding,
		!sameDraft(draft, initialDraft),
		save.isPending,
		cancel
	);
	function submit() {
		if (!draft.name.trim()) {
			setError("Enter an item name.");
			return;
		}
		if (
			!validator.item.safeParse({
				name: draft.name.trim(),
				quantity: draft.quantity.trim() || null,
				notes: draft.notes.trim() || null,
				price: draft.price.trim() ? Number(formatPriceInput(draft.price)) : null,
				tripId: draft.tripId || null
			}).success
		) {
			setError("Enter a valid price between 0 and 99,999.");
			return;
		}
		if (
			!validator.itemShares.safeParse(
				Object.entries(draft.shares).map(([userId, parts]) => ({ userId, parts }))
			).success
		) {
			setError("Enter a valid share count for each selected member.");
			return;
		}
		setError("");
		save.mutate();
	}
	function newItemRow() {
		return (
			<Fragment>
				<TableRow
					data-active-editor
					className="bg-muted/30"
					onKeyDown={(event) => {
						if (
							event.key === "Enter" &&
							event.target instanceof HTMLInputElement &&
							event.currentTarget.contains(event.target)
						) {
							event.preventDefault();
							if (!save.isPending) submit();
						}
					}}>
					<ItemTableCells
						label="New item"
						values={draft}
						trips={trips.data ?? []}
						disabled={save.isPending}
						onChange={(field, value) => update({ [field]: value })}
						onBlur={(field, value) => {
							if (field === "price") update({ price: formatPriceInput(value) });
						}}
					/>
					<ItemSharesCell
						label="New item"
						members={members.data ?? []}
						shares={draft.shares}
						disabled={save.isPending}
						activeEditor
						onChange={(shares) => update({ shares })}
					/>
					<TableCell />
				</TableRow>
				<TableRow data-active-editor className="border-0 hover:bg-transparent">
					<TableCell colSpan={7} className="p-0">
						<div
							role="group"
							aria-label="Editing new item"
							className="sticky left-0 flex w-[100cqw] max-w-full flex-col items-center gap-2 bg-background p-3">
							<span className="sr-only" role="status">
								{announcement}
							</span>
							<div className="flex justify-center gap-2">
								<Button
									data-editor-action
									type="button"
									variant="ghost"
									onClick={cancel}
									disabled={save.isPending}>
									Cancel
								</Button>
								<Button data-editor-action type="button" onClick={submit} disabled={save.isPending}>
									{save.isPending ? "Adding…" : "Add"}
								</Button>
							</div>
							{error && (
								<p role="alert" className="text-center text-sm text-destructive">
									{error}
								</p>
							)}
						</div>
					</TableCell>
				</TableRow>
			</Fragment>
		);
	}
	return (
		<div className="@container min-w-0">
			<Table className="w-full min-w-[48rem] table-fixed text-xs sm:text-sm [&_th:not(:last-child)]:border-r [&_td:not(:last-child)]:border-r">
				<TableHeader>
					<TableRow>
						<TableHead className="w-[19%]">Name</TableHead>
						<TableHead className="w-[13%]">Quantity</TableHead>
						<TableHead className="w-[10%]">Price</TableHead>
						<TableHead className="w-[15%]">Notes</TableHead>
						<TableHead className="w-[20%]">Trip</TableHead>
						<TableHead className="w-[17%]">Shares</TableHead>
						<TableHead className="w-[6%]">
							<span className="sr-only">Actions</span>
						</TableHead>
					</TableRow>
				</TableHeader>
				<TableBody>
					{adding && newItemRow()}
					{items.map((item) => (
						<AutosaveItemRow
							key={item.id}
							groupId={groupId}
							item={item}
							onDelete={() => onDelete(item)}
							members={members.data ?? []}
							trips={trips.data ?? []}
						/>
					))}
				</TableBody>
			</Table>
		</div>
	);
}

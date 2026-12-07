import { invalidateItemChange } from "@/lib/invalidation";
import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { parseResponse } from "hono/client";
import { validator, type PopulatedItem, type User } from "@grocery-split/validation";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { TableCell, TableRow } from "@/components/ui/table";
import {
	ItemTableCells,
	ItemSharesCell,
	type ItemField,
	type ItemValues
} from "@/components/ItemTableCells";
import { client } from "@/lib/client";
import { formatPriceInput } from "@/lib/utils";

// Serialize saves for each field so an older request cannot finish after a newer one.
const pending = new Map<string, Promise<void>>();
function enqueue(key: string, save: () => Promise<void>) {
	const next = (pending.get(key) ?? Promise.resolve()).catch(() => {}).then(save);
	pending.set(key, next);
	void next
		.finally(() => {
			if (pending.get(key) === next) pending.delete(key);
		})
		.catch(() => {});
}

function valuesFor(item: PopulatedItem): ItemValues {
	return {
		name: item.name,
		quantity: item.quantity ?? "",
		price: item.price == null ? "" : formatPriceInput(item.price.toString()),
		notes: item.notes ?? "",
		tripId: item.tripId ?? ""
	};
}

function sharesFor(item: PopulatedItem): Record<string, number> {
	return Object.fromEntries(item.wantedBy.map((share) => [share.userId, share.parts]));
}

export default function AutosaveItemRow({
	groupId,
	item,
	onDelete,
	members,
	trips
}: {
	groupId: string;
	item: PopulatedItem;
	onDelete: () => void;
	members: User[];
	trips: { id: string; name: string }[];
}) {
	const queryClient = useQueryClient();
	const [values, setValues] = useState(() => valuesFor(item));
	const [shares, setShares] = useState(() => sharesFor(item));
	const savedValues = useRef(valuesFor(item));
	const savedShares = useRef(sharesFor(item));
	const editing = useRef(new Set<ItemField>());
	const dirty = useRef(new Set<ItemField>());
	const revisions = useRef<Partial<Record<ItemField, number>>>({});
	const sharesDirty = useRef(false);
	const sharesRevision = useRef(0);
	const sharesEditing = useRef(false);
	useEffect(() => {
		const incoming = valuesFor(item);
		for (const field of Object.keys(incoming) as ItemField[]) {
			if (!editing.current.has(field) && !dirty.current.has(field)) {
				savedValues.current[field] = incoming[field];
			}
		}
		setValues((current) => {
			const updated = { ...current };
			for (const field of Object.keys(incoming) as ItemField[]) {
				if (!editing.current.has(field) && !dirty.current.has(field))
					updated[field] = incoming[field];
			}
			return updated;
		});
		if (!sharesEditing.current && !sharesDirty.current) {
			savedShares.current = sharesFor(item);
			setShares(savedShares.current);
		}
	}, [item]);

	function saveField(field: ItemField, raw: string) {
		editing.current.delete(field);
		if (field === "price") {
			raw = formatPriceInput(raw);
			setValues((current) => ({ ...current, price: raw }));
		}
		if (!dirty.current.has(field)) return;
		const value =
			field === "name"
				? raw.trim()
				: field === "price"
					? raw.trim()
						? Number(raw)
						: null
					: raw.trim() || null;
		const json = { [field]: value };
		const valid = validator.item.partial().safeParse(json).success;
		const key = `${groupId}:${item.id}:${field}`;
		const revision = revisions.current[field];
		enqueue(key, async () => {
			try {
				if (!valid) throw new Error("Invalid field");
				const saved = await parseResponse(
					client.api.groups[":groupId"].items[":itemId"].$patch({
						param: { groupId, itemId: item.id },
						json
					})
				);
				savedValues.current[field] = valuesFor({ ...item, ...saved })[field];
			} catch {
				if (valid) {
					try {
						const latest = await parseResponse(
							client.api.groups[":groupId"].items[":itemId"].$get({
								param: { groupId, itemId: item.id }
							})
						);
						savedValues.current[field] = valuesFor(latest)[field];
					} catch {
						// Keep the last confirmed value if the server cannot be reached.
					}
				}
				if (revisions.current[field] === revision) {
					dirty.current.delete(field);
					setValues((current) => ({ ...current, [field]: savedValues.current[field] }));
				}
				return;
			}
			if (revisions.current[field] === revision) dirty.current.delete(field);
			await invalidateItemChange(queryClient, groupId);
		});
	}

	function saveShares(nextShares: Record<string, number>) {
		if (!sharesDirty.current) return;
		const json = Object.entries(nextShares).map(([userId, parts]) => ({ userId, parts }));
		const valid = validator.itemShares.safeParse(json).success;
		const revision = sharesRevision.current;
		enqueue(`${groupId}:${item.id}:shares`, async () => {
			try {
				if (!valid) throw new Error("Invalid shares");
				const saved = await parseResponse(
					client.api.groups[":groupId"].items[":itemId"].shares.$put({
						param: { groupId, itemId: item.id },
						json
					})
				);
				savedShares.current = Object.fromEntries(saved.map(({ userId, parts }) => [userId, parts]));
			} catch {
				if (valid) {
					try {
						const latest = await parseResponse(
							client.api.groups[":groupId"].items[":itemId"].shares.$get({
								param: { groupId, itemId: item.id }
							})
						);
						savedShares.current = Object.fromEntries(
							latest.map(({ userId, parts }) => [userId, parts])
						);
					} catch {
						// Keep the last confirmed split if the server cannot be reached.
					}
				}
				if (sharesRevision.current === revision) {
					sharesDirty.current = false;
					setShares(savedShares.current);
				}
				return;
			}
			if (sharesRevision.current === revision) sharesDirty.current = false;
			await invalidateItemChange(queryClient, groupId);
		});
	}
	return (
		<TableRow
			onKeyDown={(event) => {
				if (!event.currentTarget.contains(event.target as Node)) return;
				if (event.target instanceof HTMLInputElement && event.key === "Enter") {
					event.preventDefault();
					event.target.blur();
					return;
				}
				if (event.key !== "Tab") return;
				const controls = Array.from(
					event.currentTarget.querySelectorAll<HTMLElement>(
						"input:not(:disabled), select:not(:disabled), button:not(:disabled)"
					)
				);
				const index = controls.indexOf(event.target as HTMLElement);
				if ((!event.shiftKey && index === controls.length - 1) || (event.shiftKey && index === 0)) {
					event.preventDefault();
					(event.shiftKey ? controls[controls.length - 1] : controls[0])?.focus();
				}
			}}>
			<ItemTableCells
				label={item.name}
				values={values}
				trips={trips}
				onFocus={(field) => editing.current.add(field)}
				onChange={(field, value) => {
					dirty.current.add(field);
					revisions.current[field] = (revisions.current[field] ?? 0) + 1;
					setValues((current) => ({ ...current, [field]: value }));
				}}
				onBlur={saveField}
			/>
			<ItemSharesCell
				label={item.name}
				members={members}
				shares={shares}
				onChange={(next) => {
					sharesDirty.current = true;
					sharesRevision.current++;
					setShares(next);
				}}
				onOpenChange={(open) => {
					sharesEditing.current = open;
					if (!open) saveShares(shares);
				}}
			/>
			<TableCell className="px-1 text-center">
				<Button
					type="button"
					variant="ghost"
					size="icon"
					className="size-8 text-destructive"
					aria-label={`Delete ${item.name}`}
					title={`Delete ${item.name}`}
					onClick={onDelete}>
					<Trash2 aria-hidden="true" className="size-4" />
				</Button>
			</TableCell>
		</TableRow>
	);
}

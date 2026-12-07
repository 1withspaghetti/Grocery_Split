import { invalidateItemChange } from "@/lib/invalidation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { parseResponse } from "hono/client";
import { validator, type PopulatedItem } from "@grocery-split/validation";
import { Minus } from "lucide-react";
import ShareMemberPicker from "@/components/ShareMemberPicker";
import { FormerMemberAvatar, UserAvatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { TableCell, TableRow } from "@/components/ui/table";
import { client } from "@/lib/client";
import { formatPriceInput } from "@/lib/utils";
import { errorMessage, membersQuery, tripsQuery } from "@/lib/queries";
import { useEditorGuard } from "@/hooks/useEditorGuard";

interface InlineItemFormProps {
	groupId: string;
	tripId?: string;
	onCancel: () => void;
	item?: PopulatedItem;
	onDelete?: () => void;
	confirmingDelete?: boolean;
}

function InlineItemForm({
	groupId,
	tripId,
	onCancel,
	item,
	onDelete,
	confirmingDelete
}: InlineItemFormProps) {
	const queryClient = useQueryClient();
	const { data: members } = useQuery(membersQuery(groupId));
	const { data: trips } = useQuery(tripsQuery(groupId));
	const input = useRef<HTMLInputElement>(null);
	const editing = item !== undefined;
	const [initialItem] = useState(item);
	const [name, setName] = useState(item?.name ?? "");
	const [quantity, setQuantity] = useState(item?.quantity ?? "");
	const initialPrice =
		initialItem?.price == null ? "" : formatPriceInput(initialItem.price.toString());
	const [price, setPrice] = useState(initialPrice);
	const [notes, setNotes] = useState(item?.notes ?? "");
	const [selectedTripId, setSelectedTripId] = useState(item?.tripId ?? tripId ?? "");
	const [error, setError] = useState("");
	const [split, setSplit] = useState<Record<string, { selected: boolean; parts: number }>>(() =>
		Object.fromEntries(
			item?.wantedBy.map((share) => [share.userId, { selected: true, parts: share.parts }]) ?? []
		)
	);

	useEffect(() => input.current?.focus(), []);
	const sharedMembers = (members ?? []).filter((member) => split[member.id]?.selected ?? false);
	// People who left or were removed keep their share, so saving doesn't change what everyone else pays
	const formerShareIds = members
		? Object.keys(split).filter(
				(id) => split[id].selected && !members.some((member) => member.id === id)
			)
		: [];
	const sharedPeople = [
		...sharedMembers.map((member) => ({ id: member.id, name: member.name, user: member })),
		...formerShareIds.map((id) => ({ id, name: "Former member", user: undefined }))
	];
	const itemShares = sharedPeople.map((person) => ({
		userId: person.id,
		parts: split[person.id]?.parts ?? 1
	}));
	const totalParts = itemShares.reduce((total, share) => total + share.parts, 0);
	const unsharedMembers = (members ?? []).filter(
		(member) => !(split[member.id]?.selected ?? false)
	);

	function itemJson() {
		return {
			name: name.trim(),
			quantity: quantity.trim() || null,
			notes: notes.trim() || null,
			price: price.trim() ? Number(formatPriceInput(price)) : null,
			tripId: selectedTripId || null
		};
	}

	const save = useMutation({
		mutationFn: async () => {
			const json = validator.item.parse(itemJson());
			const shares = validator.itemShares.parse(itemShares);
			if (item) {
				const initial = {
					name: initialItem!.name,
					quantity: initialItem!.quantity,
					notes: initialItem!.notes,
					price: initialItem!.price,
					tripId: initialItem!.tripId
				};
				const changed = Object.fromEntries(
					Object.entries(json).filter(
						([key, value]) => initial[key as keyof typeof initial] !== value
					)
				);
				if (Object.keys(changed).length) {
					await parseResponse(
						client.api.groups[":groupId"].items[":itemId"].$patch({
							param: { groupId, itemId: item.id },
							json: changed
						})
					);
				}
				const originalShares = initialItem!.wantedBy
					.map(({ userId, parts }) => ({ userId, parts }))
					.sort((a, b) => a.userId.localeCompare(b.userId));
				const updatedShares = [...shares].sort((a, b) => a.userId.localeCompare(b.userId));
				if (JSON.stringify(originalShares) !== JSON.stringify(updatedShares)) {
					await parseResponse(
						client.api.groups[":groupId"].items[":itemId"].shares.$put({
							param: { groupId, itemId: item.id },
							json: shares
						})
					);
				}
			} else {
				const saved = await parseResponse(
					client.api.groups[":groupId"].items.$post({ param: { groupId }, json })
				);
				await parseResponse(
					client.api.groups[":groupId"].items[":itemId"].shares.$put({
						param: { groupId, itemId: saved.id },
						json: shares
					})
				);
			}
		},
		onSuccess: () => {
			void invalidateItemChange(queryClient, groupId);
			onCancel();
		},
		onError: (reason) => setError(errorMessage(reason))
	});
	const currentShares = Object.entries(split)
		.filter(([, share]) => share.selected)
		.map(([id, share]) => [id, share.parts])
		.sort(([a], [b]) => String(a).localeCompare(String(b)));
	const initialShares = (initialItem?.wantedBy ?? [])
		.map((share) => [share.userId, share.parts])
		.sort(([a], [b]) => String(a).localeCompare(String(b)));
	const dirty =
		name !== (initialItem?.name ?? "") ||
		quantity !== (initialItem?.quantity ?? "") ||
		price !== initialPrice ||
		notes !== (initialItem?.notes ?? "") ||
		selectedTripId !== (initialItem?.tripId ?? tripId ?? "") ||
		JSON.stringify(currentShares) !== JSON.stringify(initialShares);
	const { announcement } = useEditorGuard(!confirmingDelete, dirty, save.isPending, onCancel);

	function submit(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		if (!validator.item.safeParse(itemJson()).success) {
			setError("Enter an item name and a valid price.");
			return;
		}
		if (!members?.length) {
			setError("Unable to load group members. Try again.");
			return;
		}
		if (!validator.itemShares.safeParse(itemShares).success) {
			setError("Enter a valid share count for each selected member.");
			return;
		}
		setError("");
		save.mutate();
	}

	return (
		<TableRow data-active-editor className="border-0 hover:bg-transparent">
			<TableCell colSpan={3} className="p-2 sm:p-3">
				<Card
					role="dialog"
					aria-modal="true"
					aria-label={editing ? `Edit ${item.name}` : "Add an item"}
					className="gap-0 overflow-hidden rounded-2xl p-0 shadow-sm ring-1 ring-foreground/10">
					<form className="flex flex-col gap-3 p-3 sm:gap-4 sm:p-5" onSubmit={submit}>
						<span className="sr-only" role="status">
							{announcement}
						</span>
						<div className="flex flex-col gap-1.5">
							<label htmlFor="inline-item-name" className="text-sm font-semibold">
								Name
							</label>
							<Input
								id="inline-item-name"
								ref={input}
								disabled={save.isPending}
								value={name}
								onChange={(event) => setName(event.target.value)}
								placeholder="Oat milk"
								maxLength={128}
								className="h-11 rounded-xl"
							/>
						</div>
						<div className="flex flex-col gap-1.5">
							<label htmlFor="inline-item-quantity" className="text-sm font-semibold">
								Quantity
							</label>
							<Input
								id="inline-item-quantity"
								disabled={save.isPending}
								value={quantity}
								onChange={(event) => setQuantity(event.target.value)}
								placeholder="2 cartons"
								maxLength={128}
								className="h-11 rounded-xl"
							/>
						</div>
						<div className="flex flex-col gap-1.5">
							<label htmlFor="inline-item-price" className="text-sm font-semibold">
								Price
							</label>
							<Input
								id="inline-item-price"
								disabled={save.isPending}
								value={price}
								onChange={(event) => setPrice(event.target.value)}
								onBlur={(event) => setPrice(formatPriceInput(event.target.value))}
								inputMode="decimal"
								className="h-11 rounded-xl"
							/>
						</div>
						<div className="flex flex-col gap-1.5">
							<label htmlFor="inline-item-notes" className="text-sm font-semibold">
								Notes
							</label>
							<Input
								id="inline-item-notes"
								disabled={save.isPending}
								value={notes}
								onChange={(event) => setNotes(event.target.value)}
								maxLength={1024}
								className="h-11 rounded-xl"
							/>
						</div>
						<fieldset
							disabled={save.isPending}
							className="-mx-3 bg-muted/40 px-3 py-3 sm:-mx-5 sm:px-5 sm:py-4">
							<legend className="sr-only">Shares</legend>
							<div className="mb-2">
								<div className="text-sm font-semibold">Shares</div>
								<p className="text-xs text-muted-foreground">
									Share count sets each person's percentage.
								</p>
							</div>
							<div className="mb-2">
								<ShareMemberPicker
									members={unsharedMembers}
									onAdd={(id) =>
										setSplit((current) => ({
											...current,
											[id]: { selected: true, parts: 1 }
										}))
									}
								/>
							</div>
							<div className="grid gap-2">
								{sharedPeople.map((member) => {
									const share = split[member.id]!;
									const percentage = totalParts ? Math.round((share.parts / totalParts) * 100) : 0;
									return (
										<label
											key={member.id}
											className="flex min-w-0 w-full items-center gap-2 overflow-hidden rounded-xl bg-background px-3 py-2 text-sm shadow-sm">
											{member.user ? (
												<UserAvatar user={member.user} size="sm" />
											) : (
												<FormerMemberAvatar size="sm" />
											)}
											<span className="min-w-0 flex-1 truncate">{member.name}</span>
											<Input
												type="number"
												min={1}
												max={99}
												step={1}
												inputMode="numeric"
												value={share.parts}
												onChange={(event) =>
													setSplit((current) => ({
														...current,
														[member.id]: {
															...share,
															parts: Math.min(
																99,
																Math.max(1, Math.floor(Number(event.target.value)) || 1)
															)
														}
													}))
												}
												aria-label={`Shares for ${member.name}`}
												className="h-9 w-14 shrink-0 rounded-lg px-1 text-center"
											/>
											<span className="w-9 shrink-0 text-right text-xs font-medium text-muted-foreground">
												{percentage}%
											</span>
											<Button
												type="button"
												variant="ghost"
												size="icon"
												className="size-9 shrink-0 text-muted-foreground"
												aria-label={`Remove ${member.name}`}
												title={`Remove ${member.name}`}
												onClick={() =>
													setSplit((current) => ({
														...current,
														[member.id]: { ...share, selected: false }
													}))
												}>
												<Minus aria-hidden="true" className="size-4" />
											</Button>
										</label>
									);
								})}
							</div>
							{sharedPeople.length === 0 && (
								<p className="py-2 text-center text-sm text-muted-foreground">
									No one is sharing this item yet.
								</p>
							)}
						</fieldset>
						<div className="flex flex-col gap-2">
							<label htmlFor="inline-item-trip" className="text-sm font-semibold">
								Trip
							</label>
							<select
								id="inline-item-trip"
								disabled={save.isPending}
								value={selectedTripId}
								onChange={(event) => setSelectedTripId(event.target.value)}
								className="h-11 w-full rounded-xl border border-input bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring">
								<option value="">No trip (main list)</option>
								{trips?.map((trip) => (
									<option key={trip.id} value={trip.id}>
										{trip.name}
									</option>
								))}
							</select>
						</div>
						<div className="flex justify-center gap-2 pt-1">
							{editing && (
								<Button
									type="button"
									variant="destructive"
									onClick={onDelete}
									disabled={save.isPending}>
									Delete
								</Button>
							)}
							<Button
								data-editor-action
								type="button"
								variant="ghost"
								onClick={onCancel}
								disabled={save.isPending}>
								Cancel
							</Button>
							<Button data-editor-action type="submit" disabled={save.isPending}>
								{save.isPending ? (editing ? "Saving…" : "Adding…") : editing ? "Save" : "Add"}
							</Button>
						</div>
						{error && (
							<p role="alert" className="text-center text-sm text-destructive">
								{error}
							</p>
						)}
					</form>
				</Card>
			</TableCell>
		</TableRow>
	);
}

export default InlineItemForm;

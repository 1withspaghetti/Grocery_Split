import { Fragment, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Popover } from "@base-ui/react/popover";
import { parseResponse } from "hono/client";
import { validator, type PopulatedItem, type User } from "@grocery-split/validation";
import { ChevronDown, Users } from "lucide-react";
import { AvatarGroup, AvatarGroupCount, UserAvatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow
} from "@/components/ui/table";
import { client } from "@/lib/client";
import { errorMessage, membersQuery, tripsQuery } from "@/lib/queries";
import { useEditorGuard } from "@/hooks/useEditorGuard";

type Draft = {
	name: string;
	quantity: string;
	price: string;
	notes: string;
	tripId: string;
	shares: Record<string, number>;
};
function makeDraft(item?: PopulatedItem, tripId?: string): Draft {
	return {
		name: item?.name ?? "",
		quantity: item?.quantity ?? "",
		price: item?.price?.toString() ?? "",
		notes: item?.notes ?? "",
		tripId: item?.tripId ?? tripId ?? "",
		shares: Object.fromEntries(item?.wantedBy.map((s) => [s.userId, s.parts]) ?? [])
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
function ShareAvatars({ members }: { members: User[] }) {
	return (
		<AvatarGroup>
			{members.slice(0, 2).map((member) => (
				<UserAvatar key={member.id} user={member} size="sm" />
			))}
			{members.length > 2 && <AvatarGroupCount>+{members.length - 2}</AvatarGroupCount>}
		</AvatarGroup>
	);
}

export default function ShoppingTable({
	groupId,
	tripId,
	items,
	adding,
	editingItemId,
	onEdit,
	onDone
}: {
	groupId: string;
	tripId?: string;
	items: PopulatedItem[];
	adding: boolean;
	editingItemId?: string;
	onEdit: (id: string) => void;
	onDone: () => void;
}) {
	const queryClient = useQueryClient();
	const members = useQuery(membersQuery(groupId));
	const trips = useQuery(tripsQuery(groupId));
	const [draft, setDraft] = useState<Draft>(() => makeDraft(undefined, tripId));
	const [error, setError] = useState("");
	const savedId = useRef<string | undefined>(undefined);
	const [initialDraft, setInitialDraft] = useState(() => makeDraft(undefined, tripId));
	const active = adding ? "new" : (editingItemId ?? null);
	function startEdit(item: PopulatedItem) {
		savedId.current = item.id;
		setInitialDraft(makeDraft(item));
		setDraft(makeDraft(item));
		setError("");
		onEdit(item.id);
	}
	function cancel() {
		setError("");
		savedId.current = undefined;
		setDraft(makeDraft(undefined, tripId));
		setInitialDraft(makeDraft(undefined, tripId));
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
				price: draft.price.trim() ? Number(draft.price) : null,
				tripId: draft.tripId || null
			});
			const shares = validator.itemShares.parse(
				Object.entries(draft.shares).map(([userId, parts]) => ({ userId, parts }))
			);
			const saved = await parseResponse(
				savedId.current
					? client.api.groups[":groupId"].items[":itemId"].$patch({
							param: { groupId, itemId: savedId.current },
							json
						})
					: client.api.groups[":groupId"].items.$post({ param: { groupId }, json })
			);
			savedId.current = saved.id;
			await parseResponse(
				client.api.groups[":groupId"].items[":itemId"].shares.$put({
					param: { groupId, itemId: saved.id },
					json: shares
				})
			);
		},
		onSuccess: () => {
			void queryClient.invalidateQueries({ queryKey: ["groups", groupId] });
			cancel();
		},
		onError: (reason) => setError(errorMessage(reason))
	});
	const { announcement } = useEditorGuard(
		active !== null,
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
				price: draft.price.trim() ? Number(draft.price) : null,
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
	function editRow(item?: PopulatedItem) {
		const isActive = item ? active === item.id : adding;
		const rowDraft = isActive ? draft : makeDraft(item);
		const label = item?.name ?? "New item";
		const selected = isActive
			? (members.data ?? []).filter((member) => rowDraft.shares[member.id] !== undefined)
			: (item?.wantedBy.map((share) => share.user) ?? []);
		const disabled = save.isPending;
		function activate() {
			if (item && !isActive && active === null) startEdit(item);
		}
		return (
			<Fragment>
				<TableRow
					data-active-editor={isActive ? "" : undefined}
					className={isActive ? "bg-muted/30" : undefined}>
					<TableCell>
						<Input
							aria-label={`Name for ${label}`}
							onFocus={activate}
							value={rowDraft.name}
							onChange={(e) => update({ name: e.target.value })}
							disabled={disabled}
							maxLength={128}
							className="w-44"
						/>
					</TableCell>
					<TableCell>
						<Input
							aria-label={`Quantity for ${label}`}
							onFocus={activate}
							value={rowDraft.quantity}
							onChange={(e) => update({ quantity: e.target.value })}
							disabled={disabled}
							maxLength={128}
							className="w-32"
						/>
					</TableCell>
					<TableCell>
						<Input
							aria-label={`Price for ${label}`}
							onFocus={activate}
							value={rowDraft.price}
							onChange={(e) => update({ price: e.target.value })}
							disabled={disabled}
							inputMode="decimal"
							className="w-28"
						/>
					</TableCell>
					<TableCell>
						<Input
							aria-label={`Notes for ${label}`}
							onFocus={activate}
							value={rowDraft.notes}
							onChange={(e) => update({ notes: e.target.value })}
							disabled={disabled}
							maxLength={1024}
							className="w-52"
						/>
					</TableCell>
					<TableCell>
						<select
							aria-label={`Trip for ${label}`}
							onFocus={activate}
							value={rowDraft.tripId}
							onChange={(e) => update({ tripId: e.target.value })}
							disabled={disabled}
							className="h-9 w-40 rounded-md border border-input bg-background px-2 text-sm">
							<option value="">No trip (main list)</option>
							{trips.data?.map((trip) => (
								<option key={trip.id} value={trip.id}>
									{trip.name}
								</option>
							))}
						</select>
					</TableCell>
					<TableCell>
						<Popover.Root>
							<Popover.Trigger
								aria-label={`Edit shares for ${label}`}
								onFocus={activate}
								disabled={disabled}
								className="flex h-9 w-28 items-center gap-2 rounded-md px-1 hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring">
								<ShareAvatars members={selected} />
								{selected.length === 0 && <Users className="size-5 text-muted-foreground" />}
								<ChevronDown className="size-4 text-muted-foreground" />
							</Popover.Trigger>
							<Popover.Portal>
								<Popover.Positioner sideOffset={6} className="z-50">
									<Popover.Popup
										data-active-editor
										className="w-64 rounded-xl border bg-popover p-3 text-popover-foreground shadow-lg">
										<Popover.Title className="mb-3 text-sm font-semibold">
											Members and shares
										</Popover.Title>
										<div className="grid max-h-[min(24rem,60vh)] gap-2 overflow-y-auto overscroll-x-contain">
											{members.data?.map((member) => (
												<div key={member.id} className="flex items-center gap-2">
													<label className="flex min-w-0 flex-1 items-center gap-2 text-sm">
														<input
															type="checkbox"
															aria-label={member.name}
															checked={draft.shares[member.id] !== undefined}
															onChange={(e) => {
																const shares = { ...draft.shares };
																if (e.target.checked) shares[member.id] = 1;
																else delete shares[member.id];
																update({ shares });
															}}
														/>
														<UserAvatar user={member} size="sm" />
														<span className="truncate">{member.name}</span>
													</label>
													<Input
														type="number"
														aria-label={`Shares for ${member.name} on ${label}`}
														min={1}
														step={1}
														value={draft.shares[member.id] ?? ""}
														disabled={draft.shares[member.id] === undefined}
														placeholder="—"
														onChange={(e) =>
															update({
																shares: { ...draft.shares, [member.id]: Number(e.target.value) }
															})
														}
														className="h-8 w-16"
													/>
												</div>
											))}
										</div>
									</Popover.Popup>
								</Popover.Positioner>
							</Popover.Portal>
						</Popover.Root>
					</TableCell>
				</TableRow>
				{isActive && (
					<TableRow data-active-editor className="border-0 hover:bg-transparent">
						<TableCell colSpan={6} className="p-0">
							<div
								role="group"
								aria-label={`Editing ${active === "new" ? "new item" : (items.find((item) => item.id === active)?.name ?? "item")}`}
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
									<Button
										data-editor-action
										type="button"
										onClick={submit}
										disabled={save.isPending}>
										{save.isPending ? "Saving…" : "Save"}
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
				)}
			</Fragment>
		);
	}
	return (
		<div className="@container min-w-0">
			<Table className="w-max min-w-full text-xs sm:text-sm">
				<TableHeader>
					<TableRow>
						<TableHead>Name</TableHead>
						<TableHead>Quantity</TableHead>
						<TableHead>Price</TableHead>
						<TableHead>Notes</TableHead>
						<TableHead>Trip</TableHead>
						<TableHead>Members and shares</TableHead>
					</TableRow>
				</TableHeader>
				<TableBody>
					{adding && editRow()}
					{items.map((item) => (
						<Fragment key={item.id}>{editRow(item)}</Fragment>
					))}
				</TableBody>
			</Table>
		</div>
	);
}

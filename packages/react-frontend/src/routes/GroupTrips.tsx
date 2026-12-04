import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useParams } from "react-router";
import { ShoppingCart, Trash2 } from "lucide-react";
import { Card } from "@/components/ui/card";
import { errorMessage, itemsQuery, tripsQuery } from "@/lib/queries";
import { cn, formatPrice } from "@/lib/utils";
import AddButton from "@/components/AddButton";
import EmptyState from "@/components/EmptyState";
import InlineTripForm from "@/components/InlineTripForm";
import DeleteConfirmationDialog from "@/components/DeleteConfirmationDialog";
import { client } from "@/lib/client";
import { parseResponse } from "hono/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { validator, type Trip } from "@grocery-split/validation";

function TripStatusBadge({
	children,
	complete = false
}: {
	children: ReactNode;
	complete?: boolean;
}) {
	return (
		<span
			className={cn(
				"flex min-h-9 shrink-0 items-center justify-center rounded-md px-3 text-center text-xs font-semibold",
				complete ? "bg-emerald-100 text-emerald-800" : "bg-orange-100 text-orange-800"
			)}>
			{children}
		</span>
	);
}

function TripNameEditor({ groupId, trip }: { groupId: string; trip: Trip }) {
	const queryClient = useQueryClient();
	const [name, setName] = useState(trip.name);
	const savedName = useRef(trip.name);
	const editing = useRef(false);
	const cancelled = useRef(false);
	const dirty = useRef(false);
	useEffect(() => {
		if (!editing.current && !dirty.current) {
			savedName.current = trip.name;
			setName(trip.name);
		}
	}, [trip.name]);
	const save = useMutation({
		mutationFn: (name: string) =>
			parseResponse(
				client.api.groups[":groupId"].trips[":tripId"].$patch({
					param: { groupId, tripId: trip.id },
					json: { name }
				})
			),
		onSuccess: async (saved) => {
			dirty.current = false;
			savedName.current = saved.name;
			setName(saved.name);
			await queryClient.invalidateQueries({ queryKey: ["groups", groupId] });
		},
		onError: async () => {
			try {
				const latest = await parseResponse(
					client.api.groups[":groupId"].trips[":tripId"].$get({
						param: { groupId, tripId: trip.id }
					})
				);
				savedName.current = latest.name;
			} catch {
				// Keep the last confirmed name if the server cannot be reached.
			}
			dirty.current = false;
			setName(savedName.current);
			await queryClient.invalidateQueries({ queryKey: ["groups", groupId] });
		}
	});
	function commit() {
		editing.current = false;
		if (cancelled.current) {
			cancelled.current = false;
			return;
		}
		if (!dirty.current) {
			setName(savedName.current);
			return;
		}
		const result = validator.trip.safeParse({ name: name.trim() });
		if (!result.success) {
			dirty.current = false;
			setName(savedName.current);
			return;
		}
		if (result.data.name === savedName.current) {
			dirty.current = false;
			setName(savedName.current);
			return;
		}
		save.mutate(result.data.name);
	}
	return (
		<div className="relative min-w-0 flex-1">
			<Input
				aria-label={`Trip name for ${trip.name}`}
				value={name}
				onFocus={() => {
					editing.current = true;
				}}
				onChange={(event) => {
					dirty.current = true;
					setName(event.target.value);
				}}
				onBlur={commit}
				onKeyDown={(event) => {
					if (event.key === "Enter") {
						event.preventDefault();
						event.currentTarget.blur();
					}
					if (event.key === "Escape") {
						cancelled.current = true;
						dirty.current = false;
						setName(savedName.current);
						event.currentTarget.blur();
					}
				}}
				maxLength={128}
				disabled={save.isPending}
				className="h-10 rounded-xl font-heading text-lg font-semibold md:text-lg"
			/>
		</div>
	);
}

function TripCard({ groupId, trip }: { groupId: string; trip: Trip }) {
	const { data: items } = useQuery(itemsQuery(groupId, trip.id));
	const queryClient = useQueryClient();
	const [deleteOpen, setDeleteOpen] = useState(false);
	const remove = useMutation({
		mutationFn: () =>
			parseResponse(
				client.api.groups[":groupId"].trips[":tripId"].$delete({
					param: { groupId, tripId: trip.id }
				})
			),
		onSuccess: () => {
			void queryClient.invalidateQueries({ queryKey: ["groups", groupId] });
			setDeleteOpen(false);
		}
	});
	const pendingCount =
		items?.filter((item) => item.price === null || item.wantedBy.length === 0).length ?? 0;
	const total = items?.reduce((sum, item) => sum + (item.price ?? 0), 0) ?? 0;

	return (
		<>
			<Card className="gap-4 rounded-2xl p-4 shadow-sm sm:p-5">
				<div className="flex min-w-0 items-center justify-between gap-3">
					<TripNameEditor groupId={groupId} trip={trip} />
					<Button
						type="button"
						variant="ghost"
						size="icon"
						className="shrink-0 text-destructive"
						aria-label={`Delete ${trip.name}`}
						onClick={() => {
							remove.reset();
							setDeleteOpen(true);
						}}>
						<Trash2 aria-hidden="true" className="size-4" />
					</Button>
				</div>
				<Link
					to={`/groups/${groupId}/trips/${trip.id}`}
					aria-label={`View ${trip.name}`}
					className="flex min-w-0 items-center justify-between gap-2 rounded-lg border-t pt-3 focus-visible:outline-2 focus-visible:outline-ring">
					<div className="flex min-w-0 flex-wrap items-center gap-x-2">
						{items && (
							<>
								<span className="font-heading text-xl font-bold tabular-nums">
									{formatPrice(total)}
								</span>
								<span className="text-sm text-muted-foreground">
									{items.length} {items.length === 1 ? "item" : "items"}
								</span>
							</>
						)}
					</div>
					{items && pendingCount > 0 ? (
						<TripStatusBadge>{pendingCount} pending</TripStatusBadge>
					) : !trip.paidById ? (
						<TripStatusBadge>Not paid yet</TripStatusBadge>
					) : items ? (
						<TripStatusBadge complete>All priced</TripStatusBadge>
					) : null}
				</Link>
			</Card>
			<DeleteConfirmationDialog
				open={deleteOpen}
				onOpenChange={setDeleteOpen}
				title={`Delete ${trip.name}?`}
				description="This permanently deletes the trip. Its items will return to the group shopping list. If it was paid, its purchase will no longer count toward balances, but recorded payments will remain. Balances may reverse. This cannot be undone."
				confirmLabel="Delete trip"
				pending={remove.isPending}
				error={remove.error ? errorMessage(remove.error) : undefined}
				onConfirm={() => remove.mutate()}
			/>
		</>
	);
}

function GroupTrips() {
	const { groupId = "" } = useParams();
	const { data: trips, error, isPending } = useQuery(tripsQuery(groupId));
	const [adding, setAdding] = useState(false);
	return (
		<>
			<section aria-label="Group trips" className="grid grid-cols-1 gap-3 sm:gap-4">
				{adding && <InlineTripForm groupId={groupId} onCancel={() => setAdding(false)} />}
				{isPending && <p className="text-sm text-muted-foreground">Loading trips…</p>}
				{error && (
					<p role="alert" className="text-sm text-destructive">
						{errorMessage(error)}
					</p>
				)}
				{trips?.map((trip) => (
					<TripCard key={trip.id} groupId={groupId} trip={trip} />
				))}
				{trips?.length === 0 && !adding && (
					<EmptyState
						icon={ShoppingCart}
						title="No trips yet"
						description="Start a new trip to organize your next grocery run."
					/>
				)}
			</section>
			<AddButton label="Create a trip" disabled={adding} onClick={() => setAdding(true)} />
		</>
	);
}

export default GroupTrips;

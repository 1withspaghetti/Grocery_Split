import { invalidateTripChange } from "@/lib/invalidation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { parseResponse } from "hono/client";
import { Wallet } from "lucide-react";
import { client } from "@/lib/client";
import { errorMessage, membersQuery, tripQuery } from "@/lib/queries";

// Lets anyone in the group pick who paid for a trip (or that nobody has yet)
function TripPaidBySelect({ groupId, tripId }: { groupId: string; tripId: string }) {
	const queryClient = useQueryClient();
	const { data: trip } = useQuery(tripQuery(groupId, tripId));
	const { data: members } = useQuery(membersQuery(groupId));
	const save = useMutation({
		mutationFn: (paidById: string | null) =>
			parseResponse(
				client.api.groups[":groupId"].trips[":tripId"].$patch({
					param: { groupId, tripId },
					json: { paidById }
				})
			),
		onSuccess: () => {
			void invalidateTripChange(queryClient, groupId, { affectsBalances: true });
		}
	});

	return (
		<div className="flex w-full flex-col gap-1">
			<label className="flex w-full items-center gap-2 rounded-2xl bg-secondary/60 px-4 py-2 text-sm font-medium text-muted-foreground">
				<Wallet aria-hidden="true" className="size-4" />
				Paid by
				<select
					value={trip?.paidById ?? ""}
					disabled={save.isPending}
					onChange={(e) => save.mutate(e.target.value || null)}
					className="ml-auto h-9 min-w-0 flex-1 rounded-xl border border-transparent bg-background px-3 text-sm text-foreground outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30 sm:max-w-xs">
					{trip && members ? (
						<>
							<option value="">Not paid yet</option>
							{trip.paidById && !members.some((member) => member.id === trip.paidById) && (
								<option value={trip.paidById}>Former member</option>
							)}
							{members.map((member) => (
								<option key={member.id} value={member.id}>
									{member.name}
								</option>
							))}
						</>
					) : (
						<option value="">Loading...</option>
					)}
				</select>
			</label>
			{save.error && (
				<p role="alert" className="text-sm text-destructive">
					{errorMessage(save.error)}
				</p>
			)}
		</div>
	);
}

export default TripPaidBySelect;

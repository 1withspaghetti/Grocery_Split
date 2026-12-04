import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { parseResponse } from "hono/client";
import { Pencil, Trash2 } from "lucide-react";
import EditPaymentForm from "@/components/EditPaymentForm";
import type { Transaction, User } from "@grocery-split/validation";
import { Card } from "@/components/ui/card";
import { UserAvatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { client } from "@/lib/client";
import { errorMessage, transactionsQuery } from "@/lib/queries";
import { formatPrice } from "@/lib/utils";

// How many payments show before "Show all", so big groups don't get an endless list
const PREVIEW_COUNT = 10;

interface PaymentHistoryProps {
	groupId: string;
	transactions: Transaction[];
	memberById: Map<string, User>;
	currentUserId?: string;
}

// Every payment logged in the group, newest first
function PaymentHistory({ groupId, transactions, memberById, currentUserId }: PaymentHistoryProps) {
	const queryClient = useQueryClient();
	const [showAll, setShowAll] = useState(false);
	// The payment asking "Delete this payment?"
	const [confirming, setConfirming] = useState<string | null>(null);
	const [editing, setEditing] = useState<string | null>(null);
	const newestFirst = [...transactions].sort(
		(a, b) => b.createdAt - a.createdAt || b.id.localeCompare(a.id)
	);
	const shown = showAll ? newestFirst : newestFirst.slice(0, PREVIEW_COUNT);

	// Deleting a payment logged by mistake puts the debt back
	const remove = useMutation({
		mutationFn: (transactionId: string) =>
			parseResponse(
				client.api.groups[":groupId"].transactions[":transactionId"].$delete({
					param: { groupId, transactionId }
				})
			),
		onSuccess: () => {
			setConfirming(null);
			void queryClient.invalidateQueries({ queryKey: transactionsQuery(groupId).queryKey });
		}
	});

	if (newestFirst.length === 0) {
		return <p className="text-sm text-muted-foreground">No payments logged yet.</p>;
	}

	return (
		<div className="flex flex-col gap-3">
			<ul aria-label="Payment history" className="flex flex-col gap-3">
				{shown.map((transaction) => {
					const from = memberById.get(transaction.fromId);
					const to = memberById.get(transaction.toId);
					const fromName = from?.name ?? "Former member";
					const toName = to?.name ?? "Former member";
					const canEdit = currentUserId !== undefined && currentUserId === transaction.fromId;
					return (
						<li key={transaction.id}>
							<Card className="gap-0 rounded-2xl p-3 shadow-sm sm:p-4">
								<div className="flex items-center gap-3">
									{from && <UserAvatar user={from} size="sm" />}
									<div className="min-w-0 flex-1">
										<p className="text-sm">
											<span className="font-semibold">{fromName}</span> paid{" "}
											<span className="font-semibold">{toName}</span>
										</p>
										<p className="truncate text-xs text-muted-foreground">
											<time dateTime={new Date(transaction.createdAt).toISOString()}>
												{new Date(transaction.createdAt).toLocaleDateString("en-US", {
													month: "short",
													day: "numeric",
													year: "numeric"
												})}
											</time>
											{transaction.note && ` · ${transaction.note}`}
										</p>
									</div>
									<p className="font-heading text-base font-bold tabular-nums">
										{formatPrice(transaction.amount)}
									</p>
									{canEdit && confirming !== transaction.id && editing !== transaction.id && (
										<Button
											type="button"
											variant="ghost"
											size="icon-sm"
											onClick={() => {
												setConfirming(null);
												setEditing(transaction.id);
											}}
											aria-label={`Edit payment from ${fromName} to ${toName}`}
											title="Edit payment"
											className="shrink-0 text-muted-foreground">
											<Pencil aria-hidden="true" className="size-4" />
										</Button>
									)}
									{canEdit && confirming !== transaction.id && editing !== transaction.id && (
										<Button
											type="button"
											variant="ghost"
											size="icon-sm"
											onClick={() => {
												remove.reset();
												setEditing(null);
												setConfirming(transaction.id);
											}}
											aria-label={`Delete payment from ${fromName} to ${toName}`}
											title="Delete payment"
											className="shrink-0 text-muted-foreground">
											<Trash2 aria-hidden="true" className="size-4" />
										</Button>
									)}
								</div>
								{editing === transaction.id && (
									<EditPaymentForm
										groupId={groupId}
										transaction={transaction}
										onDone={() => setEditing(null)}
									/>
								)}
								{confirming === transaction.id && (
									<div className="mt-3 flex flex-col gap-2 border-t pt-3">
										<p className="text-sm">
											Delete this payment? Group balances will be recalculated and who owes whom may
											change.
										</p>
										{remove.error && (
											<p role="alert" className="text-sm text-destructive">
												{errorMessage(remove.error)}
											</p>
										)}
										<div className="flex justify-end gap-2">
											<Button
												type="button"
												variant="ghost"
												onClick={() => setConfirming(null)}
												disabled={remove.isPending}>
												Cancel
											</Button>
											<Button
												type="button"
												variant="destructive"
												onClick={() => remove.mutate(transaction.id)}
												disabled={remove.isPending}>
												{remove.isPending ? "Deleting…" : "Delete payment"}
											</Button>
										</div>
									</div>
								)}
							</Card>
						</li>
					);
				})}
			</ul>
			{newestFirst.length > PREVIEW_COUNT && (
				<Button
					type="button"
					variant="ghost"
					onClick={() => setShowAll(!showAll)}
					className="self-center rounded-xl">
					{showAll ? "Show fewer" : `Show all ${newestFirst.length} payments`}
				</Button>
			)}
		</div>
	);
}

export default PaymentHistory;

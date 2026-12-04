import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { parseResponse } from "hono/client";
import { Pencil } from "lucide-react";
import EditPaymentForm from "@/components/EditPaymentForm";
import DeleteConfirmationDialog from "@/components/DeleteConfirmationDialog";
import type { Transaction, User } from "@grocery-split/validation";
import BalancePerson from "@/components/BalancePerson";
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
			setEditing(null);
			void queryClient.invalidateQueries({ queryKey: transactionsQuery(groupId).queryKey });
		}
	});

	if (newestFirst.length === 0) {
		return (
			<p className="px-4 py-4 text-sm text-muted-foreground sm:px-5">No payments logged yet.</p>
		);
	}

	return (
		<div className="flex flex-col">
			<ul aria-label="Payment history" className="divide-y">
				{shown.map((transaction) => {
					const from = memberById.get(transaction.fromId);
					const to = memberById.get(transaction.toId);
					const fromName = from?.name ?? "Former member";
					const toName = to?.name ?? "Former member";
					const canEdit = currentUserId !== undefined && currentUserId === transaction.fromId;
					return (
						<li key={transaction.id} className="px-4 py-4 sm:px-5">
							<div className="@container flex items-center gap-2">
								<div className="flex min-w-0 flex-1 items-center gap-[clamp(0.5rem,3cqw,1.5rem)]">
									<BalancePerson user={from} />
									<span className="shrink-0 text-sm text-muted-foreground">paid</span>
									<BalancePerson user={to} />
								</div>
								<p
									className="shrink-0 text-right font-heading text-base font-bold tabular-nums"
									title={`${new Date(transaction.createdAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}`}>
									{formatPrice(transaction.amount)}
									<span className="sr-only">
										,{" "}
										{new Date(transaction.createdAt).toLocaleDateString("en-US", {
											month: "short",
											day: "numeric",
											year: "numeric"
										})}
									</span>
								</p>
								<div className="ml-2 size-8 shrink-0">
									{canEdit && (
										<Button
											type="button"
											variant="outline"
											size="icon-sm"
											onClick={() => {
												setConfirming(null);
												setEditing(editing === transaction.id ? null : transaction.id);
											}}
											aria-label={`Edit payment from ${fromName} to ${toName}`}
											aria-expanded={editing === transaction.id}
											title="Edit payment"
											className="shrink-0 rounded-full text-muted-foreground">
											<Pencil aria-hidden="true" className="size-4" />
										</Button>
									)}
								</div>
							</div>
							{transaction.note && (
								<p className="mt-2 text-sm break-words text-muted-foreground">{transaction.note}</p>
							)}
							{editing === transaction.id && (
								<EditPaymentForm
									groupId={groupId}
									transaction={transaction}
									onDone={() => setEditing(null)}
									onDelete={() => {
										remove.reset();
										setConfirming(transaction.id);
									}}
								/>
							)}
						</li>
					);
				})}
			</ul>
			<DeleteConfirmationDialog
				open={confirming !== null}
				onOpenChange={(open) => {
					if (!open) setConfirming(null);
				}}
				title="Delete payment?"
				description="Group balances will be recalculated and who owes whom may change."
				confirmLabel="Delete payment"
				pending={remove.isPending}
				error={remove.error ? errorMessage(remove.error) : undefined}
				onConfirm={() => {
					if (confirming) remove.mutate(confirming);
				}}
			/>

			{newestFirst.length > PREVIEW_COUNT && (
				<Button
					type="button"
					variant="ghost"
					onClick={() => setShowAll(!showAll)}
					className="my-3 self-center rounded-xl">
					{showAll ? "Show fewer" : `Show all ${newestFirst.length} payments`}
				</Button>
			)}
		</div>
	);
}

export default PaymentHistory;

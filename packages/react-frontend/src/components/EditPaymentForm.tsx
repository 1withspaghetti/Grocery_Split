import { useMutation, useQueryClient } from "@tanstack/react-query";
import { parseResponse } from "hono/client";
import type { Transaction } from "@grocery-split/validation";
import PaymentForm, { type PaymentFields } from "@/components/PaymentForm";
import { client } from "@/lib/client";
import { errorMessage, transactionsQuery } from "@/lib/queries";

export default function EditPaymentForm({
	groupId,
	transaction,
	onDone,
	onDelete,
	confirmingDelete
}: {
	groupId: string;
	transaction: Transaction;
	onDone: () => void;
	onDelete: () => void;
	confirmingDelete: boolean;
}) {
	const queryClient = useQueryClient();
	const save = useMutation({
		mutationFn: (json: PaymentFields) =>
			parseResponse(
				client.api.groups[":groupId"].transactions[":transactionId"].$patch({
					param: { groupId, transactionId: transaction.id },
					json
				})
			),
		onSuccess: () => {
			void queryClient.invalidateQueries({ queryKey: transactionsQuery(groupId).queryKey });
			onDone();
		}
	});
	return (
		<div className="mt-3">
			<PaymentForm
				label="Edit payment"
				guardActive={!confirmingDelete}
				submitLabel="Save"
				initialAmount={transaction.amount}
				initialNote={transaction.note}
				balanceWarning="Changing the amount recalculates group balances and may reverse who owes whom."
				pending={save.isPending}
				saveError={save.error ? errorMessage(save.error) : null}
				onSubmit={(fields) => save.mutate(fields)}
				onCancel={onDone}
				onDelete={onDelete}
			/>
		</div>
	);
}

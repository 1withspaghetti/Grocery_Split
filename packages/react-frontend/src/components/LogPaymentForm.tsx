import { useMutation, useQueryClient } from "@tanstack/react-query";
import { parseResponse } from "hono/client";
import PaymentForm, { type PaymentFields } from "@/components/PaymentForm";
import { client } from "@/lib/client";
import { errorMessage, transactionsQuery } from "@/lib/queries";

interface LogPaymentFormProps {
	groupId: string;
	fromId: string;
	toId: string;
	toName: string;
	owed: number;
	onDone: () => void;
}

function LogPaymentForm({ groupId, fromId, toId, toName, owed, onDone }: LogPaymentFormProps) {
	const queryClient = useQueryClient();
	const save = useMutation({
		mutationFn: (fields: PaymentFields) =>
			parseResponse(
				client.api.groups[":groupId"].transactions.$post({
					param: { groupId },
					json: { ...fields, fromId, toId }
				})
			),
		onSuccess: () => {
			void queryClient.invalidateQueries({ queryKey: transactionsQuery(groupId).queryKey });
			onDone();
		}
	});
	return (
		<PaymentForm
			label={`Log a payment to ${toName}`}
			submitLabel="Log payment"
			initialAmount={owed}
			maximum={{ amount: owed, recipientName: toName }}
			pending={save.isPending}
			saveError={save.error ? errorMessage(save.error) : null}
			onSubmit={(fields) => save.mutate(fields)}
			onCancel={onDone}
		/>
	);
}

export default LogPaymentForm;

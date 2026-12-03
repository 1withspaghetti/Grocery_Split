import { useId, useState, type FormEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { parseResponse } from "hono/client";
import { validator } from "@grocery-split/validation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { client } from "@/lib/client";
import { errorMessage, transactionsQuery } from "@/lib/queries";
import { formatPrice } from "@/lib/utils";

interface LogPaymentFormProps {
	groupId: string;
	fromId: string;
	toId: string;
	toName: string;
	// What's owed right now, a payment can be less (partial) but not more
	owed: number;
	onDone: () => void;
}

// Records a payment made outside the app (cash, Zelle, Venmo...) as a transaction, which lowers the debt
function LogPaymentForm({ groupId, fromId, toId, toName, owed, onDone }: LogPaymentFormProps) {
	const queryClient = useQueryClient();
	const amountId = useId();
	const noteId = useId();
	const [amount, setAmount] = useState(owed.toFixed(2));
	const [note, setNote] = useState("");
	const [error, setError] = useState("");

	const save = useMutation({
		mutationFn: (json: { amount: number; note: string | null; fromId: string; toId: string }) =>
			parseResponse(client.api.groups[":groupId"].transactions.$post({ param: { groupId }, json })),
		onSuccess: () => {
			void queryClient.invalidateQueries({ queryKey: transactionsQuery(groupId).queryKey });
			onDone();
		},
		onError: (reason) => setError(errorMessage(reason))
	});

	function submit(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		// Rounded to cents so "2.499" can't sneak in
		const cents = Math.round(Number(amount) * 100);
		const result = validator.transaction.safeParse({
			amount: cents / 100,
			note: note.trim() || null,
			fromId,
			toId
		});

		if (!amount.trim() || !Number.isFinite(cents) || cents <= 0 || !result.success) {
			setError("Enter an amount greater than $0.00.");
			return;
		}
		if (cents > Math.round(owed * 100)) {
			setError(`You only owe ${toName} ${formatPrice(owed)}.`);
			return;
		}

		setError("");
		save.mutate(result.data);
	}

	return (
		<form
			onSubmit={submit}
			aria-label={`Log a payment to ${toName}`}
			className="flex flex-col gap-3 border-t pt-3">
			<div className="flex flex-col gap-1.5">
				<label htmlFor={amountId} className="text-sm font-semibold">
					Amount paid
				</label>
				<Input
					id={amountId}
					value={amount}
					onChange={(event) => setAmount(event.target.value)}
					inputMode="decimal"
					disabled={save.isPending}
					className="h-11 rounded-xl"
				/>
			</div>
			<div className="flex flex-col gap-1.5">
				<label htmlFor={noteId} className="text-sm font-semibold">
					Note (optional)
				</label>
				<Input
					id={noteId}
					value={note}
					onChange={(event) => setNote(event.target.value)}
					placeholder="Paid with Venmo"
					maxLength={1024}
					disabled={save.isPending}
					className="h-11 rounded-xl"
				/>
			</div>
			{error && (
				<p role="alert" className="text-sm text-destructive">
					{error}
				</p>
			)}
			<div className="flex justify-end gap-2">
				<Button type="button" variant="ghost" onClick={onDone} disabled={save.isPending}>
					Cancel
				</Button>
				<Button type="submit" disabled={save.isPending}>
					{save.isPending ? "Saving…" : "Log payment"}
				</Button>
			</div>
		</form>
	);
}

export default LogPaymentForm;

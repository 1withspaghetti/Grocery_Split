import { useId, useState, type FormEvent, type ReactNode } from "react";
import { validator } from "@grocery-split/validation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useEditorGuard } from "@/hooks/useEditorGuard";

export type PaymentFields = { amount: number; note: string | null };

interface PaymentFormProps {
	label: string;
	submitLabel: string;
	initialAmount: number;
	initialNote?: string | null;
	children?: ReactNode;
	balanceWarning?: string;
	pending: boolean;
	saveError: string | null;
	onSubmit: (fields: PaymentFields) => void;
	onCancel: () => void;
	onDelete?: () => void;
	showTopDivider?: boolean;
	extraDirty?: boolean;
	guardActive?: boolean;
}

export default function PaymentForm({
	label,
	submitLabel,
	initialAmount,
	initialNote,
	children,
	balanceWarning,
	pending,
	saveError,
	onSubmit,
	onCancel,
	onDelete,
	showTopDivider = true,
	extraDirty = false,
	guardActive = true
}: PaymentFormProps) {
	const amountId = useId();
	const noteId = useId();
	const [amount, setAmount] = useState(initialAmount.toFixed(2));
	const [note, setNote] = useState(initialNote ?? "");
	const [error, setError] = useState("");
	const { announcement } = useEditorGuard(
		guardActive,
		extraDirty || amount !== initialAmount.toFixed(2) || note !== (initialNote ?? ""),
		pending,
		onCancel
	);

	function submit(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		const cents = Math.round(Number(amount) * 100);
		const fields = { amount: Number(amount), note: note.trim() || null };
		if (
			!amount.trim() ||
			!Number.isFinite(cents) ||
			cents <= 0 ||
			!validator.transaction.partial().safeParse(fields).success
		) {
			setError(
				"Enter an amount greater than $0.00 and no more than $99,999.00, with at most two decimal places."
			);
			return;
		}
		setError("");
		onSubmit(fields);
	}

	return (
		<form
			onSubmit={submit}
			aria-label={label}
			data-active-editor
			className={`flex flex-col gap-3 ${showTopDivider ? "border-t pt-3" : ""}`}>
			<span className="sr-only" role="status">
				{announcement}
			</span>
			{balanceWarning && <p className="text-sm text-muted-foreground">{balanceWarning}</p>}
			{children}
			<div className="flex flex-col gap-1.5">
				<label htmlFor={amountId} className="text-sm font-semibold">
					Amount paid
				</label>
				<Input
					id={amountId}
					value={amount}
					onChange={(event) => setAmount(event.target.value)}
					inputMode="decimal"
					disabled={pending}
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
					maxLength={150}
					disabled={pending}
					className="h-11 rounded-xl"
				/>
			</div>
			{(error || saveError) && (
				<p role="alert" className="text-sm text-destructive">
					{error || saveError}
				</p>
			)}
			<div className="flex justify-center gap-2">
				{onDelete && (
					<Button
						data-editor-action
						type="button"
						variant="destructive"
						onClick={onDelete}
						disabled={pending}>
						Delete
					</Button>
				)}
				<Button
					data-editor-action
					type="button"
					variant="ghost"
					onClick={onCancel}
					disabled={pending}>
					Cancel
				</Button>
				<Button data-editor-action type="submit" disabled={pending}>
					{pending ? "Saving…" : submitLabel}
				</Button>
			</div>
		</form>
	);
}

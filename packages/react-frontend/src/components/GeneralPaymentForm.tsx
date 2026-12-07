import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { parseResponse } from "hono/client";
import type { User } from "@grocery-split/validation";
import MemberAvatarTile from "@/components/MemberAvatarTile";
import PaymentForm, { type PaymentFields } from "@/components/PaymentForm";
import { client } from "@/lib/client";
import { errorMessage, transactionsQuery } from "@/lib/queries";

interface PersonOption {
	id: string;
	name: string;
	user?: User;
}

export default function GeneralPaymentForm({
	groupId,
	people,
	onDone
}: {
	groupId: string;
	people: PersonOption[];
	onDone: () => void;
}) {
	const [fromId, setFromId] = useState("");
	const [toId, setToId] = useState("");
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
			label="Add a payment"
			showTopDivider={false}
			extraDirty={fromId !== "" || toId !== ""}
			submitLabel="Add payment"
			initialAmount={0}
			pending={save.isPending}
			saveError={save.error ? errorMessage(save.error) : null}
			onSubmit={(fields) => save.mutate(fields)}
			onCancel={onDone}>
			{(
				[
					{ label: "Sender", value: fromId, other: toId, setValue: setFromId, setOther: setToId },
					{ label: "Recipient", value: toId, other: fromId, setValue: setToId, setOther: setFromId }
				] as const
			).map(({ label, value, other, setValue, setOther }) => (
				<fieldset key={label} disabled={save.isPending} className="min-w-0">
					<legend className="mb-2 text-sm font-semibold">{label}</legend>
					<div className="flex max-w-full gap-2 overflow-x-auto overscroll-x-contain p-1 pb-2">
						{people.map((person) => (
							<label
								key={person.id}
								className="shrink-0 cursor-pointer has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-40">
								<input
									type="radio"
									name={label}
									value={person.id}
									checked={value === person.id}
									onChange={() => {
										setValue(person.id);
										if (person.id === other) setOther("");
									}}
									required
									className="peer sr-only"
									aria-label={`${label}: ${person.name}`}
								/>
								<span className="flex w-16 flex-col items-center gap-1 rounded-lg p-1 peer-checked:bg-primary/10 peer-checked:ring-2 peer-checked:ring-primary peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ring">
									<MemberAvatarTile name={person.name} user={person.user} />
								</span>
							</label>
						))}
					</div>
				</fieldset>
			))}
		</PaymentForm>
	);
}

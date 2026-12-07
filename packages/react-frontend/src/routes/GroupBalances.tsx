import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useParams } from "react-router";
import { HandCoins, Plus, Wallet } from "lucide-react";
import { Card } from "@/components/ui/card";
import { FormerMemberAvatar, UserAvatar } from "@/components/ui/avatar";
import BalanceRow from "@/components/BalanceRow";
import LogPaymentForm from "@/components/LogPaymentForm";
import GeneralPaymentForm from "@/components/GeneralPaymentForm";
import PaymentHistory from "@/components/PaymentHistory";
import { Button } from "@/components/ui/button";
import { balancesQuery, errorMessage, membersQuery, transactionsQuery } from "@/lib/queries";
import { cn, formatPrice } from "@/lib/utils";

function GroupBalances() {
	const { groupId = "" } = useParams();
	const [addingPayment, setAddingPayment] = useState(false);
	// The debt ("fromId-toId") whose payment form is open
	const [paying, setPaying] = useState<string | null>(null);
	const balances = useQuery(balancesQuery(groupId));
	const members = useQuery(membersQuery(groupId));
	const transactions = useQuery(transactionsQuery(groupId));
	const queries = [balances, members, transactions];
	const error = queries.find((query) => query.error)?.error;

	if (error) {
		return (
			<p role="alert" className="text-sm text-destructive">
				{errorMessage(error)}
			</p>
		);
	}

	if (queries.some((query) => query.isPending)) {
		return <p className="text-sm text-muted-foreground">Loading balances…</p>;
	}

	const debts = balances.data!;
	// Accumulate in cents so totals stay exact when a person has several payments.
	const totalsInCents = new Map<string, number>();
	for (const { fromId, toId, amount } of debts) {
		const cents = Math.round(amount * 100);
		totalsInCents.set(fromId, (totalsInCents.get(fromId) ?? 0) - cents);
		totalsInCents.set(toId, (totalsInCents.get(toId) ?? 0) + cents);
	}
	const totals = new Map([...totalsInCents].map(([id, cents]) => [id, cents / 100]));
	const memberById = new Map(members.data?.map((member) => [member.id, member]));
	// People who left or were removed but still owe or are owed money, so the totals still add up
	const formerIds = [...totals.keys()].filter((id) => !memberById.has(id) && totals.get(id) !== 0);
	const formerPaymentIds = new Set([
		...formerIds,
		...(transactions.data ?? [])
			.flatMap(({ fromId, toId }) => [fromId, toId])
			.filter((id) => !memberById.has(id))
	]);
	const people = [
		...(members.data ?? []).map((user) => ({ id: user.id, name: user.name, user })),
		...[...formerPaymentIds].map((id) => ({ id, name: `Former member (${id})` }))
	];

	return (
		<section aria-label="Group balances" className="flex flex-col gap-4">
			<Card className="gap-0 rounded-2xl py-0 shadow-sm">
				<button
					type="button"
					className="flex w-full items-center gap-2 px-4 py-4 text-left font-heading text-base font-semibold hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ring sm:px-5"
					onClick={() => setAddingPayment(!addingPayment)}
					aria-expanded={addingPayment}>
					<Plus aria-hidden="true" className="size-4" /> Add a payment
				</button>
				{addingPayment && (
					<div className="px-4 pb-4 sm:px-5">
						<GeneralPaymentForm
							groupId={groupId}
							people={people}
							onDone={() => setAddingPayment(false)}
						/>
					</div>
				)}
			</Card>
			<Card className="gap-0 rounded-2xl py-0 shadow-sm">
				<h2 className="border-b px-4 py-4 font-heading text-lg font-semibold sm:px-5">Totals</h2>
				<ul aria-label="Totals" className="divide-y">
					{[
						...(members.data ?? []).map((member) => ({ id: member.id, name: member.name })),
						...formerIds.map((id) => ({ id, name: "Former member" }))
					]
						.sort(
							(a, b) =>
								a.name.localeCompare(b.name, undefined, { sensitivity: "base" }) ||
								a.id.localeCompare(b.id)
						)
						.map((person) => {
							const total = totals.get(person.id) ?? 0;
							const member = memberById.get(person.id);
							return (
								<li key={person.id} className="flex items-center gap-3 px-4 py-4 sm:px-5">
									{member ? (
										<UserAvatar user={member} size="sm" />
									) : (
										<FormerMemberAvatar size="sm" />
									)}
									<p className="min-w-0 flex-1 truncate text-sm font-semibold">
										{member?.name ?? "Former member"}
									</p>
									<p
										className={cn(
											"text-sm font-semibold tabular-nums",
											total > 0 && "text-emerald-700",
											total < 0 && "text-destructive",
											total === 0 && "text-muted-foreground"
										)}>
										{total > 0
											? `owed ${formatPrice(total)}`
											: total < 0
												? `owes ${formatPrice(-total)}`
												: "settled up"}
									</p>
								</li>
							);
						})}
				</ul>
			</Card>

			<Card className="gap-0 rounded-2xl py-0 shadow-sm">
				<div className="space-y-2 px-4 py-4 sm:px-5">
					<h2 className="font-heading text-lg font-semibold">Who owes who</h2>
				</div>
				{debts.length === 0 ? (
					<div className="flex flex-col items-center gap-2 border-t px-4 py-8 text-center">
						<Wallet aria-hidden="true" className="size-8 text-primary" />
						<p className="font-heading font-semibold">Everyone is settled up</p>
						<p className="text-sm text-muted-foreground">
							Balances come from priced items on trips that someone paid for.
						</p>
					</div>
				) : (
					<ul aria-label="Who owes who" className="divide-y border-t">
						{debts.map((debt) => {
							const from = memberById.get(debt.fromId);
							const to = memberById.get(debt.toId);
							const key = `${debt.fromId}-${debt.toId}`;
							return (
								<li key={key} className="flex flex-col px-4 py-4 sm:px-5">
									<BalanceRow
										from={from}
										to={to}
										verb="owes"
										amount={debt.amount}
										action={
											<Button
												type="button"
												variant="outline"
												size="icon-sm"
												onClick={() => setPaying(paying === key ? null : key)}
												aria-label={`Mark as paid to ${to?.name ?? "Former member"}`}
												aria-expanded={paying === key}
												title="Mark as paid"
												className="shrink-0 rounded-full text-muted-foreground">
												<HandCoins aria-hidden="true" className="size-4" />
											</Button>
										}
									/>
									{paying === key && (
										<div className="mt-3">
											<LogPaymentForm
												groupId={groupId}
												fromId={debt.fromId}
												toId={debt.toId}
												toName={to?.name ?? "Former member"}
												owed={debt.amount}
												onDone={() => setPaying(null)}
											/>
										</div>
									)}
								</li>
							);
						})}
					</ul>
				)}
			</Card>

			<Card className="gap-0 rounded-2xl py-0 shadow-sm">
				<h2 className="border-b px-4 py-4 font-heading text-lg font-semibold sm:px-5">
					Payment history
				</h2>
				<PaymentHistory
					groupId={groupId}
					transactions={transactions.data ?? []}
					memberById={memberById}
				/>
			</Card>
		</section>
	);
}

export default GroupBalances;

import { useState } from "react";
import { useQueries, useQuery } from "@tanstack/react-query";
import { useParams } from "react-router";
import { HandCoins, Wallet } from "lucide-react";
import { Card } from "@/components/ui/card";
import { FormerMemberAvatar, UserAvatar } from "@/components/ui/avatar";
import BalancePerson from "@/components/BalancePerson";
import LogPaymentForm from "@/components/LogPaymentForm";
import PaymentHistory from "@/components/PaymentHistory";
import { Button } from "@/components/ui/button";
import { authClient } from "@/lib/client";
import { calculateBalances, simplifyDebts } from "@/lib/balances";
import {
	errorMessage,
	itemsQuery,
	membersQuery,
	transactionsQuery,
	tripsQuery
} from "@/lib/queries";
import { cn, formatPrice } from "@/lib/utils";

function GroupBalances() {
	const { groupId = "" } = useParams();
	const { data: session } = authClient.useSession();
	// The debt ("fromId-toId") whose payment form is open
	const [paying, setPaying] = useState<string | null>(null);
	const trips = useQuery(tripsQuery(groupId));
	const members = useQuery(membersQuery(groupId));
	const transactions = useQuery(transactionsQuery(groupId));
	// Only trips someone paid for count towards balances (same queries as the trip cards, so they're usually cached)
	const paidTrips = trips.data?.filter((trip) => trip.paidById) ?? [];
	const tripItems = useQueries({
		queries: paidTrips.map((trip) => itemsQuery(groupId, trip.id))
	});

	const queries = [trips, members, transactions, ...tripItems];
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

	const { debts: pairDebts, totals } = calculateBalances(
		paidTrips,
		new Map(paidTrips.map((trip, index) => [trip.id, tripItems[index].data ?? []])),
		transactions.data ?? []
	);
	// Show the fewest payments that settle everyone, so debts that go around in a circle cancel out
	const debts = simplifyDebts(totals);
	// Explains why someone might now pay a different person than the one they owed
	const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`;
	const simplifiedNote =
		debts.length >= pairDebts.length
			? null
			: debts.length === 0
				? `${plural(pairDebts.length, "debt")} cancelled each other out.`
				: `Simplified ${plural(pairDebts.length, "debt")} into ${plural(debts.length, "payment")}, so money doesn’t go around in circles.`;
	const memberById = new Map(members.data?.map((member) => [member.id, member]));
	// People who left or were removed but still owe or are owed money, so the totals still add up
	const formerIds = [...totals.keys()].filter((id) => !memberById.has(id) && totals.get(id) !== 0);
	const hasPendingItems = tripItems.some((query) =>
		query.data?.some((item) => item.price === null || item.wantedBy.length === 0)
	);

	return (
		<section aria-label="Group balances" className="flex flex-col gap-4">
			{hasPendingItems && (
				<p className="text-sm text-muted-foreground">
					Some items on paid trips are missing a price or members and aren’t included in balances.
				</p>
			)}
			<Card className="gap-0 rounded-2xl py-0 shadow-sm">
				<div className="space-y-2 px-4 py-4 sm:px-5">
					<h2 className="font-heading text-lg font-semibold">Who owes who</h2>
					<p className="text-sm text-muted-foreground">
						Balances update when paid trips or payments change. If someone has paid too much, the
						difference is owed back to them.
					</p>
					{simplifiedNote && <p className="text-sm text-muted-foreground">{simplifiedNote}</p>}
				</div>
				{debts.length === 0 ? (
					<div className="flex flex-col items-center gap-2 border-t px-4 py-8 text-center">
						<Wallet aria-hidden="true" className="size-8 text-primary" />
						<p className="font-heading font-semibold">
							{hasPendingItems ? "No outstanding balances yet" : "Everyone is settled up"}
						</p>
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
							// Only the person who owes can log that they paid
							const canPay = debt.fromId === session?.user.id;
							return (
								<li key={key} className="flex flex-col px-4 py-4 sm:px-5">
									<div className="@container flex items-center gap-2">
										<div className="flex min-w-0 flex-1 items-center gap-[clamp(0.5rem,3cqw,1.5rem)]">
											<BalancePerson user={from} />
											<span className="shrink-0 text-sm text-muted-foreground">owes</span>
											<BalancePerson user={to} />
										</div>
										<p className="shrink-0 text-right font-heading text-base font-bold tabular-nums">
											{formatPrice(debt.amount)}
										</p>
										<div className="ml-2 size-8 shrink-0">
											{canPay && (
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
											)}
										</div>
									</div>
									{canPay && paying === key && (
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
				<h2 className="border-b px-4 py-4 font-heading text-lg font-semibold sm:px-5">Totals</h2>
				<ul aria-label="Totals" className="divide-y">
					{[...(members.data ?? []), ...formerIds.map((id) => ({ id }))].map((person) => {
						const total = totals.get(person.id) ?? 0;
						const member = memberById.get(person.id);
						return (
							<li key={person.id} className="flex items-center gap-3 px-4 py-4 sm:px-5">
								{member ? <UserAvatar user={member} size="sm" /> : <FormerMemberAvatar size="sm" />}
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
				<h2 className="border-b px-4 py-4 font-heading text-lg font-semibold sm:px-5">
					Payment history
				</h2>
				<PaymentHistory
					groupId={groupId}
					transactions={transactions.data ?? []}
					memberById={memberById}
					currentUserId={session?.user.id}
				/>
			</Card>
		</section>
	);
}

export default GroupBalances;

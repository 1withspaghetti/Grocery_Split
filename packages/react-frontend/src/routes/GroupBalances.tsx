import { useState } from "react";
import { useQueries, useQuery } from "@tanstack/react-query";
import { useParams } from "react-router";
import { ArrowRight, Wallet } from "lucide-react";
import { Card } from "@/components/ui/card";
import { UserAvatar } from "@/components/ui/avatar";
import EmptyState from "@/components/EmptyState";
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
			<h2 className="font-heading text-lg font-semibold">Who owes who</h2>
			<p className="text-sm text-muted-foreground">
				Balances update when paid trips or payments change. If someone has paid too much, the
				difference is owed back to them.
			</p>
			{simplifiedNote && <p className="text-sm text-muted-foreground">{simplifiedNote}</p>}
			{debts.length === 0 ? (
				<EmptyState
					icon={Wallet}
					title={hasPendingItems ? "No outstanding balances yet" : "Everyone is settled up"}
					description="Balances come from priced items on trips that someone paid for."
				/>
			) : (
				<ul aria-label="Who owes who" className="flex flex-col gap-3">
					{debts.map((debt) => {
						const from = memberById.get(debt.fromId);
						const to = memberById.get(debt.toId);
						const key = `${debt.fromId}-${debt.toId}`;
						// Only the person who owes can log that they paid
						const canPay = debt.fromId === session?.user.id;
						return (
							<li key={key}>
								<Card className="gap-0 rounded-2xl p-3 shadow-sm sm:p-4">
									<div className="flex items-center gap-3">
										{from && <UserAvatar user={from} size="sm" />}
										<p className="min-w-0 flex-1 text-sm">
											<span className="font-semibold">{from?.name ?? "Former member"}</span> owes{" "}
											<span className="font-semibold">{to?.name ?? "Former member"}</span>
										</p>
										<ArrowRight
											aria-hidden="true"
											className="size-4 shrink-0 text-muted-foreground"
										/>
										<p className="font-heading text-base font-bold tabular-nums">
											{formatPrice(debt.amount)}
										</p>
									</div>
									{canPay && paying !== key && (
										<Button
											type="button"
											variant="outline"
											size="sm"
											onClick={() => setPaying(key)}
											aria-label={`Mark as paid to ${to?.name ?? "Former member"}`}
											className="mt-3 self-end rounded-xl">
											Mark as paid
										</Button>
									)}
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
								</Card>
							</li>
						);
					})}
				</ul>
			)}

			<h2 className="font-heading text-lg font-semibold">Totals</h2>
			<ul aria-label="Totals" className="flex flex-col gap-3">
				{members.data?.map((member) => {
					const total = totals.get(member.id) ?? 0;
					return (
						<li key={member.id}>
							<Card className="flex-row items-center gap-3 rounded-2xl p-3 shadow-sm sm:p-4">
								<UserAvatar user={member} size="sm" />
								<p className="min-w-0 flex-1 truncate text-sm font-semibold">{member.name}</p>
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
							</Card>
						</li>
					);
				})}
			</ul>

			<h2 className="font-heading text-lg font-semibold">Payment history</h2>
			<PaymentHistory
				groupId={groupId}
				transactions={transactions.data ?? []}
				memberById={memberById}
				currentUserId={session?.user.id}
			/>
		</section>
	);
}

export default GroupBalances;

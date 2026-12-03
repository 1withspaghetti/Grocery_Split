import { useState } from "react";
import type { Transaction, User } from "@grocery-split/validation";
import { Card } from "@/components/ui/card";
import { UserAvatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { formatPrice } from "@/lib/utils";

// How many payments show before "Show all", so big groups don't get an endless list
const PREVIEW_COUNT = 10;

interface PaymentHistoryProps {
	transactions: Transaction[];
	memberById: Map<string, User>;
}

// Every payment logged in the group, newest first
function PaymentHistory({ transactions, memberById }: PaymentHistoryProps) {
	const [showAll, setShowAll] = useState(false);
	const newestFirst = [...transactions].sort(
		(a, b) => b.createdAt - a.createdAt || b.id.localeCompare(a.id)
	);
	const shown = showAll ? newestFirst : newestFirst.slice(0, PREVIEW_COUNT);

	if (newestFirst.length === 0) {
		return <p className="text-sm text-muted-foreground">No payments logged yet.</p>;
	}

	return (
		<div className="flex flex-col gap-3">
			<ul aria-label="Payment history" className="flex flex-col gap-3">
				{shown.map((transaction) => {
					const from = memberById.get(transaction.fromId);
					const to = memberById.get(transaction.toId);
					return (
						<li key={transaction.id}>
							<Card className="flex-row items-center gap-3 rounded-2xl p-3 shadow-sm sm:p-4">
								{from && <UserAvatar user={from} size="sm" />}
								<div className="min-w-0 flex-1">
									<p className="text-sm">
										<span className="font-semibold">{from?.name ?? "Former member"}</span> paid{" "}
										<span className="font-semibold">{to?.name ?? "Former member"}</span>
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

import type { PopulatedItem, Transaction, Trip } from "@grocery-split/validation";

export interface Debt {
	fromId: string;
	toId: string;
	amount: number;
}

export interface Balances {
	// "fromId owes toId amount", only between people who still owe each other
	debts: Debt[];
	// Positive if the member gets money back, negative if they owe money
	totals: Map<string, number>;
}

// Works out who owes who in a group:
// - Every priced item on a paid trip is split between the people sharing it by their share count,
//   and everyone except whoever paid for the trip owes them their part
// - A transaction means fromId paid toId back, so it lowers what fromId owes toId
// Amounts are added up in cents so the totals don't pick up floating point errors
export function calculateBalances(
	trips: Trip[],
	tripItems: Map<string, PopulatedItem[]>,
	transactions: Transaction[]
): Balances {
	// owed.get(a)?.get(b) is how many cents a owes b
	const owed = new Map<string, Map<string, number>>();
	const addOwed = (fromId: string, toId: string, cents: number) => {
		if (fromId === toId) return;
		const row = owed.get(fromId) ?? new Map<string, number>();
		row.set(toId, (row.get(toId) ?? 0) + cents);
		owed.set(fromId, row);
	};

	for (const trip of trips) {
		if (!trip.paidById) continue; // Nobody has paid for it yet

		for (const item of tripItems.get(trip.id) ?? []) {
			if (item.price === null) continue; // Not priced yet

			const totalParts = item.wantedBy.reduce((sum, share) => sum + BigInt(share.parts), 0n);
			if (totalParts === 0n) continue;
			// Allocate whole cents by largest remainder; IDs break ties independently of input order.
			// BigInt keeps the multiplication exact even for the largest allowed share counts.
			const priceCents = BigInt(Math.round(item.price * 100));
			const allocations = item.wantedBy.map((share) => {
				const weighted = priceCents * BigInt(share.parts);
				return {
					userId: share.userId,
					cents: weighted / totalParts,
					remainder: weighted % totalParts
				};
			});
			const allocated = allocations.reduce((sum, share) => sum + share.cents, 0n);
			allocations.sort((a, b) =>
				a.remainder === b.remainder
					? a.userId < b.userId
						? -1
						: a.userId > b.userId
							? 1
							: 0
					: a.remainder > b.remainder
						? -1
						: 1
			);
			const remaining = Number(priceCents - allocated);
			for (const [index, share] of allocations.entries()) {
				addOwed(share.userId, trip.paidById, Number(share.cents) + (index < remaining ? 1 : 0));
			}
		}
	}

	for (const transaction of transactions) {
		addOwed(transaction.fromId, transaction.toId, -Math.round(transaction.amount * 100));
	}

	// Net each pair out, so two people never owe each other at the same time
	const debts: Debt[] = [];
	const totalsInCents = new Map<string, number>();
	const memberIds = new Set([
		...owed.keys(),
		...[...owed.values()].flatMap((row) => [...row.keys()])
	]);
	const ids = [...memberIds].sort();

	for (const [index, a] of ids.entries()) {
		for (const b of ids.slice(index + 1)) {
			const cents = (owed.get(a)?.get(b) ?? 0) - (owed.get(b)?.get(a) ?? 0);
			if (cents === 0) continue;

			const [fromId, toId] = cents > 0 ? [a, b] : [b, a];
			const amount = Math.abs(cents) / 100;
			debts.push({ fromId, toId, amount });
			totalsInCents.set(fromId, (totalsInCents.get(fromId) ?? 0) - Math.abs(cents));
			totalsInCents.set(toId, (totalsInCents.get(toId) ?? 0) + Math.abs(cents));
		}
	}

	return {
		debts: debts.sort((a, b) => b.amount - a.amount),
		totals: new Map([...totalsInCents].map(([id, cents]) => [id, cents / 100]))
	};
}

// Turns everyone's totals into the fewest payments that settle the group.
// Debts that go around in a circle (A owes B, B owes C, C owes A) cancel out, and a group of
// n people never needs more than n - 1 payments. Everyone still pays or gets back the same total,
// only who pays who changes. Works in cents like calculateBalances.
export function simplifyDebts(totals: Map<string, number>): Debt[] {
	// Biggest amounts first, ids break ties so the result is always the same
	const byAmount = (a: [string, number], b: [string, number]) =>
		b[1] - a[1] || a[0].localeCompare(b[0]);
	const cents = [...totals].map(([id, total]): [string, number] => [id, Math.round(total * 100)]);
	const owedTo = cents.filter(([, total]) => total > 0).sort(byAmount);
	const owing = cents
		.filter(([, total]) => total < 0)
		.map(([id, total]): [string, number] => [id, -total])
		.sort(byAmount);

	const payments: Debt[] = [];
	let i = 0;
	let j = 0;
	// Whoever owes the most pays whoever is owed the most, until one of them is settled
	while (i < owing.length && j < owedTo.length) {
		const amount = Math.min(owing[i][1], owedTo[j][1]);
		payments.push({ fromId: owing[i][0], toId: owedTo[j][0], amount: amount / 100 });
		owing[i][1] -= amount;
		owedTo[j][1] -= amount;
		if (owing[i][1] === 0) i++;
		if (owedTo[j][1] === 0) j++;
	}

	return payments;
}

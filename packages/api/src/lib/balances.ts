import type { Transaction } from "@grocery-split/validation";

export interface Debt {
	fromId: string;
	toId: string;
	amount: number;
}

// Combine fractional-cent purchase debts with payments, then net each pair.
export function calculateBalances(
	purchaseDebts: { fromId: string; toId: string; cents: number }[],
	transactions: Pick<Transaction, "fromId" | "toId" | "amount">[]
): Map<string, number> {
	const owed = new Map<string, Map<string, number>>();
	const addOwed = (fromId: string, toId: string, cents: number) => {
		if (fromId === toId) return;
		const row = owed.get(fromId) ?? new Map<string, number>();
		row.set(toId, (row.get(toId) ?? 0) + cents);
		owed.set(fromId, row);
	};

	for (const debt of purchaseDebts) {
		addOwed(debt.fromId, debt.toId, debt.cents);
	}

	for (const transaction of transactions) {
		addOwed(transaction.fromId, transaction.toId, -Math.round(transaction.amount * 100));
	}

	// Net each pair out, so two people never owe each other at the same time
	const totalsInCents = new Map<string, number>();
	const memberIds = new Set([
		...owed.keys(),
		...[...owed.values()].flatMap((row) => [...row.keys()])
	]);
	const ids = [...memberIds].sort();

	for (const [index, a] of ids.entries()) {
		for (const b of ids.slice(index + 1)) {
			const cents = (owed.get(a)?.get(b) ?? 0) - (owed.get(b)?.get(a) ?? 0);
			if (Math.abs(cents) < 1e-8) continue;

			const [fromId, toId] = cents > 0 ? [a, b] : [b, a];
			totalsInCents.set(fromId, (totalsInCents.get(fromId) ?? 0) - Math.abs(cents));
			totalsInCents.set(toId, (totalsInCents.get(toId) ?? 0) + Math.abs(cents));
		}
	}

	// Round final balances together so their whole-cent totals still sum to zero.
	// Largest fractional remainders receive the remaining cents; user IDs break ties.
	const rounded = [...totalsInCents].map(([id, value]) => {
		const nearest = Math.round(value);
		const stable = Math.abs(value - nearest) < 1e-8 ? nearest : value;
		const cents = Math.floor(stable);
		return { id, cents, remainder: stable - cents };
	});
	const remaining = -rounded.reduce((sum, person) => sum + person.cents, 0);
	if (remaining < 0 || remaining > rounded.length) {
		throw new Error("Could not reconcile group balances");
	}
	rounded.sort((a, b) => {
		// Treat floating-point noise in otherwise equal remainders as a tie.
		const difference = Math.round(b.remainder * 1e8) - Math.round(a.remainder * 1e8);
		return difference || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
	});
	for (let index = 0; index < remaining; index++) rounded[index].cents++;

	return new Map(rounded.map(({ id, cents }) => [id, cents === 0 ? 0 : cents / 100]));
}

// Turns everyone's totals into a short list of payments that settle the group.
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

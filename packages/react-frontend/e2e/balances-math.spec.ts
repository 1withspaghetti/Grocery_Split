import { test, expect } from "@playwright/test";
import { calculateBalances, simplifyDebts } from "../../api/src/lib/balances.ts";

test("applies payments and reverses an overpaid debt", () => {
	const result = calculateBalances(
		[{ fromId: "a", toId: "payer", cents: 300 }],
		[{ fromId: "a", toId: "payer", amount: 4 }]
	);
	expect(result.get("a")).toBe(1);
	expect(simplifyDebts(result)).toEqual([{ fromId: "payer", toId: "a", amount: 1 }]);
});

test("cancels circular debts without changing anyone's total", () => {
	const result = calculateBalances(
		[],
		[
			{ fromId: "a", toId: "b", amount: 1 },
			{ fromId: "b", toId: "c", amount: 1 },
			{ fromId: "c", toId: "d", amount: 1 },
			{ fromId: "d", toId: "a", amount: 1 }
		]
	);
	expect([...result.values()].every((total) => total === 0)).toBe(true);
	expect(simplifyDebts(result)).toEqual([]);
});

test("rounds final balances deterministically while keeping the group settled", () => {
	const purchases = [
		{ fromId: "bob", toId: "alice", cents: 1.5 },
		{ fromId: "carol", toId: "alice", cents: 1.5 }
	];
	const result = calculateBalances(purchases, []);
	expect(Object.fromEntries(result)).toEqual({ alice: 0.03, bob: -0.01, carol: -0.02 });
	expect(Object.fromEntries(calculateBalances([...purchases].reverse(), []))).toEqual(
		Object.fromEntries(result)
	);
	expect(simplifyDebts(result)).toEqual([
		{ fromId: "carol", toId: "alice", amount: 0.02 },
		{ fromId: "bob", toId: "alice", amount: 0.01 }
	]);
});

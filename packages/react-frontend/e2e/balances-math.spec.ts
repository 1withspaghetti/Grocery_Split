import { test, expect } from "@playwright/test";
import type { PopulatedItem, Transaction, Trip } from "@grocery-split/validation";
import { calculateBalances, simplifyDebts } from "../src/lib/balances.ts";

const trip = { id: "trip", paidById: "payer" } as Trip;
function balances(price: number, shares: [string, number][], transactions: Transaction[] = []) {
	const item = {
		price,
		wantedBy: shares.map(([userId, parts]) => ({ userId, parts }))
	} as PopulatedItem;
	return calculateBalances([trip], new Map([[trip.id, [item]]]), transactions);
}

test("allocates every cent with deterministic largest remainders", () => {
	const shares: [string, number][] = [
		["c", 1],
		["a", 1],
		["b", 1]
	];
	const result = balances(10, shares);
	expect(result.totals.get("a")).toBe(-3.34);
	expect(result.totals.get("b")).toBe(-3.33);
	expect(result.totals.get("c")).toBe(-3.33);
	expect(result.totals.get("payer")).toBe(10);
	expect(balances(10, [...shares].reverse()).totals).toEqual(result.totals);
	expect(balances(0.01, shares).totals.get("a")).toBe(-0.01);
	expect(balances(0.01, shares).totals.get("payer")).toBe(0.01);
});

test("handles weighted shares, the payer's own share, large weights, and payments", () => {
	const weighted = balances(0.05, [
		["a", 1],
		["b", 2],
		["payer", 1]
	]);
	expect(weighted.totals.get("a")).toBe(-0.01);
	expect(weighted.totals.get("b")).toBe(-0.03);
	expect(weighted.totals.get("payer")).toBe(0.04);
	const large = balances(99999, [
		["a", 2147483647],
		["b", 2147483646]
	]);
	expect(Math.round(-(large.totals.get("a")! + large.totals.get("b")!) * 100)).toBe(9999900);
	const payment = { fromId: "a", toId: "payer", amount: 4 } as Transaction;
	const corrected = balances(3, [["a", 1]], [payment]);
	expect(corrected.totals.get("a")).toBe(1);
	expect(simplifyDebts(corrected.totals)).toEqual([{ fromId: "payer", toId: "a", amount: 1 }]);
});

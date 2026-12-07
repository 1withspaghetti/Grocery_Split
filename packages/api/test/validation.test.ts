import { validator } from "@grocery-split/validation";
import { describe, expect, it } from "vitest";

describe("item validation", () => {
	const validItem = { name: "Milk", quantity: null, notes: null, price: 0, tripId: null };

	it("accepts an item with a zero price", () => {
		expect(validator.item.safeParse(validItem).success).toBe(true);
	});

	it("rejects a negative price", () => {
		expect(validator.item.safeParse({ ...validItem, price: -1 }).success).toBe(false);
	});

	it("accepts cents and rejects fractional cents on item creation and update", () => {
		for (const price of [0, 0.01, 0.29, 99999, 99998.99]) {
			expect(validator.item.safeParse({ ...validItem, price }).success).toBe(true);
		}
		for (const price of [1.005, 0.001, 99998.999]) {
			expect(validator.item.safeParse({ ...validItem, price }).success).toBe(false);
			expect(validator.item.partial().safeParse({ price }).success).toBe(false);
		}
	});

	it("rejects an empty name", () => {
		expect(validator.item.safeParse({ ...validItem, name: "" }).success).toBe(false);
	});

	it("requires a trip ID or explicit null on creation", () => {
		const withoutTripId = { name: validItem.name, quantity: null, notes: null, price: 0 };
		expect(validator.item.safeParse(withoutTripId).success).toBe(false);
		expect(validator.item.safeParse(validItem).success).toBe(true);
	});
});

describe("payment validation", () => {
	it("accepts cents and rejects fractional cents on creation and update", () => {
		const payment = { fromId: "user000000000001", toId: "user000000000002", note: null };
		for (const amount of [0, 0.01, 0.29, 99998.99, 99999]) {
			expect(validator.transaction.safeParse({ ...payment, amount }).success).toBe(true);
		}
		for (const amount of [1.005, 0.001, 99998.999, 99999.01, 100000]) {
			expect(validator.transaction.safeParse({ ...payment, amount }).success).toBe(false);
			expect(validator.transaction.partial().safeParse({ amount }).success).toBe(false);
		}
	});
});

describe("item share validation", () => {
	const first = { userId: "user000000000001", parts: 1 };
	const second = { userId: "user000000000002", parts: 2 };

	it("accepts shares for two different users", () => {
		expect(validator.itemShares.safeParse([first, second]).success).toBe(true);
	});

	it("accepts an empty list of shares", () => {
		expect(validator.itemShares.safeParse([]).success).toBe(true);
	});

	it("rejects multiple shares for the same user", () => {
		expect(validator.itemShares.safeParse([first, { ...first, parts: 2 }]).success).toBe(false);
	});
});

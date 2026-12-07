import type { Group } from "./group.ts";
import type { ID } from "./id.ts";
import type { User } from "./user.ts";

export interface Trip {
	id: ID;
	name: string;
	paidById: User["id"] | null;
	groupId: Group["id"];
	createdAt: number;
	createdById: User["id"];
}

export interface PopulatedTrip {
	id: ID;
	name: string;
	paidById: User["id"] | null;
	groupId: Group["id"];
	createdAt: number;
	createdById: User["id"];
	count: number;
	pricedCount: number;
	incompleteCount: number;
	totalPrice: number | null; // null when there are no prices
}

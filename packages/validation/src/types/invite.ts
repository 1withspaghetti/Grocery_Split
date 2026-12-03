import type { Group } from "./group.ts";
import type { User } from "./user.ts";

export interface Invite {
	code: string;
	groupId: Group["id"];
	expires: number;
	createdAt: number;
	createdById: User["id"];
}

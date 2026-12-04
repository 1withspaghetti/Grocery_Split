import z from "zod";
import { idValidator } from "./id.ts";
import { money } from "./money.ts";

export const transaction = z.strictObject({
	note: z.string().max(1024).nullable(),
	amount: money,
	fromId: idValidator,
	toId: idValidator
});

export type NewTransaction = z.infer<typeof transaction>;

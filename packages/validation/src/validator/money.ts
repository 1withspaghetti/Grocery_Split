import z from "zod";

// Allow ordinary binary floating-point noise, but not fractions of a cent.
export const money = z
	.number()
	.min(0)
	.max(99_999)
	.refine(
		(value) => Math.abs(value * 100 - Math.round(value * 100)) < 0.0000001,
		"Amount must have at most two decimal places"
	);

export { cn } from "cn";

// "Maya Lee" -> "ML"
export function initials(name: string) {
	return name
		.trim()
		.split(/\s+/)
		.slice(0, 2)
		.map((word) => word[0])
		.join("")
		.toUpperCase();
}

export function formatPrice(amount: number) {
	return amount.toLocaleString("en-US", { style: "currency", currency: "USD" });
}

// Keep incomplete or invalid input intact so validation can handle it.
export function formatPriceInput(value: string) {
	const trimmed = value.trim();
	if (!/^\d+(?:\.\d*)?$|^\.\d+$/.test(trimmed)) return value;
	const [whole, fraction = ""] = trimmed.split(".");
	let cents = BigInt(whole || "0") * 100n + BigInt((fraction + "00").slice(0, 2));
	if (fraction.length > 2 && fraction[2]! >= "5") cents++;
	return cents <= 9_999_900n ? (Number(cents) / 100).toFixed(2) : value;
}

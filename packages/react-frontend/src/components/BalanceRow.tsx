import type { ReactNode } from "react";
import type { User } from "@grocery-split/validation";
import { ArrowRight } from "lucide-react";
import BalancePerson from "@/components/BalancePerson";
import { formatPrice } from "@/lib/utils";

interface BalanceRowProps {
	from?: User;
	to?: User;
	verb: "owes" | "paid";
	amount: number;
	date?: string;
	action?: ReactNode;
}

function BalanceRow({ from, to, verb, amount, date, action }: BalanceRowProps) {
	return (
		<div className="@container">
			<div className="grid grid-cols-[minmax(0,1fr)_2.5rem_minmax(0,1fr)_5.75rem_2.25rem] items-center gap-1 @md:grid-cols-[minmax(0,0.8fr)_2.5rem_minmax(0,1.2fr)_1rem_5rem_2rem] @md:gap-3">
				<BalancePerson user={from} align="start" />
				<span className="text-center text-sm text-muted-foreground">{verb}</span>
				<BalancePerson user={to} />
				<div className="grid min-w-0 grid-cols-[1rem_minmax(0,1fr)] items-center gap-1 @md:contents">
					<ArrowRight
						aria-hidden="true"
						className="size-4 justify-self-center text-muted-foreground @md:translate-x-1"
					/>
					<p
						className="truncate text-right font-heading text-base font-bold tabular-nums @md:overflow-visible @md:whitespace-normal @md:break-all"
						title={date ? `${formatPrice(amount)} · ${date}` : formatPrice(amount)}>
						{formatPrice(amount)}
						{date && <span className="sr-only">, {date}</span>}
					</p>
				</div>
				<div className="size-8 justify-self-end">{action}</div>
			</div>
		</div>
	);
}

export default BalanceRow;

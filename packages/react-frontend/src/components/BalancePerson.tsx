import type { User } from "@grocery-split/validation";
import { FormerMemberAvatar, UserAvatar } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";

function BalancePerson({ user, align = "center" }: { user?: User; align?: "start" | "center" }) {
	const name = user?.name ?? "Former member";
	return (
		<div
			className={cn(
				"flex min-w-0 flex-col items-center gap-1 @md:flex-row @md:gap-2",
				align === "start" ? "@md:justify-start" : "@md:justify-center"
			)}
			title={name}>
			{user ? <UserAvatar user={user} size="sm" /> : <FormerMemberAvatar size="sm" />}
			<span className="w-full truncate text-center text-xs font-semibold @md:w-auto @md:text-left @md:text-sm">
				{name}
			</span>
		</div>
	);
}

export default BalancePerson;

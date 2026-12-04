import type { User } from "@grocery-split/validation";
import { FormerMemberAvatar, UserAvatar } from "@/components/ui/avatar";

function BalancePerson({ user }: { user?: User }) {
	const name = user?.name ?? "Former member";
	return (
		<div className="flex w-20 min-w-0 shrink flex-col items-center gap-1" title={name}>
			{user ? <UserAvatar user={user} size="sm" /> : <FormerMemberAvatar size="sm" />}
			<span className="w-full truncate text-center text-xs font-semibold">{name}</span>
		</div>
	);
}

export default BalancePerson;

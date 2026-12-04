import { UserRound } from "lucide-react";
import type { User } from "@grocery-split/validation";
import { Avatar, AvatarFallback, UserAvatar } from "@/components/ui/avatar";

function BalancePerson({ user }: { user?: User }) {
	const name = user?.name ?? "Former member";
	return (
		<div className="flex min-w-0 max-w-20 flex-1 flex-col items-center gap-1" title={name}>
			{user ? (
				<UserAvatar user={user} size="sm" />
			) : (
				<Avatar size="sm">
					<AvatarFallback>
						<UserRound aria-hidden="true" className="size-4" />
					</AvatarFallback>
				</Avatar>
			)}
			<span className="w-full truncate text-center text-xs font-semibold">{name}</span>
		</div>
	);
}

export default BalancePerson;

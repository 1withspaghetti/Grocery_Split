import type { User } from "@grocery-split/validation";
import { FormerMemberAvatar, UserAvatar } from "@/components/ui/avatar";

export default function MemberAvatarTile({ name, user }: { name: string; user?: User }) {
	return (
		<>
			{user ? <UserAvatar user={user} size="lg" /> : <FormerMemberAvatar size="lg" />}
			<span className="w-full truncate text-center text-xs" title={name}>
				{name}
			</span>
		</>
	);
}

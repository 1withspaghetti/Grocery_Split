import type { User } from "@grocery-split/validation";
import MemberAvatarTile from "@/components/MemberAvatarTile";
import { authClient } from "@/lib/client";

function ShareMemberPicker({ members, onAdd }: { members: User[]; onAdd: (id: string) => void }) {
	const { data: session } = authClient.useSession();
	const sortedMembers = [...members].sort(
		(a, b) =>
			Number(b.id === session?.user.id) - Number(a.id === session?.user.id) ||
			a.name.localeCompare(b.name, undefined, { sensitivity: "base" }) ||
			a.id.localeCompare(b.id)
	);

	return (
		<div
			role="group"
			aria-label="Add a group member"
			className="flex max-w-full gap-2 overflow-x-auto overscroll-x-contain pb-2">
			{sortedMembers.map((member) => (
				<button
					key={member.id}
					type="button"
					aria-label={`Add ${member.name}`}
					title={member.name}
					className="flex w-16 shrink-0 flex-col items-center gap-1 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
					onClick={() => onAdd(member.id)}>
					<MemberAvatarTile user={member} name={member.name} />
				</button>
			))}
			{!members.length && <p className="text-xs text-muted-foreground">All members are sharing.</p>}
		</div>
	);
}
export default ShareMemberPicker;

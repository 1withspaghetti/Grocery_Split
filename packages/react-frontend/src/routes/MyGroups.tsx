import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Card } from "@/components/ui/card";
import { AvatarGroup, UserAvatar } from "@/components/ui/avatar";
import { Link, useNavigate, useSearchParams } from "react-router";
import { ChevronRight, Users } from "lucide-react";
import AddButton from "@/components/AddButton";
import EmptyState from "@/components/EmptyState";
import GroupForm from "@/components/GroupForm";
import { authClient } from "@/lib/client";
import { errorMessage, groupsQuery, membersQuery } from "@/lib/queries";
import { client } from "@/lib/client";
import { parseResponse } from "hono/client";
import { useState } from "react";
import type { User } from "@grocery-split/validation";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuGroup,
	DropdownMenuItem,
	DropdownMenuTrigger
} from "@/components/ui/dropdown-menu";

function GroupCard({
	group,
	currentUserId
}: {
	group: { id: string; name: string };
	currentUserId?: string;
}) {
	const { data: members } = useQuery(membersQuery(group.id));
	// You're already shown at the top of the page, so only show the other members
	const otherMembers = members?.filter((member) => member.id !== currentUserId);

	return (
		<Link
			to={`/groups/${group.id}/list`}
			className="min-w-0 rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
			<Card className="h-full flex-row items-stretch gap-0 rounded-2xl p-0 shadow-sm transition-colors hover:bg-muted/30">
				<div className="flex min-w-0 flex-1 items-center gap-2 p-3 sm:gap-3 sm:p-4">
					<div className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-muted font-heading font-semibold text-muted-foreground sm:size-10">
						{group.name[0]}
					</div>
					<div className="flex min-h-13 min-w-0 flex-1 flex-col justify-center sm:min-h-14">
						<h2 className="truncate text-sm font-semibold sm:text-base" title={group.name}>
							{group.name}
						</h2>
						{otherMembers && otherMembers.length > 0 && (
							<AvatarGroup className="mt-2 min-h-6">
								{otherMembers.map((member) => (
									<UserAvatar key={member.id} user={member} size="sm" />
								))}
							</AvatarGroup>
						)}
					</div>
					<ChevronRight aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
				</div>
			</Card>
		</Link>
	);
}

function MyGroups() {
	const { data: session } = authClient.useSession();
	const { data: groups, error, isPending } = useQuery(groupsQuery);
	const queryClient = useQueryClient();
	const [searchParams, setSearchParams] = useSearchParams();
	const initialCode = searchParams.get("invite") ?? "";
	const [adding, setAdding] = useState(() => searchParams.has("invite"));
	const create = useMutation({
		mutationFn: (name: string) => parseResponse(client.api.groups.$post({ json: { name } })),
		onSuccess: () => {
			void queryClient.invalidateQueries({ queryKey: groupsQuery.queryKey, exact: true });
			setAdding(false);
		}
	});

	const navigate = useNavigate();

	function signout() {
		authClient
			.signOut({
				callbackURL: new URL("/", import.meta.env.VITE_FRONTEND_BASE).toString()
			})
			.then(() => navigate("/"));
	}

	return (
		<main className="mx-auto flex min-h-dvh w-full max-w-6xl flex-col gap-4 bg-background p-3 sm:gap-6 sm:p-6 lg:p-8">
			<header className="flex items-center justify-between gap-4">
				<div>
					<h1 className="font-heading text-xl font-bold sm:text-2xl">My Groups</h1>
				</div>
				{session && (
					<DropdownMenu>
						<DropdownMenuTrigger render={<UserAvatar user={session.user as User} />}>
							Open
						</DropdownMenuTrigger>
						<DropdownMenuContent>
							<DropdownMenuGroup>
								<DropdownMenuItem onClick={signout}>Log Out</DropdownMenuItem>
							</DropdownMenuGroup>
						</DropdownMenuContent>
					</DropdownMenu>
				)}
			</header>

			<section aria-label="Your groups" className="grid grid-cols-1 gap-3 sm:gap-4">
				{adding && groups && (
					<GroupForm
						onCreate={create.mutate}
						onCancel={() => {
							setAdding(false);
							setSearchParams(
								(params) => {
									params.delete("invite");
									return params;
								},
								{ replace: true }
							);
						}}
						initialCode={initialCode}
						isPending={create.isPending}
						error={create.error ? errorMessage(create.error) : undefined}
					/>
				)}
				{isPending && <p className="text-sm text-muted-foreground">Loading groups…</p>}
				{error && (
					<p role="alert" className="text-sm text-destructive">
						{errorMessage(error)}
					</p>
				)}
				{groups?.map((group) => (
					<GroupCard key={group.id} group={group} currentUserId={session?.user.id} />
				))}
				{groups?.length === 0 && !adding && (
					<EmptyState
						icon={Users}
						title="No groups yet"
						description="Create a group to start splitting your groceries."
					/>
				)}
			</section>

			<AddButton label="Create a group" disabled={adding} onClick={() => setAdding(true)} />
		</main>
	);
}

export default MyGroups;

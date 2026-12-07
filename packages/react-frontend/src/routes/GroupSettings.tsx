import { useEffect, useId, useState, type FormEvent } from "react";
import { validator, type Group, type Invite, type User } from "@grocery-split/validation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { parseResponse } from "hono/client";
import { useNavigate, useParams } from "react-router";
import { UserAvatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import DeleteConfirmationDialog from "@/components/DeleteConfirmationDialog";
import { authClient, client } from "@/lib/client";
import { errorMessage, groupQuery, groupsQuery, membersQuery } from "@/lib/queries";
import { cn } from "@/lib/utils";
import { queryKeys } from "@/lib/queryKeys";

interface GroupSettingsFormProps {
	group: Group;
	members: User[];
}

function GroupSettingsForm({ group, members }: GroupSettingsFormProps) {
	const { data: session } = authClient.useSession();
	const queryClient = useQueryClient();
	const navigate = useNavigate();
	const [deleteOpen, setDeleteOpen] = useState(false);
	const [leaveOpen, setLeaveOpen] = useState(false);
	// The member the owner is about to remove
	const [removing, setRemoving] = useState<User | null>(null);
	const [copyStatus, setCopyStatus] = useState("");
	const nameId = useId();
	const [name, setName] = useState(group.name);
	const [nameError, setNameError] = useState("");
	const [nameStatus, setNameStatus] = useState("");
	const [newOwner, setNewOwner] = useState(group.ownerId);
	const [ownerStatus, setOwnerStatus] = useState("");
	const param = { groupId: group.id };
	const isOwner = session?.user.id === group.ownerId;
	const sortedMembers = [...members].sort((a, b) => {
		if (a.id === group.ownerId) return b.id === group.ownerId ? 0 : -1;
		if (b.id === group.ownerId) return 1;
		return a.name.localeCompare(b.name, undefined, { sensitivity: "base" });
	});

	const invites = useQuery({
		queryKey: queryKeys.invites(group.id),
		queryFn: () => parseResponse(client.api.groups[":groupId"].invites.$get({ param }))
	});
	const invite = invites.data?.find((item) => item.createdById === session?.user.id);
	const inviteLink = invite
		? `https://grocery-split.tyler.place/invite/${encodeURIComponent(invite.code)}`
		: "";
	function copyInvite(value: string, label: "code" | "link") {
		if (!navigator.clipboard) {
			setCopyStatus(`Couldn't copy the ${label}. Select it to copy manually.`);
			return;
		}
		void navigator.clipboard.writeText(value).then(
			() => setCopyStatus(`${label === "code" ? "Code" : "Link"} copied.`),
			() => setCopyStatus(`Couldn't copy the ${label}. Select it to copy manually.`)
		);
	}
	useEffect(() => {
		if (!invite) return;
		const timer = window.setTimeout(
			() => {
				void queryClient.invalidateQueries({ queryKey: queryKeys.invites(group.id) });
			},
			Math.max(1000, invite.expires - Date.now())
		);
		return () => window.clearTimeout(timer);
	}, [invite, group.id, queryClient]);
	const generateInvite = useMutation({
		mutationFn: () => parseResponse(client.api.groups[":groupId"].invites.$post({ param })),
		onSuccess: (created) => {
			queryClient.setQueryData<Invite[]>(queryKeys.invites(group.id), (current) => [
				...(current ?? []).filter((item) => item.createdById !== created.createdById),
				created
			]);
			setCopyStatus("");
		}
	});

	const rename = useMutation({
		mutationFn: (name: string) =>
			parseResponse(client.api.groups[":groupId"].$patch({ param, json: { name } })),
		onSuccess: (saved) => {
			setName(saved.name);
			setNameStatus("Group name saved.");
			// Update the group header and the groups list.
			void queryClient.invalidateQueries({ queryKey: groupsQuery.queryKey, exact: true });
			void queryClient.invalidateQueries({ queryKey: groupQuery(group.id).queryKey, exact: true });
		},
		onError: (error) => setNameError(errorMessage(error))
	});

	const transfer = useMutation({
		mutationFn: (ownerId: string) =>
			parseResponse(client.api.groups[":groupId"].owner.$patch({ param, json: { ownerId } })),
		onSuccess: () => {
			setOwnerStatus("Ownership transferred.");
			void queryClient.invalidateQueries({ queryKey: groupQuery(group.id).queryKey, exact: true });
		},
		onError: (error) => setOwnerStatus(errorMessage(error))
	});

	const remove = useMutation({
		mutationFn: () => parseResponse(client.api.groups[":groupId"].$delete({ param })),
		onSuccess: () => {
			void queryClient.invalidateQueries({ queryKey: groupsQuery.queryKey, exact: true });
			void navigate("/groups", { replace: true });
		}
	});

	// Removes someone from the group, the owner can remove anyone else and anyone can remove themselves
	const removeMember = useMutation({
		mutationFn: (userId: string) =>
			parseResponse(
				client.api.groups[":groupId"].members[":userId"].$delete({ param: { ...param, userId } })
			),
		onSuccess: (_, userId) => {
			if (userId === session?.user.id) {
				void queryClient.invalidateQueries({ queryKey: groupsQuery.queryKey, exact: true });
				void navigate("/groups", { replace: true });
				return;
			}
			setRemoving(null);
			if (newOwner === userId) setNewOwner(group.ownerId);
			void queryClient.invalidateQueries({ queryKey: membersQuery(group.id).queryKey });
		}
	});

	function handleRename(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		const result = validator.group.safeParse({ name: name.trim() });
		if (!result.success) {
			setNameError("Enter a name to continue.");
			return;
		}
		rename.mutate(result.data.name);
	}

	function handleTransfer(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		const result = validator.groupOwner.safeParse({ ownerId: newOwner });
		if (!result.success) {
			setOwnerStatus("Pick a member to transfer ownership to.");
			return;
		}
		transfer.mutate(result.data.ownerId);
	}

	return (
		<div className="flex flex-col gap-5">
			<Card className="gap-0 rounded-2xl p-4 shadow-sm sm:p-5">
				<form
					noValidate
					onSubmit={handleRename}
					onBlur={(event) => {
						if (!event.currentTarget.contains(event.relatedTarget) && !rename.isPending) {
							setName(group.name);
							setNameError("");
						}
					}}
					className="flex flex-col gap-3">
					<label htmlFor={nameId} className="font-heading text-base font-semibold">
						Group name
					</label>
					<Input
						id={nameId}
						name="name"
						value={name}
						onChange={(event) => {
							setName(event.target.value);
							setNameError("");
							setNameStatus("");
						}}
						required
						maxLength={128}
						autoComplete="off"
						aria-invalid={Boolean(nameError)}
						aria-describedby={nameError ? `${nameId}-error` : undefined}
						className="h-12 rounded-xl px-4 text-base md:text-base"
					/>
					{nameError && (
						<p id={`${nameId}-error`} role="alert" className="text-sm text-destructive">
							{nameError}
						</p>
					)}
					{nameStatus && (
						<p role="status" className="text-sm text-muted-foreground">
							{nameStatus}
						</p>
					)}
					<Button
						type="submit"
						disabled={name.trim() === group.name || rename.isPending}
						className="h-11 w-full rounded-xl font-semibold">
						Save name
					</Button>
				</form>
			</Card>

			<Card className="gap-3 rounded-2xl p-4 shadow-sm sm:p-5">
				<h2 className="font-heading text-base font-semibold">Invite members</h2>
				<p className="text-sm text-muted-foreground">
					Generate an invite code or link to share with someone joining this group.
				</p>
				<div className="flex flex-col gap-2">
					<div className="flex gap-2">
						<Input
							aria-label="Invite code"
							placeholder="No code generated"
							value={invite?.code ?? ""}
							readOnly
							className="h-11 min-w-0 rounded-xl"
						/>
						<Button
							type="button"
							variant="outline"
							disabled={!invite}
							className="h-11 w-28 shrink-0 rounded-xl"
							onClick={() => invite && copyInvite(invite.code, "code")}>
							Copy code
						</Button>
					</div>
					<div className="flex gap-2">
						<Input
							aria-label="Invite link"
							placeholder="No link generated"
							value={inviteLink}
							readOnly
							className="h-11 min-w-0 rounded-xl"
						/>
						<Button
							type="button"
							variant="outline"
							disabled={!invite}
							className="h-11 w-28 shrink-0 rounded-xl"
							onClick={() => copyInvite(inviteLink, "link")}>
							Copy link
						</Button>
					</div>
				</div>
				<Button
					type="button"
					disabled={generateInvite.isPending || invites.isPending}
					onClick={() => generateInvite.mutate()}
					className="h-11 w-full rounded-xl font-semibold">
					Generate code
				</Button>
				<p className="text-sm text-muted-foreground">
					{invite
						? `Expires ${new Date(invite.expires).toLocaleString()}.`
						: "Codes expire after 7 days."}{" "}
					Generating a new code replaces your previous code for this group.
				</p>
				{copyStatus && (
					<p role="status" className="text-sm text-muted-foreground">
						{copyStatus}
					</p>
				)}
				{(invites.error || generateInvite.error) && (
					<p role="alert" className="text-sm text-destructive">
						{errorMessage((generateInvite.error || invites.error)!)}
					</p>
				)}
			</Card>

			<Card className="gap-0 rounded-2xl p-4 shadow-sm sm:p-5">
				<form
					onSubmit={handleTransfer}
					onBlur={(event) => {
						if (!event.currentTarget.contains(event.relatedTarget) && !transfer.isPending) {
							setNewOwner(group.ownerId);
							setOwnerStatus("");
						}
					}}
					className="flex flex-col gap-3">
					<fieldset disabled={!isOwner} className="flex flex-col gap-3">
						<legend className="mb-1 font-heading text-base font-semibold">Member Management</legend>
						<p className="text-sm text-muted-foreground">
							{isOwner
								? "Pick a member to hand ownership of this group to."
								: "Only the current owner can hand this group to someone else."}
						</p>
						<div className="flex flex-col gap-2">
							{members.length <= 1 && (
								<p className="text-sm text-muted-foreground">No other members yet.</p>
							)}
							{sortedMembers.map((member) => (
								<label
									key={member.id}
									className={cn(
										"flex min-h-12 items-center gap-3 rounded-xl border px-3 py-2 transition-colors has-focus-visible:ring-2 has-focus-visible:ring-ring",
										isOwner && member.id !== group.ownerId && "cursor-pointer",
										newOwner === member.id
											? "border-primary bg-primary/5"
											: isOwner && member.id !== group.ownerId && "hover:bg-muted/30"
									)}>
									<input
										type="radio"
										name="owner"
										value={member.id}
										disabled={member.id === group.ownerId || member.id === session?.user.id}
										checked={newOwner === member.id}
										onChange={() => {
											setNewOwner(member.id);
											setOwnerStatus("");
										}}
										className="sr-only"
									/>
									<UserAvatar user={member} size="sm" />
									<span className="flex-1 text-sm font-medium">{member.name}</span>
									{member.id === group.ownerId && (
										<span className="text-xs text-muted-foreground">Current owner</span>
									)}
									{isOwner && member.id !== group.ownerId && (
										<Button
											type="button"
											variant="ghost"
											size="sm"
											aria-label={`Remove ${member.name}`}
											onClick={(event) => {
												event.preventDefault();
												removeMember.reset();
												setRemoving(member);
											}}
											className="text-destructive">
											Remove
										</Button>
									)}
								</label>
							))}
						</div>
					</fieldset>
					{ownerStatus && (
						<p role="status" className="text-sm text-muted-foreground">
							{ownerStatus}
						</p>
					)}
					<Button
						type="submit"
						variant="outline"
						disabled={!isOwner || newOwner === group.ownerId || transfer.isPending}
						className="h-11 w-full rounded-xl font-semibold">
						Transfer ownership
					</Button>
				</form>
				<DeleteConfirmationDialog
					open={removing !== null}
					onOpenChange={(open) => !open && setRemoving(null)}
					title={`Remove ${removing?.name ?? "member"}?`}
					description="They'll lose access to this group. Their past trips and payments stay in the balances."
					confirmLabel="Remove member"
					pendingLabel="Removing…"
					pending={removeMember.isPending}
					error={removeMember.error ? errorMessage(removeMember.error) : undefined}
					onConfirm={() => removing && removeMember.mutate(removing.id)}
				/>
			</Card>
			<Card className="gap-3 rounded-2xl p-4 shadow-sm sm:p-5">
				<h2 className="font-heading text-base font-semibold">Leave group</h2>
				<p className="text-sm text-muted-foreground">
					{isOwner
						? "Transfer ownership to another member before leaving this group."
						: "You'll need a new invite code to join this group again."}
				</p>
				<Button
					type="button"
					variant="destructive"
					disabled={isOwner}
					onClick={() => {
						removeMember.reset();
						setLeaveOpen(true);
					}}
					className="h-11 w-full rounded-xl font-semibold">
					Leave group
				</Button>
				<DeleteConfirmationDialog
					open={leaveOpen}
					onOpenChange={setLeaveOpen}
					title={`Leave ${group.name}?`}
					description="You'll lose access to this group. Your past trips and payments stay in the balances."
					confirmLabel="Leave group"
					pendingLabel="Leaving…"
					pending={removeMember.isPending}
					error={removeMember.error ? errorMessage(removeMember.error) : undefined}
					onConfirm={() => session && removeMember.mutate(session.user.id)}
				/>
			</Card>
			<Card className="gap-3 rounded-2xl p-4 shadow-sm sm:p-5">
				<h2 className="font-heading text-base font-semibold">Delete group</h2>
				<p className="text-sm text-muted-foreground">
					{isOwner
						? "Permanently delete this group and all its data."
						: "Only the group owner can delete this group."}
				</p>
				<Button
					type="button"
					variant="destructive"
					disabled={!isOwner}
					onClick={() => {
						remove.reset();
						setDeleteOpen(true);
					}}
					className="h-11 w-full rounded-xl font-semibold">
					Delete group
				</Button>
				<DeleteConfirmationDialog
					open={deleteOpen}
					onOpenChange={setDeleteOpen}
					title={`Delete ${group.name}?`}
					description="This permanently deletes the group, its trips, items, and payments for all members. This cannot be undone."
					confirmLabel="Delete group"
					pending={remove.isPending}
					error={remove.error ? errorMessage(remove.error) : undefined}
					onConfirm={() => remove.mutate()}
				/>
			</Card>
		</div>
	);
}

function GroupSettings() {
	const { groupId = "" } = useParams();
	const group = useQuery(groupQuery(groupId));
	const members = useQuery(membersQuery(groupId));

	if (group.isError || members.isError) {
		return <p className="text-sm text-muted-foreground">This group couldn't be found.</p>;
	}
	if (group.isPending || members.isPending) {
		return <p className="text-sm text-muted-foreground">Loading group…</p>;
	}

	return <GroupSettingsForm key={group.data.id} group={group.data} members={members.data} />;
}

export default GroupSettings;

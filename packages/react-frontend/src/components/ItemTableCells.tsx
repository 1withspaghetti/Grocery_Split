import { Popover } from "@base-ui/react/popover";
import type { User } from "@grocery-split/validation";
import { ChevronDown, Users } from "lucide-react";
import {
	AvatarGroup,
	AvatarGroupCount,
	FormerMemberAvatar,
	UserAvatar
} from "@/components/ui/avatar";
import { Input } from "@/components/ui/input";
import { TableCell } from "@/components/ui/table";
import { authClient } from "@/lib/client";

export type ItemField = "name" | "quantity" | "price" | "notes" | "tripId";
export type ItemValues = Record<ItemField, string>;

export function ItemTableCells({
	label,
	values,
	trips,
	disabled = false,
	onChange,
	onFocus,
	onBlur
}: {
	label: string;
	values: ItemValues;
	trips: { id: string; name: string }[];
	disabled?: boolean;
	onChange: (field: ItemField, value: string) => void;
	onFocus?: (field: ItemField) => void;
	onBlur?: (field: ItemField, value: string) => void;
}) {
	return (
		<>
			{(["name", "quantity", "price", "notes"] as const).map((field) => (
				<TableCell key={field} className="p-0">
					<Input
						aria-label={`${field[0]!.toUpperCase()}${field.slice(1)} for ${label}`}
						value={values[field]}
						disabled={disabled}
						onFocus={() => onFocus?.(field)}
						onChange={(event) => onChange(field, event.target.value)}
						onBlur={(event) => onBlur?.(field, event.target.value)}
						maxLength={
							field === "name" || field === "quantity" ? 128 : field === "notes" ? 1024 : undefined
						}
						inputMode={field === "price" ? "decimal" : undefined}
						className="rounded-none border-transparent bg-transparent focus-visible:border-ring"
					/>
				</TableCell>
			))}
			<TableCell className="p-0">
				<select
					aria-label={`Trip for ${label}`}
					value={values.tripId}
					disabled={disabled}
					onFocus={() => onFocus?.("tripId")}
					onChange={(event) => onChange("tripId", event.target.value)}
					onBlur={(event) => onBlur?.("tripId", event.target.value)}
					className="h-9 w-full rounded-none border border-transparent bg-transparent px-2 text-sm focus-visible:border-ring focus-visible:outline-2 focus-visible:outline-ring">
					<option value="">No trip (main list)</option>
					{trips.map((trip) => (
						<option key={trip.id} value={trip.id}>
							{trip.name}
						</option>
					))}
				</select>
			</TableCell>
		</>
	);
}

// How many people are shown before the rest are counted as "+N"
const SHOWN_MEMBERS = 5;

export function ItemSharesCell({
	label,
	members,
	shares,
	disabled = false,
	activeEditor = false,
	onChange,
	onOpenChange
}: {
	label: string;
	members: User[];
	shares: Record<string, number>;
	disabled?: boolean;
	activeEditor?: boolean;
	onChange: (shares: Record<string, number>) => void;
	onOpenChange?: (open: boolean) => void;
}) {
	const { data: session } = authClient.useSession();
	const sortedMembers = [...members].sort(
		(a, b) =>
			Number(b.id === session?.user.id) - Number(a.id === session?.user.id) ||
			a.name.localeCompare(b.name, undefined, { sensitivity: "base" }) ||
			a.id.localeCompare(b.id)
	);
	// People who left or were removed keep their share (shown as "?"), so editing doesn't change what everyone else pays.
	// Until members load, nobody is treated as a former member
	const formerIds = members.length
		? Object.keys(shares).filter((id) => !members.some((member) => member.id === id))
		: [];
	const selected = [
		...sortedMembers
			.filter((member) => shares[member.id] !== undefined)
			.map((member) => ({ id: member.id, name: member.name, user: member as User | undefined })),
		...formerIds.map((id) => ({ id, name: "Former member", user: undefined }))
	];
	const people = [
		...sortedMembers.map((member) => ({
			id: member.id,
			name: member.name,
			user: member as User | undefined
		})),
		...formerIds.map((id) => ({ id, name: "Former member", user: undefined }))
	];
	return (
		<TableCell className="p-0">
			<Popover.Root onOpenChange={onOpenChange}>
				<Popover.Trigger
					aria-label={`Edit shares for ${label}`}
					disabled={disabled}
					className="flex h-9 w-full items-center gap-2 px-3 hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring">
					{selected.length > 0 ? (
						<AvatarGroup>
							{selected
								.slice(0, SHOWN_MEMBERS)
								.map((member) =>
									member.user ? (
										<UserAvatar key={member.id} user={member.user} size="sm" />
									) : (
										<FormerMemberAvatar key={member.id} size="sm" />
									)
								)}
							{selected.length > SHOWN_MEMBERS && (
								<AvatarGroupCount>+{selected.length - SHOWN_MEMBERS}</AvatarGroupCount>
							)}
						</AvatarGroup>
					) : (
						<span className="flex size-6 shrink-0 items-center justify-center">
							<Users className="size-5 text-muted-foreground" />
						</span>
					)}
					<ChevronDown className="size-4 text-muted-foreground" />
				</Popover.Trigger>
				<Popover.Portal>
					<Popover.Positioner sideOffset={6} className="z-50">
						<Popover.Popup
							data-active-editor={activeEditor ? "" : undefined}
							className="w-72 max-w-[calc(100vw-2rem)] rounded-xl border bg-popover p-3 text-popover-foreground shadow-lg">
							<Popover.Title className="mb-3 text-sm font-semibold">
								Members and shares
							</Popover.Title>
							<div className="grid max-h-[min(24rem,60vh)] grid-cols-[minmax(0,1fr)] gap-2 overflow-x-hidden overflow-y-auto overscroll-x-contain">
								{people.map((member) => (
									<div key={member.id} className="flex items-center gap-2">
										<label className="flex min-w-0 flex-1 items-center gap-2 text-sm">
											<input
												type="checkbox"
												aria-label={member.name}
												checked={shares[member.id] !== undefined}
												onChange={(event) => {
													const next = { ...shares };
													if (event.target.checked) next[member.id] = 1;
													else delete next[member.id];
													onChange(next);
												}}
											/>
											{member.user ? (
												<UserAvatar user={member.user} size="sm" />
											) : (
												<FormerMemberAvatar size="sm" />
											)}
											<span className="truncate">{member.name}</span>
										</label>
										<Input
											type="number"
											aria-label={`Shares for ${member.name} on ${label}`}
											min={1}
											step={1}
											value={shares[member.id] ?? ""}
											disabled={shares[member.id] === undefined}
											placeholder="—"
											onChange={(event) =>
												onChange({ ...shares, [member.id]: Number(event.target.value) })
											}
											className="h-8 w-16 shrink-0"
										/>
									</div>
								))}
							</div>
						</Popover.Popup>
					</Popover.Positioner>
				</Popover.Portal>
			</Popover.Root>
		</TableCell>
	);
}

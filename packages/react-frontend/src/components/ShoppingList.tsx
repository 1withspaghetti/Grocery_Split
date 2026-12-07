import type { PopulatedItem } from "@grocery-split/validation";
import { Fragment, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { AvatarGroup, AvatarGroupCount, FormerMemberAvatar, UserAvatar } from "./ui/avatar";
import { membersQuery } from "@/lib/queries";
import { formatPrice } from "@/lib/utils";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "./ui/table";
import InlineItemForm from "./InlineItemForm";

// How many people are shown before the rest are counted as "+N"
const SHOWN_MEMBERS = 5;

function ShoppingList({
	groupId,
	tripId,
	items,
	displayField,
	createRow,
	editingItemId,
	onEdit,
	onDelete,
	confirmingDelete
}: {
	groupId: string;
	tripId?: string;
	items: PopulatedItem[];
	displayField: "price" | "quantity";
	createRow?: ReactNode;
	editingItemId?: string;
	onEdit: (itemId: string) => void;
	onDelete: (item: PopulatedItem) => void;
	confirmingDelete: boolean;
}) {
	const { data: members } = useQuery(membersQuery(groupId));
	// Until members load, show everyone as they are instead of flashing "?"
	const isFormer = (userId: string) =>
		members !== undefined && !members.some((member) => member.id === userId);

	return (
		<Table className="table-fixed text-xs sm:text-sm">
			<TableHeader>
				<TableRow className="text-sm">
					<TableHead className="w-[42%] sm:w-3/5">Name</TableHead>
					<TableHead className="w-1/5">{displayField === "price" ? "Price" : "Quantity"}</TableHead>
					<TableHead className="w-[38%] sm:w-1/5">Members</TableHead>
				</TableRow>
			</TableHeader>
			<TableBody>
				{createRow}
				{items.map((item) => (
					<Fragment key={item.id}>
						<TableRow
							onClick={() => onEdit(item.id)}
							onKeyDown={(event) => {
								if (event.key === "Enter" || event.key === " ") {
									event.preventDefault();
									onEdit(item.id);
								}
							}}
							role="button"
							tabIndex={0}
							aria-expanded={editingItemId === item.id}
							aria-label={`Edit ${item.name}`}
							className="cursor-pointer focus-within:bg-muted/50">
							<TableCell className="truncate text-base font-semibold">{item.name}</TableCell>
							<TableCell className="truncate">
								{displayField === "price"
									? item.price !== null
										? formatPrice(item.price)
										: "-"
									: item.quantity?.trim() || "-"}
							</TableCell>
							<TableCell className="overflow-hidden">
								{item.wantedBy.length === 0 ? (
									"-"
								) : (
									<AvatarGroup aria-label="Sharing this item">
										{item.wantedBy
											.slice(0, SHOWN_MEMBERS)
											.map((wantedItem) =>
												isFormer(wantedItem.userId) ? (
													<FormerMemberAvatar key={wantedItem.userId} size="sm" />
												) : (
													<UserAvatar key={wantedItem.userId} user={wantedItem.user} size="sm" />
												)
											)}
										{item.wantedBy.length > SHOWN_MEMBERS && (
											<AvatarGroupCount>+{item.wantedBy.length - SHOWN_MEMBERS}</AvatarGroupCount>
										)}
									</AvatarGroup>
								)}
							</TableCell>
						</TableRow>
						{editingItemId === item.id && (
							<InlineItemForm
								key={`${item.id}-editor`}
								groupId={groupId}
								tripId={tripId}
								item={item}
								onDelete={() => onDelete(item)}
								confirmingDelete={confirmingDelete}
								onCancel={() => onEdit("")}
							/>
						)}
					</Fragment>
				))}
			</TableBody>
		</Table>
	);
}

export default ShoppingList;

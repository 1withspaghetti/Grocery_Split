import type { PopulatedItem } from "@grocery-split/validation";
import { Fragment, type ReactNode } from "react";
import { AvatarGroup, AvatarGroupCount, UserAvatar } from "./ui/avatar";
import { formatPrice } from "@/lib/utils";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "./ui/table";
import InlineItemForm from "./InlineItemForm";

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
	return (
		<Table className="table-fixed text-xs sm:text-sm">
			<TableHeader>
				<TableRow className="text-sm">
					<TableHead className="w-1/2 sm:w-3/5">Name</TableHead>
					{displayField === "price" ? (
						<TableHead className="w-1/4 text-right sm:w-1/5">Price</TableHead>
					) : (
						<TableHead className="w-1/4 sm:w-1/5">Quantity</TableHead>
					)}
					<TableHead className="w-1/4 sm:w-1/5">Members</TableHead>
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
							{displayField === "price" ? (
								<TableCell className="truncate text-right">
									{item.price !== null ? formatPrice(item.price) : "-"}
								</TableCell>
							) : (
								<TableCell className="truncate">{item.quantity}</TableCell>
							)}
							<TableCell className="overflow-hidden">
								<AvatarGroup aria-label="Sharing this item" className="max-w-20">
									{item.wantedBy.slice(0, 2).map((wantedItem) => (
										<UserAvatar key={wantedItem.userId} user={wantedItem.user} size="sm" />
									))}
									{item.wantedBy.length > 2 && (
										<AvatarGroupCount>+{item.wantedBy.length - 2}</AvatarGroupCount>
									)}
								</AvatarGroup>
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

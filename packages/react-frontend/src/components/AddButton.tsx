import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";

interface AddButtonProps {
	// Screen reader label, e.g. "Create a group"
	label: string;
	// Lets a list insert its draft directly instead of navigating away.
	onClick: () => void;
	disabled?: boolean;
}

// Round "+" button floating at the bottom right of a page, it stays in the same place on screen while
// scrolling. Group pages set --add-button-bottom (GroupTabs) to keep it above the tabs, other pages
// match the page padding. It still takes up space at the end of the page, so it never hides the last item
function AddButton({ label, onClick, disabled }: AddButtonProps) {
	return (
		<div className="pointer-events-none sticky bottom-[var(--add-button-bottom,0.75rem)] z-10 mt-auto flex justify-end pt-4 sm:bottom-[var(--add-button-bottom,1.5rem)] lg:bottom-[var(--add-button-bottom,2rem)]">
			<Button
				size="icon"
				aria-label={label}
				disabled={disabled}
				onClick={onClick}
				className="pointer-events-auto size-14 rounded-full shadow-md">
				<Plus aria-hidden="true" className="size-7" />
			</Button>
		</div>
	);
}

export default AddButton;

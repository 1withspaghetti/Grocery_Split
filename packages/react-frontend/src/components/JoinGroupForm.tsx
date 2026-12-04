import { useId, useState, type FormEvent } from "react";
import { generatePath, useNavigate } from "react-router";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { parseInviteCode } from "@/lib/invite";

function JoinGroupForm({
	code,
	onCodeChange,
	onNavigate,
	onCancel
}: {
	code: string;
	onCodeChange: (code: string) => void;
	onNavigate: () => void;
	onCancel: () => void;
}) {
	const navigate = useNavigate();
	const [error, setError] = useState<string | null>(null);
	const inputId = useId();
	const errorId = useId();

	function handleSubmit(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		const parsedCode = parseInviteCode(code);

		if (!parsedCode) {
			setError("Invite codes are up to 16 letters and numbers.");
			return;
		}

		// The invite page handles joining, so codes and shared links go through the same place
		onNavigate();
		navigate(generatePath("/invite/:code", { code: parsedCode }));
	}

	return (
		<form noValidate onSubmit={handleSubmit} className="flex flex-col gap-3">
			<div className="flex items-center gap-3">
				<label htmlFor={inputId} className="shrink-0 text-sm font-medium">
					Invite code
				</label>
				<Input
					id={inputId}
					name="code"
					value={code}
					onChange={(event) => onCodeChange(event.target.value)}
					className="h-11 min-w-0 rounded-xl"
					autoComplete="off"
					autoCapitalize="none"
					spellCheck={false}
					aria-invalid={error !== null}
					aria-describedby={error ? errorId : undefined}
				/>
			</div>
			{error && (
				<p id={errorId} role="alert" className="text-xs text-destructive">
					{error}
				</p>
			)}
			<div className="flex justify-center gap-2">
				<Button data-editor-action type="button" variant="ghost" onClick={onCancel}>
					Cancel
				</Button>
				<Button data-editor-action type="submit">
					Join group
				</Button>
			</div>
		</form>
	);
}

export default JoinGroupForm;

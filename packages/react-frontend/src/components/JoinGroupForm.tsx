import { useId, useState, type FormEvent } from "react";
import { generatePath, useNavigate } from "react-router";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { parseInviteCode } from "@/lib/invite";

function JoinGroupForm() {
	const navigate = useNavigate();
	const [error, setError] = useState<string | null>(null);
	const inputId = useId();
	const errorId = useId();

	function handleSubmit(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		const code = parseInviteCode(String(new FormData(event.currentTarget).get("code") ?? ""));

		if (!code) {
			setError("Invite codes are up to 16 letters and numbers.");
			return;
		}

		// The invite page handles joining, so codes and shared links go through the same place
		navigate(generatePath("/invite/:code", { code }));
	}

	return (
		<form noValidate onSubmit={handleSubmit} className="flex flex-col gap-3">
			<label htmlFor={inputId} className="text-sm font-medium">
				Invite code
			</label>
			<Input
				id={inputId}
				name="code"
				placeholder="Invite code"
				className="h-11 rounded-xl"
				autoComplete="off"
				autoCapitalize="none"
				spellCheck={false}
				aria-invalid={error !== null}
				aria-describedby={error ? errorId : undefined}
			/>
			{error && (
				<p id={errorId} role="alert" className="text-xs text-destructive">
					{error}
				</p>
			)}
			<Button type="submit">Join group</Button>
		</form>
	);
}

export default JoinGroupForm;

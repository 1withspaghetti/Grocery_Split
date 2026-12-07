import { useId, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { parseInviteCode } from "@/lib/invite";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router";
import { parseResponse, DetailedError } from "hono/client";
import { client } from "@/lib/client";
import { errorMessage, groupsQuery } from "@/lib/queries";

function JoinGroupForm({
	code,
	onCodeChange,
	onNavigate,
	onCancel,
	onPendingChange
}: {
	code: string;
	onCodeChange: (code: string) => void;
	onNavigate: () => void;
	onCancel: () => void;
	onPendingChange: (pending: boolean) => void;
}) {
	const navigate = useNavigate();
	const queryClient = useQueryClient();
	const join = useMutation({
		mutationFn: (code: string) =>
			parseResponse(client.api.invites[":code"].$post({ param: { code } })),
		onSuccess: (group) => {
			void queryClient.invalidateQueries({ queryKey: groupsQuery.queryKey, exact: true });
			onNavigate();
			void navigate(`/groups/${group.id}/list`);
		},
		onError: (error) => {
			if (error instanceof DetailedError && [400, 404, 410].includes(error.statusCode))
				setError("This invite code is invalid or has expired.");
			else setError(errorMessage(error));
		},
		onSettled: () => onPendingChange(false)
	});
	const [error, setError] = useState<string | null>(null);
	const inputId = useId();
	const errorId = useId();

	function handleSubmit(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		const parsedCode = parseInviteCode(code);

		if (!parsedCode) {
			setError("This invite code is invalid or has expired.");
			return;
		}

		setError(null);
		onPendingChange(true);
		join.mutate(parsedCode);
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
					onChange={(event) => {
						onCodeChange(event.target.value);
						setError(null);
					}}
					disabled={join.isPending}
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
				<Button
					data-editor-action
					type="button"
					variant="ghost"
					onClick={onCancel}
					disabled={join.isPending}>
					Cancel
				</Button>
				<Button data-editor-action type="submit" disabled={join.isPending}>
					{join.isPending ? "Joining…" : "Join group"}
				</Button>
			</div>
		</form>
	);
}

export default JoinGroupForm;

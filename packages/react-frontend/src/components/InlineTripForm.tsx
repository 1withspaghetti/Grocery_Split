import { invalidateTripChange } from "@/lib/invalidation";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { validator } from "@grocery-split/validation";
import { parseResponse } from "hono/client";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useEditorGuard } from "@/hooks/useEditorGuard";
import { client } from "@/lib/client";
import { errorMessage } from "@/lib/queries";

function InlineTripForm({ groupId, onCancel }: { groupId: string; onCancel: () => void }) {
	const queryClient = useQueryClient();
	const [name, setName] = useState("");
	const [error, setError] = useState("");
	const input = useRef<HTMLInputElement>(null);
	const nameId = useId();
	const save = useMutation({
		mutationFn: (name: string) =>
			parseResponse(
				client.api.groups[":groupId"].trips.$post({ param: { groupId }, json: { name } })
			),
		onSuccess: () => {
			void invalidateTripChange(queryClient, groupId);
			onCancel();
		},
		onError: (reason) => setError(errorMessage(reason))
	});
	const { announcement } = useEditorGuard(true, name !== "", save.isPending, onCancel);
	useEffect(() => input.current?.focus(), []);

	function submit(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		const result = validator.trip.safeParse({ name: name.trim() });
		if (!result.success) {
			setError("Enter a trip name.");
			return;
		}
		setError("");
		save.mutate(result.data.name);
	}

	return (
		<>
			<Card
				data-active-editor
				role="dialog"
				aria-modal="true"
				aria-label="Add a trip"
				className="gap-0 overflow-hidden rounded-2xl p-0 shadow-sm ring-1 ring-foreground/10">
				<form className="flex flex-col gap-3 p-3 sm:gap-4 sm:p-5" onSubmit={submit}>
					<span className="sr-only" role="status">
						{announcement}
					</span>
					<div className="flex flex-col gap-1.5">
						<label htmlFor={nameId} className="text-sm font-semibold">
							Trip name
						</label>
						<Input
							id={nameId}
							ref={input}
							disabled={save.isPending}
							value={name}
							onChange={(event) => setName(event.target.value)}
							placeholder="Trip name"
							maxLength={128}
							className="h-11 rounded-xl"
						/>
					</div>
					<div className="flex justify-center gap-2 pt-1">
						<Button
							data-editor-action
							type="button"
							variant="ghost"
							onClick={onCancel}
							disabled={save.isPending}>
							Cancel
						</Button>
						<Button data-editor-action type="submit" disabled={save.isPending}>
							{save.isPending ? "Adding…" : "Add"}
						</Button>
					</div>
					{error && (
						<p role="alert" className="text-center text-sm text-destructive">
							{error}
						</p>
					)}
				</form>
			</Card>
		</>
	);
}

export default InlineTripForm;

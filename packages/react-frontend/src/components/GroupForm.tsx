import { useId, useState, type FormEvent } from "react";
import JoinGroupForm from "@/components/JoinGroupForm";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useEditorGuard } from "@/hooks/useEditorGuard";

interface GroupFormProps {
	onCreate: (name: string) => void;
	onCancel: () => void;
	isPending: boolean;
	error?: string;
	initialCode?: string;
}

function GroupForm({ onCreate, onCancel, isPending, error, initialCode = "" }: GroupFormProps) {
	const [name, setName] = useState("");
	const [code, setCode] = useState(initialCode);
	const [joining, setJoining] = useState(false);
	const [mode, setMode] = useState<"create" | "join">("join");
	const inputId = useId();
	const { announcement, permitNavigation } = useEditorGuard(
		true,
		!!name || !!code,
		isPending || joining,
		onCancel
	);

	function submit(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		if (name.trim()) onCreate(name.trim());
	}

	return (
		<Card
			data-active-editor
			role="dialog"
			aria-modal="true"
			aria-label="Create or join a group"
			className="gap-4 rounded-2xl p-3 shadow-sm sm:p-4">
			<span className="sr-only" role="status">
				{announcement}
			</span>
			<div role="group" aria-label="Group action" className="flex rounded-xl bg-muted p-1">
				<Button
					type="button"
					variant={mode === "join" ? "default" : "ghost"}
					aria-pressed={mode === "join"}
					disabled={isPending || joining}
					onClick={() => setMode("join")}
					className="flex-1 rounded-lg">
					Join group
				</Button>
				<Button
					type="button"
					variant={mode === "create" ? "default" : "ghost"}
					aria-pressed={mode === "create"}
					disabled={isPending || joining}
					onClick={() => setMode("create")}
					className="flex-1 rounded-lg">
					Create group
				</Button>
			</div>
			{mode === "create" ? (
				<form className="flex flex-col gap-3" onSubmit={submit}>
					<div className="flex items-center gap-3">
						<label htmlFor={inputId} className="shrink-0 text-sm font-medium">
							Group name
						</label>
						<Input
							id={inputId}
							value={name}
							onChange={(event) => setName(event.target.value)}
							maxLength={128}
							className="h-11 min-w-0 rounded-xl"
						/>
					</div>
					{error && (
						<p role="alert" className="text-sm text-destructive">
							{error}
						</p>
					)}
					<div className="flex justify-center gap-2">
						<Button
							data-editor-action
							type="button"
							variant="ghost"
							onClick={onCancel}
							disabled={isPending}>
							Cancel
						</Button>
						<Button data-editor-action type="submit" disabled={isPending || !name.trim()}>
							{isPending ? "Creating…" : "Create group"}
						</Button>
					</div>
				</form>
			) : (
				<JoinGroupForm
					code={code}
					onCodeChange={setCode}
					onNavigate={permitNavigation}
					onCancel={onCancel}
					onPendingChange={setJoining}
				/>
			)}
		</Card>
	);
}

export default GroupForm;

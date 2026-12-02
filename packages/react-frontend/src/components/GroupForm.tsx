import { useId, useState, type FormEvent } from "react";
import JoinGroupForm from "@/components/JoinGroupForm";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

interface GroupFormProps {
	onCreate: (name: string) => void;
	onCancel: () => void;
	isPending: boolean;
	error?: string;
}

function GroupForm({ onCreate, onCancel, isPending, error }: GroupFormProps) {
	const [name, setName] = useState("");
	const [mode, setMode] = useState<"create" | "join">("create");
	const inputId = useId();

	function submit(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		if (name.trim()) onCreate(name.trim());
	}

	return (
		<Card className="gap-4 rounded-2xl p-3 shadow-sm sm:p-4">
			<div role="group" aria-label="Group action" className="flex rounded-xl bg-muted p-1">
				<Button
					type="button"
					variant={mode === "create" ? "default" : "ghost"}
					aria-pressed={mode === "create"}
					disabled={isPending}
					onClick={() => setMode("create")}
					className="flex-1 rounded-lg">
					Create group
				</Button>
				<Button
					type="button"
					variant={mode === "join" ? "default" : "ghost"}
					aria-pressed={mode === "join"}
					disabled={isPending}
					onClick={() => setMode("join")}
					className="flex-1 rounded-lg">
					Join group
				</Button>
			</div>
			{mode === "create" ? (
				<form className="flex flex-col gap-3" onSubmit={submit}>
					<label htmlFor={inputId} className="text-sm font-medium">
						Group name
					</label>
					<Input
						id={inputId}
						value={name}
						onChange={(event) => setName(event.target.value)}
						placeholder="Group name"
						maxLength={128}
						className="h-11 rounded-xl"
					/>
					{error && (
						<p role="alert" className="text-sm text-destructive">
							{error}
						</p>
					)}
					<Button type="submit" disabled={isPending || !name.trim()}>
						{isPending ? "Creating…" : "Create group"}
					</Button>
				</form>
			) : (
				<JoinGroupForm />
			)}
			<Button
				type="button"
				variant="ghost"
				onClick={onCancel}
				disabled={isPending}
				className="self-center">
				Cancel
			</Button>
		</Card>
	);
}

export default GroupForm;

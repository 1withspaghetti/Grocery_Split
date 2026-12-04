import { useCallback, useEffect, useRef, useState } from "react";
import { useBlocker } from "react-router";

// All parts of the active editor, including portalled controls, carry this attribute.
const editorSelector = "[data-active-editor]";
const focusSelector =
	'button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), a[href], [tabindex]:not([tabindex="-1"])';

export function useEditorGuard(
	active: boolean,
	dirty: boolean,
	pending: boolean,
	close: () => void
) {
	const [announcement, setAnnouncement] = useState("");
	const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
	const allowNavigation = useRef(false);
	const latest = useRef({ dirty, pending, close });
	useEffect(() => {
		latest.current = { dirty, pending, close };
	}, [dirty, pending, close]);

	const highlight = useCallback(() => {
		setAnnouncement("Save or cancel your changes.");
		document
			.querySelectorAll<HTMLElement>("[data-editor-action]")
			.forEach((el) => el.setAttribute("data-editor-highlight", ""));
		clearTimeout(timer.current);
		timer.current = setTimeout(() => {
			document
				.querySelectorAll("[data-editor-highlight]")
				.forEach((el) => el.removeAttribute("data-editor-highlight"));
			setAnnouncement("");
		}, 1800);
	}, []);
	const blocker = useBlocker(({ historyAction }) => {
		const shouldBlock =
			historyAction !== "POP" && active && (dirty || pending) && !allowNavigation.current;
		if (shouldBlock) highlight();
		return shouldBlock;
	});

	useEffect(() => {
		if (blocker.state === "blocked") {
			blocker.reset();
		}
	}, [blocker, highlight]);

	useEffect(() => {
		if (!active) return;
		const inside = (target: EventTarget | null) =>
			target instanceof Element && !!target.closest(editorSelector);
		const previousFocus =
			document.activeElement instanceof HTMLElement ? document.activeElement : null;
		const restoreFocus = previousFocus && !inside(previousFocus) ? previousFocus : null;
		if (restoreFocus || !previousFocus) {
			document
				.querySelector<HTMLElement>(
					`${editorSelector} input:not(:disabled), ${editorSelector} button:not(:disabled)`
				)
				?.focus();
		}
		const pointer = (event: PointerEvent) => {
			if (!inside(event.target)) event.preventDefault();
		};
		const focus = (event: FocusEvent) => {
			if (!inside(event.target)) {
				document
					.querySelector<HTMLElement>(
						`${editorSelector} input:not(:disabled), ${editorSelector} button:not(:disabled)`
					)
					?.focus();
			}
		};
		const click = (event: MouseEvent) => {
			if (inside(event.target)) return;
			event.preventDefault();
			event.stopImmediatePropagation();
			if (latest.current.pending) return;
			if (latest.current.dirty) highlight();
			else latest.current.close();
		};
		const key = (event: KeyboardEvent) => {
			if (event.key !== "Tab") return;
			const focusable = Array.from(
				document.querySelectorAll<HTMLElement>(
					`${editorSelector} ${focusSelector.split(", ").join(`, ${editorSelector} `)}`
				)
			).filter((el) => el.getClientRects().length > 0);
			if (!focusable.length) return;
			const index = focusable.indexOf(document.activeElement as HTMLElement);
			if (
				index === -1 ||
				(!event.shiftKey && index === focusable.length - 1) ||
				(event.shiftKey && index === 0)
			) {
				event.preventDefault();
				(event.shiftKey ? focusable[focusable.length - 1] : focusable[0])?.focus();
			}
		};
		const unload = (event: BeforeUnloadEvent) => {
			if (latest.current.dirty || latest.current.pending) {
				event.preventDefault();
				event.returnValue = true;
			}
		};
		document.addEventListener("pointerdown", pointer, true);
		document.addEventListener("focusin", focus, true);
		document.addEventListener("click", click, true);
		document.addEventListener("keydown", key, true);
		window.addEventListener("beforeunload", unload);
		return () => {
			document.removeEventListener("pointerdown", pointer, true);
			document.removeEventListener("focusin", focus, true);
			document.removeEventListener("click", click, true);
			document.removeEventListener("keydown", key, true);
			window.removeEventListener("beforeunload", unload);
			clearTimeout(timer.current);
			if (restoreFocus?.isConnected && restoreFocus !== document.body) {
				restoreFocus.focus();
			}
		};
	}, [active, highlight]);

	return {
		announcement,
		permitNavigation: () => {
			allowNavigation.current = true;
		}
	};
}

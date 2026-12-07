import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { createBrowserRouter, redirect } from "react-router";
import { RouterProvider } from "react-router/dom";
import { registerSW } from "virtual:pwa-register";
import "./index.css";
import HomePage from "./routes/HomePage";
import MyGroups from "./routes/MyGroups";
import GroupTrips from "./routes/GroupTrips";
import GroupShoppingList from "./routes/GroupShoppingList";
import GroupBalances from "./routes/GroupBalances";
import GroupSettings from "./routes/GroupSettings";
import AppLayout, { type PageHandle } from "./components/AppLayout";
import GroupTabs from "./components/GroupTabs";
import { MutationCache, QueryCache, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { DetailedError, parseResponse } from "hono/client";
import { client } from "@/lib/client";
import { queryKeys } from "@/lib/queryKeys";

// https://reactrouter.com/start/data/routing
const router = createBrowserRouter([
	{
		path: "/",
		element: <HomePage />
	},
	{
		path: "/groups/",
		element: <MyGroups />
	},
	{
		// Group pages share their header and three section tabs
		element: <GroupTabs />,
		children: [
			{
				path: "/groups/:groupId/trips",
				element: <GroupTrips />,
				handle: { title: "Trips", back: "/groups/" } satisfies PageHandle
			},
			{
				path: "/groups/:groupId/trips/:tripId", // Currently only exists within trips (as per figma design), but may be changed to allow standalone list
				element: <GroupShoppingList />,
				handle: { title: "Trip", back: "/groups/:groupId/trips" } satisfies PageHandle
			},
			{
				path: "/groups/:groupId/list", // Group-wide list, the page itself is being built in #63
				element: <GroupShoppingList />,
				handle: { title: "Shopping List", back: "/groups/" } satisfies PageHandle
			},
			{
				path: "/groups/:groupId/balances",
				element: <GroupBalances />,
				handle: { title: "Balances", back: "/groups/" } satisfies PageHandle
			}
		]
	},
	{
		// Keep old page links useful while the UI uses inline editors.
		path: "/groups/new-group",
		loader: () => redirect("/groups/")
	},
	{
		path: "/groups/:groupId/new-trip",
		loader: ({ params }) => redirect(`/groups/${params.groupId}/trips`)
	},
	{
		path: "/groups/:groupId/new-item",
		loader: ({ params }) => redirect(`/groups/${params.groupId}/list`)
	},
	{
		path: "/groups/:groupId/items/:itemId/edit",
		loader: ({ params }) => redirect(`/groups/${params.groupId}/list`)
	},
	{
		path: "/groups/:groupId/trips/:tripId/new-item",
		loader: ({ params }) => redirect(`/groups/${params.groupId}/trips/${params.tripId}`)
	},
	{
		path: "/groups/:groupId/trips/:tripId/items/:itemId/edit",
		loader: ({ params }) => redirect(`/groups/${params.groupId}/trips/${params.tripId}`)
	},
	{
		// Pages with the shared header and back button
		element: <AppLayout />,
		children: [
			{
				path: "/invite/:code",
				loader: ({ params }) => redirect(`/groups?invite=${encodeURIComponent(params.code ?? "")}`)
			},
			{
				path: "/groups/:groupId/settings",
				element: <GroupSettings />,
				handle: {
					title: "Group settings",
					back: "/groups/:groupId/list",
					layout: "wide",
					subtitle: ({ name }) => name
				} satisfies PageHandle
			}
		]
	}
]);

// Send people back to sign in when their session is missing or has expired
function redirectIfSignedOut(error: Error) {
	if (error instanceof DetailedError && error.statusCode === 401)
		void router.navigate(
			"/?to=" + encodeURIComponent(window.location.pathname + window.location.search)
		);
}

// A 404 for a specific item or trip does not necessarily mean the group is inaccessible.
// Verify the group itself before redirecting, and share checks from concurrent failures.
const checkingGroupAccess = new Set<string>();
function handleRequestError(error: Error, queryKey?: readonly unknown[]) {
	redirectIfSignedOut(error);
	if (!(error instanceof DetailedError) || error.statusCode !== 404) return;
	const groupId = router.state.matches.findLast((match) => match.params.groupId)?.params.groupId;
	if (!groupId || checkingGroupAccess.has(groupId)) return;
	// The group query is handled directly by useGroupAccess.
	const groupKey = queryKeys.group(groupId);
	if (queryKey?.length === groupKey.length && groupKey.every((part, i) => queryKey[i] === part))
		return;
	checkingGroupAccess.add(groupId);
	void parseResponse(client.api.groups[":groupId"].$get({ param: { groupId } }))
		.catch((accessError: unknown) => {
			if (accessError instanceof Error) redirectIfSignedOut(accessError);
			const currentGroup = router.state.matches.findLast((match) => match.params.groupId)?.params
				.groupId;
			if (
				accessError instanceof DetailedError &&
				accessError.statusCode === 404 &&
				currentGroup === groupId
			) {
				void queryClient.invalidateQueries({ queryKey: queryKeys.groups(), exact: true });
				void router.navigate("/groups", { replace: true });
			}
		})
		.finally(() => checkingGroupAccess.delete(groupId));
}

const queryClient = new QueryClient({
	queryCache: new QueryCache({
		onError: (error, query) => handleRequestError(error, query.queryKey)
	}),
	mutationCache: new MutationCache({ onError: (error) => handleRequestError(error) }),
	defaultOptions: {
		queries: {
			// Retrying won't fix a 4xx (not found, signed out, ...)
			retry: (failureCount, error) =>
				!(error instanceof DetailedError && (error.statusCode ?? 500) < 500) && failureCount < 3
		}
	}
});

createRoot(document.getElementById("root")!).render(
	<QueryClientProvider client={queryClient}>
		<StrictMode>
			<RouterProvider router={router} />
		</StrictMode>
	</QueryClientProvider>
);

// prompts for a refresh
const updateSW = registerSW({
	onNeedRefresh() {
		if (confirm("New content available. Reload?")) {
			updateSW(true);
		}
	}
});

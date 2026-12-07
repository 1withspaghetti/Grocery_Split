import { useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { DetailedError } from "hono/client";
import { useNavigate } from "react-router";
import { groupQuery, groupsQuery } from "@/lib/queries";

export function useGroupAccess(groupId?: string) {
	const navigate = useNavigate();
	const queryClient = useQueryClient();
	const query = useQuery({
		...groupQuery(groupId ?? ""),
		enabled: Boolean(groupId)
	});
	const inaccessible = query.error instanceof DetailedError && query.error.statusCode === 404;

	useEffect(() => {
		if (!inaccessible) return;
		void queryClient.invalidateQueries({ queryKey: groupsQuery.queryKey, exact: true });
		void navigate("/groups", { replace: true });
	}, [inaccessible, navigate, queryClient]);

	return { ...query, inaccessible };
}

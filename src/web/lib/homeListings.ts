import { queryOptions } from "@tanstack/react-query";
import { apiFetch, type HomeListingsResponse } from "./api";

export const homeListingsQuery = queryOptions({
  queryKey: ["public-listings", "home"],
  queryFn: async ({ signal }) => {
    const data = await apiFetch<HomeListingsResponse>("/api/public/home-listings", { signal, credentials: "omit", cache: "no-cache" });
    if (!Array.isArray(data?.listings)) throw new Error("The archive returned an invalid response.");
    return data;
  },
  staleTime: 60_000,
  refetchInterval: query => (query.state.data?.archiveFallback || query.state.data?.liveFallback) ? 60_000 : false,
});

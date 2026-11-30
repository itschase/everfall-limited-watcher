import { useQuery } from "@tanstack/react-query";
import { apiFetch, PublicPresentationResponse } from "./api";
import { DEFAULT_SITE_CONTENT } from "../../shared/siteContent";

export function useSiteContent() {
  const { data } = useQuery<PublicPresentationResponse>({
    queryKey: ["public-presentation"],
    queryFn: () => apiFetch<PublicPresentationResponse>("/api/public/presentation", { credentials: "omit", cache: "default" }),
    staleTime: 60_000,
    refetchOnWindowFocus: false,
  });
  return data?.pages?.site ?? DEFAULT_SITE_CONTENT;
}

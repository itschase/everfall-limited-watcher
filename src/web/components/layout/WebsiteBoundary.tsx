import { createContext, useContext, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { apiFetch, type PublicPresentationResponse } from "@/lib/api";
import { Button } from "@/components/ui/button";
import type { SiteContentConfig } from "../../../shared/siteContent";

export const WebsitePreviewContext = createContext<SiteContentConfig | null>(
  null,
);
export function WebsiteBoundary({ children }: { children: ReactNode }) {
  const { data, isError, refetch } = useQuery({
    queryKey: ["public-presentation"],
    queryFn: () =>
      apiFetch<PublicPresentationResponse>("/api/public/presentation", {
        credentials: "omit",
      }),
    staleTime: 60_000,
    refetchInterval: 60_000,
    refetchOnWindowFocus: false,
  });
  const preview = useContext(WebsitePreviewContext);
  if (!data?.pages && !preview)
    return (
      <main className="flex min-h-dvh items-center justify-center bg-background p-6 text-foreground">
        <div role="status" className="max-w-md space-y-4">
          <h1 className="text-xl font-semibold">Everfall Limited Watcher</h1>
          <p className="text-sm text-muted-foreground">
            {isError
              ? "The website could not be loaded. Please try again."
              : "Loading website…"}
          </p>
          {isError && <Button onClick={() => void refetch()}>Try again</Button>}
        </div>
      </main>
    );
  const appearance = (preview ?? data!.pages!.site).appearance;
  return (
    <div
      data-website-width={appearance.width}
      data-website-density={appearance.density}
      data-website-type={appearance.typeScale}
      data-website-radius={appearance.radius}
    >
      {children}
    </div>
  );
}

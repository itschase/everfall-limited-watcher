import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { RouterProvider } from "@tanstack/react-router";
import { Toaster } from "sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { router } from "./router";
import { homeListingsQuery } from "./lib/homeListings";
import "./styles/index.css";
import { WebsiteBoundary } from "./components/layout/WebsiteBoundary";
import { retainPublishedSite } from "./lib/publishedSiteCache";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      staleTime: 120_000,
      gcTime: 10 * 60_000,
      refetchOnWindowFocus: false,
      refetchOnReconnect: false,
    },
  },
});

queryClient.setQueryDefaults(["public-presentation"], { structuralSharing: retainPublishedSite, refetchInterval: 60_000, refetchOnWindowFocus: false });

if (window.location.pathname === "/") {
  void queryClient.prefetchQuery(homeListingsQuery);
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <TooltipProvider delayDuration={250}>
        <WebsiteBoundary><RouterProvider router={router} /></WebsiteBoundary>
        <Toaster theme="dark" position="bottom-right" richColors closeButton />
      </TooltipProvider>
    </QueryClientProvider>
  </StrictMode>
);

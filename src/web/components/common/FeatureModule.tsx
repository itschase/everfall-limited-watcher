import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { fetchPublicHeartbeat } from "@/lib/api";
import { homeListingsQuery } from "@/lib/homeListings";
import { useSiteContent } from "@/lib/useSiteContent";
import { getStoreCheckIntervalMs } from "../../../shared/appConfig";
import {
  fillWebsiteValues,
  type MonitoringAppearance,
} from "../../../shared/website";
import type { PublicContentSection } from "../../../shared/pageSections";
import { Card } from "@/components/ui/card";
import { MonitoringDisplay, websiteTime } from "./MonitoringDisplay";

export function FeatureModule({
  section,
  previewMode,
}: {
  section: PublicContentSection;
  previewMode?: boolean;
}) {
  const site = useSiteContent();
  const heartbeat = useQuery({
    queryKey: ["public-status"],
    queryFn: ({ signal }) => fetchPublicHeartbeat(signal),
    staleTime: 30_000,
    refetchInterval: previewMode ? false : 45_000,
    refetchOnWindowFocus: false,
  });
  const listings = useQuery({
    ...homeListingsQuery,
    enabled: section.kind === "latest_drops",
  });
  const known = listings.data?.listings;
  const values = {
    site_title: "Everfall Limited Watcher",
    total_count: heartbeat.data?.totalCount,
    in_stock_count: !heartbeat.isError && heartbeat.data?.monitorHealth?.state === "verification_successful" ? heartbeat.data.availableCount : null,
    sold_out_count: heartbeat.data?.soldOutCount,
    last_checked_at: heartbeat.data?.lastCheckedAt ? websiteTime(heartbeat.data.lastCheckedAt, site.monitoring) : null,
    last_verified_at: heartbeat.data?.lastSuccessAt ? websiteTime(heartbeat.data.lastSuccessAt, site.monitoring) : null,
    check_interval: `${site.storeCheckIntervalMinutes} minutes`,
  };
  if (section.kind === "monitoring" || section.kind === "cadence")
    return (
      <MonitoringDisplay
        settings={site.monitoring}
        mode={section.kind === "cadence" ? "cadence" : "status"}
        state={
          heartbeat.isError
            ? "data_stale"
            : heartbeat.data?.monitorHealth?.state || "loading"
        }
        intervalMs={getStoreCheckIntervalMs(site)}
        lastCheckedAt={heartbeat.data?.lastCheckedAt}
        lastSuccessAt={heartbeat.data?.lastSuccessAt}
        pending={heartbeat.data?.historyPending}
        scheduledLabel={section.title}
      />
    );
  return (
    <Card className="space-y-3 p-5">
      <h2 className="text-xl font-semibold">
        {fillWebsiteValues(section.title, values)}
      </h2>
      {section.body && (
        <p className="whitespace-pre-line text-sm text-muted-foreground">
          {fillWebsiteValues(section.body, values)}
        </p>
      )}
      {section.kind === "statistics" && (
        <dl className="grid gap-4 sm:grid-cols-3">
          {[
            [site.monitoring.copy.all, values.total_count],
            [site.monitoring.copy.inStock, values.in_stock_count],
            [site.monitoring.copy.soldOut, values.sold_out_count],
          ].map(([label, value]) => (
            <div key={String(label)}>
              <dt className="text-xs text-muted-foreground">{label}</dt>
              <dd className="mt-1 text-lg font-semibold tabular-nums">
                {value ?? "—"}
              </dd>
            </div>
          ))}
        </dl>
      )}
      {section.kind === "latest_drops" && (
        <div className="divide-y divide-border">
          {known?.slice(0, 5).map((item) => (
            <Link
              key={item.id}
              to="/history/$packageId"
              params={{ packageId: item.id }}
              className="flex min-h-11 items-center justify-between gap-3 py-3 text-sm hover:underline"
            >
              <span>{item.name}</span>
              <span className="text-xs text-muted-foreground">
                {item.isAvailable && !listings.data?.archiveFallback
                  ? site.monitoring.copy.inStock
                  : site.monitoring.copy.soldOut}
              </span>
            </Link>
          ))}
          {!known?.length && (
            <p className="text-sm text-muted-foreground">
              {listings.isError
                ? site.monitoring.copy.loadError
                : "No public releases available."}
            </p>
          )}
        </div>
      )}
    </Card>
  );
}

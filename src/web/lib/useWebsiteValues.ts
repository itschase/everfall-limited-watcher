import { useQuery } from "@tanstack/react-query";
import { fetchPublicHeartbeat } from "./api";
import { useSiteContent } from "./useSiteContent";
import { websiteTime } from "@/components/common/MonitoringDisplay";

export function useWebsiteValues(enabled: boolean) {
  const site = useSiteContent();
  const heartbeat = useQuery({ queryKey: ["public-status"], queryFn: ({ signal }) => fetchPublicHeartbeat(signal), staleTime: 30_000, refetchInterval: enabled ? 45_000 : false, enabled, refetchOnWindowFocus: false });
  const data = heartbeat.data;
  return { site_title: "Everfall Limited Watcher", check_interval: `${site.storeCheckIntervalMinutes} minutes`, last_checked_at: data?.lastCheckedAt ? websiteTime(data.lastCheckedAt, site.monitoring) : null, last_verified_at: data?.lastSuccessAt ? websiteTime(data.lastSuccessAt, site.monitoring) : null, total_count: data?.totalCount, in_stock_count: !heartbeat.isError && data?.monitorHealth?.state === "verification_successful" ? data.availableCount : null, sold_out_count: data?.soldOutCount };
}

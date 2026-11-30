import { getCatalogSummary, getLatestListingRecord, getMonitorStatus, getPresentationHeartbeat } from "./kv";
import { getStoreCheckIntervalMs } from "./shared/appConfig";
import type { RichPresenceSnapshot } from "./shared/richPresence";
import { getStoreCheckTiming, getStoreMonitoringHealth, type StoreCheckTiming } from "./shared/storeMonitoring";

// Read current D1 state rather than edge-cached public HTTP responses. Only the
// newest listing is selected; an entire catalog is not needed for bot activity.
export async function getPresenceSnapshot(env: any, siteUrl: string, includeCatalog = true): Promise<RichPresenceSnapshot & { storeCheckTiming: StoreCheckTiming }> {
  const [status, presentation] = await Promise.all([
    getMonitorStatus(env), getPresentationHeartbeat(env),
  ]);
  const timing = getStoreCheckTiming(status, getStoreCheckIntervalMs({ storeCheckIntervalMinutes: presentation.minutes }));
  const [summary, latest] = includeCatalog ? await Promise.all([
    status?.listingSummary || getCatalogSummary(env).then(catalog => catalog.summary),
    getLatestListingRecord(env),
  ]) : [null, null];
  return {
    now: Date.now(), siteUrl,
    lastCheckedAt: timing.lastCheckedAt,
    lastSuccessAt: timing.lastSuccessAt,
    scheduledIntervalMs: timing.scheduledIntervalMs,
    storeCheckTiming: timing,
    lastCheckSource: status?.lastSource,
    totalCount: summary?.total, availableCount: summary?.available, soldOutCount: summary?.soldOut,
    monitorStatus: status ? status.authoritative ? "Verified" : "Not verified" : "Awaiting first check",
    storeMonitoringState: getStoreMonitoringHealth(timing).state,
    latestListing: latest ? { id: latest.id, name: latest.payload?.name, isAvailable: latest.isAvailable, detectedAt: latest.firstSeenAt } : null,
  };
}

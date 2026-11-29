import { getCatalogSummary, getLatestListingRecord, getMonitorStatus, getPresentationConfig } from "./kv";
import { getStoreCheckIntervalMs } from "./shared/appConfig";
import type { RichPresenceSnapshot } from "./shared/richPresence";

// Read current D1 state rather than edge-cached public HTTP responses. Only the
// newest listing is selected; an entire catalog is not needed for bot activity.
export async function getPresenceSnapshot(env: any, siteUrl: string): Promise<RichPresenceSnapshot> {
  const [status, presentation, latest] = await Promise.all([
    getMonitorStatus(env), getPresentationConfig(env), getLatestListingRecord(env),
  ]);
  const summary = status?.listingSummary || (await getCatalogSummary(env)).summary;
  return {
    now: Date.now(), siteUrl,
    lastCheckedAt: status?.checkedAt ?? null,
    lastSuccessAt: status?.lastSuccessAt ?? null,
    lastCheckSource: status?.lastSource,
    scheduledIntervalMs: getStoreCheckIntervalMs(presentation.pages?.site),
    totalCount: summary.total, availableCount: summary.available, soldOutCount: summary.soldOut,
    monitorStatus: status ? status.authoritative ? "Verified" : "Not verified" : "Awaiting first check",
    latestListing: latest ? { id: latest.id, name: latest.payload?.name, isAvailable: latest.isAvailable, detectedAt: latest.firstSeenAt } : null,
  };
}

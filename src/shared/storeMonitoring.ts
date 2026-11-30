const CHECK_GRACE_MS = 15 * 60_000;

export interface StoreCheckTiming {
  lastCheckedAt: number | null;
  lastSuccessAt: number | null;
  scheduledIntervalMs: number;
  authoritative: boolean;
}

export type StoreMonitoringState = ReturnType<typeof getStoreMonitoringHealth>["state"];

export function getStoreCheckTiming(
  status: { checkedAt: number; lastSuccessAt?: number; authoritative: boolean } | null,
  scheduledIntervalMs: number,
): StoreCheckTiming {
  return {
    lastCheckedAt: status?.checkedAt || null,
    lastSuccessAt: status?.lastSuccessAt || (status?.authoritative ? status.checkedAt : null),
    scheduledIntervalMs,
    authoritative: status?.authoritative === true,
  };
}

export function getStoreMonitoringHealth(timing: StoreCheckTiming, now = Date.now(), unavailable = false) {
  if (unavailable) return { state: "data_stale", label: "Temporarily unavailable" } as const;
  if (!timing.lastCheckedAt) return { state: "monitoring_pending", label: "Awaiting first check" } as const;
  if (!timing.authoritative) return { state: "verification_blocked", label: "Temporarily unavailable" } as const;
  if (!timing.lastSuccessAt || now - timing.lastSuccessAt > timing.scheduledIntervalMs + CHECK_GRACE_MS) {
    return { state: "data_stale", label: "Temporarily unavailable" } as const;
  }
  return { state: "verification_successful", label: "Online" } as const;
}

export function isAwaitingStoreVerification(timing: StoreCheckTiming, outageStartedAt: number | null | undefined): boolean {
  return outageStartedAt != null && (!timing.authoritative || (timing.lastSuccessAt ?? 0) < outageStartedAt);
}

export function formatStoreCheckEastern(timestamp: number, showSeconds = false, timeFormat: "12h" | "24h" = "12h"): string {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    timeZoneName: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    ...(showSeconds ? { second: "2-digit" as const } : {}),
    hourCycle: timeFormat === "24h" ? "h23" : "h12",
  }).format(timestamp);
}

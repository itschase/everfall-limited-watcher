import type { GuildConfig, MonitorStatus } from "./kv";
import type { StoreFetchResult } from "./scraper";
import { getStoreMonitoringHealth, type StoreCheckTiming } from "./shared/storeMonitoring";
import type { DropSellout } from "./dropCycle";
import type { PresenceRelease } from "./shared/richPresence";

export interface ReleaseDestination {
  notificationToggle?: boolean;
  channelId: string;
  roleIds: string[];
  environment: "production" | "test";
  pin: boolean;
}

export function getReleaseDestination(config: GuildConfig | null): ReleaseDestination | null {
  if (!config?.channelId) return null;
  return {
    ...(config.notificationRole?.enabled === true && config.roleIds.length > 0 ? { notificationToggle: true } : {}),
    channelId: config.channelId,
    roleIds: config.roleIds || [],
    environment: config.environment === "test" ? "test" : "production",
    pin: config.customizations?.autoPinListings === true,
  };
}

export interface ReleaseQueueStatus {
  ready: boolean;
  timing: StoreCheckTiming | null;
  availableIds: string[];
  firstDetectedAt?: number | null;
  soldOut?: DropSellout | null;
  historyPending: boolean;
  deliveriesPending: boolean;
  release?: PresenceRelease;
}

export function verifiedQueueDropCount(release: ReleaseQueueStatus | null, lastCheckedAt?: number | null, now = Date.now()): number | null {
  if (!release?.ready || !release.timing || !release.timing.lastCheckedAt ||
      release.timing.lastCheckedAt !== lastCheckedAt ||
      getStoreMonitoringHealth(release.timing, now).state !== "verification_successful" ||
      !Array.isArray(release.availableIds) || release.availableIds.length > 1000 ||
      !release.availableIds.every(id => typeof id === "string" && /^[0-9]{1,20}$/.test(id))) return null;
  return new Set(release.availableIds).size;
}

export interface QueuedPublicListing {
  id: string;
  name: string;
  description: string;
  images: string[];
  detectedAt: number;
  verifiedAt: number;
  soldOutAt?: number;
}
export interface QueuedPublicStock {
  timing: StoreCheckTiming;
  availableCount: number;
  listings: QueuedPublicListing[];
}
export async function readQueuedPublicStock(env: QueueBinding) {
  if (!env.RELEASE_QUEUE) return null;
  return releaseQueueRequest<QueuedPublicStock | null>(env, "/public-stock").catch(() => null);
}

export interface ReleaseReceipt {
  guildId: string;
  listingId: string;
  channelId: string;
  messageId?: string;
  environment: ReleaseDestination["environment"];
  timestamp: number;
  error?: string;
}

export interface QueueBinding {
  RELEASE_QUEUE?: {
    idFromName(name: string): unknown;
    get(id: unknown): { fetch(request: Request): Promise<Response> };
  };
}

export async function releaseQueueRequest<T>(env: QueueBinding, path: string, body?: unknown): Promise<T> {
  const binding = env.RELEASE_QUEUE;
  if (!binding) throw new Error("Release queue binding is unavailable.");
  const response = await binding.get(binding.idFromName("store-releases")).fetch(
    new Request(`https://releases.internal${path}`, body === undefined
      ? { signal: AbortSignal.timeout(2_000) }
      : { method: "POST", body: JSON.stringify(body) }),
  );
  if (response.ok) return await response.json() as T;
  await response.body?.cancel();
  throw new Error(`Release queue request failed with HTTP ${response.status}.`);
}

export type ReleaseArtworkBatch = { observedAt: number; listings: { id: string; images: string[] }[] };

export async function readReleaseArtworkBatch(env: QueueBinding): Promise<ReleaseArtworkBatch | null> {
  if (!env.RELEASE_QUEUE) return null;
  return releaseQueueRequest<ReleaseArtworkBatch | null>(env, "/artwork-batch").catch(() => null);
}

export async function readReleaseQueueStatus(env: QueueBinding, includeDropTiming = false): Promise<ReleaseQueueStatus | null> {
  if (!env.RELEASE_QUEUE) return null;
  return releaseQueueRequest<ReleaseQueueStatus>(env, includeDropTiming ? "/status?dropTiming=1" : "/status").catch(() => null);
}

export interface StoreScan {
  id: string;
  observedAt: number;
  source: NonNullable<MonitorStatus["lastSource"]>;
  result: StoreFetchResult;
}

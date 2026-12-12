import { generatedBannerUrl, singleSoldOutArtworkUrl, widgetCompositeUrl } from "./widgetArtwork";
import { decodeListingImage } from "./eventImage";
import { readAutomaticWidgetSlot, readWidgetArtworkChoice, readWidgetArtworkRules, saveWidgetArtworkChoice, saveWidgetArtworkDefault } from "./widgetArtworkSource";
import { buildGuildInstallUrl } from "./shared/discordInstall";
import { handlePlatformServer, readPlatformServer } from "./platformServer";
import { legalContentErrors } from "./shared/legalContent";
import { notificationRoleRequest } from "./notificationRoleClient";
import { approvedSiteFallback } from "./shared/approvedSite";
import { readPublishedSite, readSiteState, ensureSiteState, editorBundle, publicationSummary, saveSiteDraft, publishSite, markSiteOperationalSync, SiteEditorError, projectPublicSite, publicSiteView } from "./publicSitePublication";
import { isSameOriginMutation } from "./shared/requestSecurity";
import { getEffectiveListingPrice, getListingPriceOverrides, setManualListingPrice } from "./listingPrices";
import { normalizeListingPrice } from "./shared/listingPrice";
import { listingCoverKey } from "./listingCover";
import { databaseUnavailableReason } from "./databaseAvailability";
import { readPublicArchiveSnapshot, savePublicArchiveSnapshot } from "./publicArchiveSnapshot";
import { checkAutomationReadiness } from "./automationReadiness";
import { runServerAutomations } from "./serverAutomation";
import {
  appendDeliveryLog,
  BotCommandSyncMeta,
  BotHealthSnapshot,
  DEFAULT_EMBED_CONFIG,
  deleteListingOverride,
  deleteWidgetDeployment,
  deleteWidgetDeploymentById,
  EmbedConfig,
  getAllGuildIds,
  getAllWidgetDeployments,
  getAllWidgetGuildIds,
  getBotCommandSyncMeta,
  getCatalogSnapshot,
  getDeliveryLogs,
  getEmbedConfig,
  getGuildConfig,
  getGuildSentMessages,
  getListingHistory,
  getListingRecordById,
  getListingOverride,
  getListingOverridesMap,
  getRecentCatalog,
  getTrackedListingMessage,
  getMonitorLogs,
  getMonitorStatus,
  getPresentationConfig,
  getPresentationHeartbeat,
  getWidgetDeployment,
  getWidgetDeploymentById,
  ListingRecord,
  MonitorStatus,
  purgeListingMediaEdgeCaches,
  purgePublicEdgeCaches,
  setBotCommandSyncMeta,
  setCreatorProfileInStore,
  setEmbedConfig,
  setGuildConfig,
  setListingOverride,
  setPresentationConfig,
  savePresentationPages,
  setWidgetDeployment,
  updateListingImages,
} from "./kv";
import {
  clearBotGuildsCache,
  getBotGuilds,
  getCreatorProfile,
  getGuildControlOptions,
  getManagedGuildsForUser,
  getRequestOrigin,
  getSessionSecret,
  SessionUser,
  verifySessionCookie,
} from "./admin";
import {
  CarListing,
  deleteDiscordChannelMessage,
  deployStatusWidgetToChannel,
  dispatchListingToGuild,
  ensureHistoricalKnownListingsPreserved,
  inspectRecoverableDiscordEmbed,
  KNOWN_LIMITED_CARS,
  manualScanStoreOnly,
  recoverDiscordEmbedTracking,
  refreshAllWidgets,
  refreshWidgetById,
  resolvePublicOrigin,
  retryTrackedSoldOutEdit,
  sendDiscordChannelMessage,
  updateSentListingEmbedForGuild,
} from "./scraper";
import { fetchDiscordWithRetry, validateBotChannelPermissions } from "./discord";
import { normalizeCustomizations } from "./shared/customizations";
import { getReleaseNotes, saveReleaseNote, ReleaseConflictError } from "./releaseNotes";
import { normalizeReleaseNote } from "./shared/releaseNotes";
import { deployTestEvent, endTestEvent, getTestEventStatus, previewTestEvent, TestEventError } from "./testEvents";
import {
  ensureD1Schema,
  getD1Database,
  getMonitorStateValue,
  reserveTestAlertCooldown,
  setMonitorStateValue,
} from "./d1";
import {
  DEFAULT_RICH_PRESENCE_CONFIG,
  activityUsesCatalog,
  buildDiscordPresencePacket,
  isDiscordProfileActivityPaused,
  normalizeRichPresenceConfig,
  presenceActivitySettings,
  type PresencePhase,
  type RichPresenceConfig,
  validateRichPresenceConfig,
} from "./shared/richPresence";
import {
  buildBotReadinessChecks,
  checkBotHealthSnapshot,
  clearAllGuildCommands,
  clearGuildCommands,
  COMMANDS,
  compareDiscordCommands,
  fetchBotApplicationInfo,
  fetchBotEmojis,
  fetchLiveDiscordCommands,
  inspectGuildCommandAvailability,
  syncDiscordCommands,
} from "./register";
import {
  normalizeWhitespace,
  resolveListingPresentation,
  VehicleFeature,
  VehicleMetadataOverride,
} from "./shared/features";
import { getStoreCheckIntervalMs } from "./shared/appConfig";
import { getPresenceSnapshot } from "./presenceSnapshot";
import { authorizePresenceRelay } from "./presenceRelayAuth";
import { getPresenceGateway, readSavedStoreMonitoring, refreshPresenceAfterCheck } from "./presenceEvents";
import { getStoreCheckTiming, getStoreMonitoringHealth, isAwaitingStoreVerification } from "./shared/storeMonitoring";
import type { PublishedBotBanner } from "./botBanner";
import { readQueuedPublicStock, readReleaseQueueStatus, releaseQueueRequest, verifiedQueueDropCount } from "./releaseQueueClient";
import {
  AnnouncementTemplate,
  DEFAULT_HERO_CONFIG,
  DEFAULT_IN_STOCK_TEMPLATE,
  DEFAULT_SITE_PAGES_CONFIG,
  DEFAULT_SOLD_OUT_TEMPLATE,
  DEFAULT_WIDGET_TEMPLATE,
  DiscordEmojiRef,
  HeroConfig,
  normalizeAnnouncementTemplate,
  normalizeSitePagesConfig,
  normalizeWidgetTemplateConfig,
  PresentationConfigBundle,
  sanitizeHexColor,
  sanitizeHttpUrl,
  validateEmojiRef,
  WidgetTemplateConfig,
} from "./shared/presentation";

const NO_STORE_HEADERS = {
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "no-store, no-cache, must-revalidate, private",
  Vary: "Cookie",
};

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: NO_STORE_HEADERS,
  });
}

const RICH_PRESENCE_CONFIG_KEY = "bot_rich_presence_config";
const RICH_PRESENCE_WEBHOOK_KEY = "bot_rich_presence_webhook";
const RICH_PRESENCE_SERVICE_STALE_MS = 3 * 60 * 1000;

interface RichPresenceGatewayStatus {
  connected: boolean;
  lastHeartbeatAt: number | null;
  activity: string | null;
  error: string | null;
  webhookConfigured: boolean;
  phase?: PresencePhase | null;
}

async function readPresenceSettings(db: D1Database) {
  await ensureD1Schema(db);
  const row = await db.prepare("SELECT updated_at, value_json FROM monitor_state WHERE key = ?")
    .bind(RICH_PRESENCE_CONFIG_KEY).first<{ updated_at: number; value_json: string }>();
  let value: unknown;
  try { value = row ? JSON.parse(row.value_json) : undefined; } catch { value = undefined; }
  return { config: normalizeRichPresenceConfig(value), revision: row?.updated_at ?? 0 };
}

async function savePresenceSettings(db: D1Database, config: RichPresenceConfig, revision: number) {
  const savedAt = Math.max(Date.now(), revision + 1);
  const payload = JSON.stringify(config);
  const result = revision
    ? await db.prepare("UPDATE monitor_state SET updated_at = ?, value_json = ? WHERE key = ? AND updated_at = ?")
      .bind(savedAt, payload, RICH_PRESENCE_CONFIG_KEY, revision).run()
    : await db.prepare("INSERT INTO monitor_state (key, updated_at, value_json) VALUES (?, ?, ?) ON CONFLICT (key) DO NOTHING")
      .bind(RICH_PRESENCE_CONFIG_KEY, savedAt, payload).run();
  return result.meta.changes ? savedAt : null;
}

interface RichPresenceWebhookState {
  messageId: string | null;
  requestId: string | null;
  action: "sync" | "delete" | null;
  requestedAt: number | null;
  processedRequestId: string | null;
  error: string | null;
}

function normalizeRichPresenceWebhookState(value: unknown): RichPresenceWebhookState {
  const raw = value && typeof value === "object" ? (value as Record<string, unknown>) : {};
  const action = raw.action === "sync" || raw.action === "delete" ? raw.action : null;
  return {
    messageId: typeof raw.messageId === "string" ? raw.messageId : null,
    requestId: typeof raw.requestId === "string" ? raw.requestId : null,
    action,
    requestedAt:
      typeof raw.requestedAt === "number" && Number.isFinite(raw.requestedAt)
        ? raw.requestedAt
        : null,
    processedRequestId:
      typeof raw.processedRequestId === "string" ? raw.processedRequestId : null,
    error: typeof raw.error === "string" ? raw.error.slice(0, 200) : null,
  };
}

function getRichPresenceGateway(env: any): any | null {
  const namespace = env?.RICH_PRESENCE_GATEWAY;
  if (
    !namespace ||
    typeof namespace.idFromName !== "function" ||
    typeof namespace.get !== "function"
  ) {
    return null;
  }
  return getPresenceGateway(env);
}

async function requestRichPresenceGateway(
  env: any,
  action: "status" | "ensure" | "sync"
): Promise<Response | null> {
  const stub = getRichPresenceGateway(env);
  if (!stub) return null;
  const method = action === "status" ? "GET" : "POST";
  return stub.fetch(`https://presence.internal/${action}`, { method });
}

function getEdgeCache(): Cache | null {
  return typeof caches !== "undefined" && (caches as any)?.default ? (caches as any).default : null;
}

function getPublicCacheRequest(env: any, url: URL): Request {
  const baseOrigin = resolvePublicOrigin(env, url.origin) || url.origin;
  return new Request(`${baseOrigin}${url.pathname}`, { method: "GET" });
}

function publicCachedJson(data: unknown, maxAgeSeconds: number): Response {
  return new Response(JSON.stringify(data), {
    status: 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": `public, max-age=${maxAgeSeconds}, stale-while-revalidate=${maxAgeSeconds * 2}`,
    },
  });
}

function getBotStatus(
  env: any,
  _monitorStatus?: MonitorStatus | null,
  botHealth?: BotHealthSnapshot | null
): "online" | "offline" {
  if (!env.DISCORD_BOT_TOKEN) return "offline";
  if (botHealth) return botHealth.online ? "online" : "offline";
  return "offline";
}

function computeMonitorHealth(monitorStatus: MonitorStatus | null): {
  state: "verification_successful" | "verification_blocked" | "data_stale" | "monitoring_pending";
  label: string;
} {
  if (!monitorStatus) {
    return { state: "monitoring_pending", label: "Monitoring Pending" };
  }
  const now = Date.now();
  const lastVerified = monitorStatus.lastSuccessAt || (monitorStatus.authoritative ? monitorStatus.checkedAt : 0);
  if (monitorStatus.authoritative) {
    if (lastVerified && now - lastVerified > 45 * 60 * 1000) {
      return { state: "data_stale", label: "Data Stale" };
    }
    return { state: "verification_successful", label: "Verified" };
  }
  return { state: "verification_blocked", label: "Verification Blocked" };
}

function getReadinessStatus(record: ListingRecord): "ready" | "incomplete" {
  const name = String(record.payload?.name || "").trim();
  const desc = String(record.payload?.description || "").trim();
  const images = Array.isArray(record.payload?.images) ? record.payload.images : [];
  if (!name || name === `Limited Vehicle #${record.id}` || (!desc && images.length === 0)) {
    return "incomplete";
  }
  return "ready";
}

function serializeListing(record: ListingRecord, override?: VehicleMetadataOverride | null) {
  const sourceName = record.payload?.name || `Limited Vehicle #${record.id}`;
  const sourceDescription =
    record.payload?.description || "Limited-edition vehicle listing on Everfall Store.";
  const sourceUrl = record.payload?.url || `https://store.everfallcommunity.com/package/${record.id}`;
  const sourceImages = Array.isArray(record.payload?.images) ? record.payload.images : [];
  const presentation = resolveListingPresentation(
    {
      id: record.id,
      name: sourceName,
      description: sourceDescription,
      url: sourceUrl,
      images: sourceImages,
    },
    override
  );

  return {
    id: record.id,
    name: sourceName,
    description: sourceDescription,
    url: sourceUrl,
    images: sourceImages,
    isAvailable: record.isAvailable,
    detectedAt: record.firstSeenAt,
    lastVerifiedAt: record.lastVerifiedAt || record.lastSeenAt || record.firstSeenAt,
    soldOutAt: record.soldOutAt ?? null,
    lastHttpStatus: record.lastHttpStatus ?? null,
    readiness: getReadinessStatus(record),
    presentation,
  };
}

function serializeHomeListing(record: ListingRecord, override: VehicleMetadataOverride | undefined, version: number) {
  const listing = serializeListing(record, override);
  const image = listing.images[0];
  const coverPath = typeof image === "string" ? image.match(/\/media\/listings\/(\d{1,64})\/([0-9])$/) : null;
  const coverUrl = coverPath?.[1] === record.id ? `${coverPath[0]}/cover/${version}` : undefined;
  return { ...listing, coverUrl };
}

const ARCHIVE_MODE_HEALTH = { state: "data_stale", label: "Live verification unavailable" } as const;

async function getSavedPublicArchive(env: any, origin: string) {
  const saved = await readPublicArchiveSnapshot<ReturnType<typeof serializeHomeListing>>(env.MEDIA_BUCKET).catch(() => null);
  if (saved) return saved;

  // The two preserved packages were present in the verified public archive on
  // Nov 30, 2026. These observations are a read-only bootstrap for an empty cache.
  const catalogVersion = 1795301584446;
  const observed: Record<string, [number, number]> = {
    "7815819": [1794869161039, 1794954723216],
    "7815813": [1794869160136, 1794954723220],
  };
  const base = resolvePublicOrigin(env, origin);
  const listings = KNOWN_LIMITED_CARS.flatMap(car => {
    const timestamps = observed[car.id];
    if (!timestamps) return [];
    const [firstSeenAt, soldOutAt] = timestamps;
    return [serializeHomeListing({
      id: car.id, firstSeenAt, lastSeenAt: soldOutAt, soldOutAt, lastVerifiedAt: soldOutAt,
      isAvailable: false,
      payload: { ...car, images: car.images.map((_, index) => `${base}/media/listings/${car.id}/${index}`) },
    }, undefined, catalogVersion)];
  }).sort((a, b) => b.detectedAt - a.detectedAt);
  return { listings, catalogVersion, savedAt: 1796018687088 };
}

async function getPublicListingsFallback(env: any, origin: string, packageId?: string) {
  const [archive, stock] = await Promise.all([getSavedPublicArchive(env, origin), readQueuedPublicStock(env)]);
  const health = stock && getStoreMonitoringHealth(stock.timing);
  if (!stock) return { ...archive, archiveFallback: true as const, archiveSavedAt: archive.savedAt, hasMoreArchive: false };
  const live = health?.state === "verification_successful" &&
    (!stock.availableCount || stock.listings.some(item => !item.soldOutAt));
  const version = stock.timing.lastSuccessAt ?? archive.catalogVersion;
  const current = stock.listings.filter(item => live || item.soldOutAt).map(item => serializeHomeListing({
    id: item.id, isAvailable: !item.soldOutAt, firstSeenAt: item.detectedAt, soldOutAt: item.soldOutAt,
    lastSeenAt: item.verifiedAt, lastVerifiedAt: item.verifiedAt,
    payload: { name: item.name, description: item.description, images: item.images },
  }, undefined, version));
  const currentIds = new Set(current.map(item => item.id));
  const combined = [...current, ...archive.listings.filter(item => !currentIds.has(item.id))];
  return {
    listings: packageId ? combined.filter(item => item.id === packageId) : combined.slice(0, 10),
    catalogVersion: version, liveFallback: live, archiveFallback: live ? undefined : true as const,
    archiveSavedAt: archive.savedAt, hasMoreArchive: combined.length > 10,
    availableCount: live ? stock.availableCount : 0, soldOutCount: combined.filter(item => !item.isAvailable).length,
    lastCheckedAt: stock.timing.lastCheckedAt, lastSuccessAt: version,
    scheduledIntervalMs: stock.timing.scheduledIntervalMs, monitorHealth: health,
  };
}

async function getCurrentSessionUser(request: Request, env: any): Promise<SessionUser | null> {
  return verifySessionCookie(
    request.headers.get("Cookie"),
    getSessionSecret(env),
    env.DISCORD_PRIMARY_ADMINISTRATOR
  );
}

async function requireManagedGuild(env: any, user: SessionUser | null, guildId: string) {
  if (!user) {
    return { error: json({ error: "Authentication required." }, 401), managedGuilds: [], guild: null };
  }
  const managedGuilds = await getManagedGuildsForUser(env, user.id);
  const guild = managedGuilds.find((g) => g.id === guildId) || null;
  if (!guild) {
    return {
      error: json(
        { error: "You do not have Manage Server permission for this Discord server." },
        403
      ),
      managedGuilds,
      guild: null,
    };
  }
  return { error: null, managedGuilds, guild };
}

export async function handleApiRequest(
  request: Request,
  env: any,
  url: URL,
  ctx?: ExecutionContext,
): Promise<Response | null> {
  if (!url.pathname.startsWith("/api/")) return null;
  if (url.pathname === "/api/auth/url" || url.pathname === "/api/auth/handoff") {
    return null;
  }

  const method = request.method.toUpperCase();
  if (url.pathname === "/api/internal/bot/presence") {
    return json({ error: "The external presence-service endpoint has been removed." }, 404);
  }

  const origin = getRequestOrigin(request, env);

  if (method !== "GET" && method !== "HEAD" && !isSameOriginMutation(request)) {
    return json({ error: "Cross-origin state-changing request rejected." }, 403);
  }

  // 1. Public Session & Operational Status
  if (method === "GET" && url.pathname === "/api/session") {
    const user = await getCurrentSessionUser(request, env);
    const sessionInfo = await Promise.all([
      getCreatorProfile(env),
      getMonitorStatus(env),
      getPresentationConfig(env),
    ]).catch(error => {
      if (!databaseUnavailableReason(error)) throw error;
      return null;
    });
    if (!sessionInfo) {
      const appId = env.DISCORD_APPLICATION_ID || env.DISCORD_CLIENT_ID || "1571958001928245378";
      return json({
        authenticated: Boolean(user), user, appId,
        inviteUrl: buildGuildInstallUrl(appId),
        monitorStatus: null, monitorHealth: ARCHIVE_MODE_HEALTH, archiveFallback: true,
        publicOrigin: resolvePublicOrigin(env, origin),
      });
    }
    const [storedCreatorProfile, monitorStatus, presentationBundle] = sessionInfo;
    const botHealth = await checkBotHealthSnapshot(env, false);
    let creatorProfile = storedCreatorProfile;
    if (
      user &&
      user.id === String(env.DISCORD_PRIMARY_ADMINISTRATOR || "").trim() &&
      (storedCreatorProfile.avatarUrl !== user.avatarUrl ||
        storedCreatorProfile.username !== user.username ||
        (user.profile != null &&
          JSON.stringify(storedCreatorProfile.profile) !== JSON.stringify(user.profile)))
    ) {
      creatorProfile = {
        ...storedCreatorProfile,
        id: user.id,
        username: user.username || storedCreatorProfile.username,
        avatarUrl: user.avatarUrl || storedCreatorProfile.avatarUrl,
        profileUrl: `https://discord.com/users/${user.id}`,
        profile: user.profile ?? storedCreatorProfile.profile,
      };
      await setCreatorProfileInStore(env, creatorProfile);
    }
    const appId = botHealth.appId || env.DISCORD_APPLICATION_ID || env.DISCORD_CLIENT_ID || "1571958001928245378";
    const inviteUrl = buildGuildInstallUrl(appId);

    return json({
      authenticated: Boolean(user),
      user,
      appId,
      inviteUrl,
      creatorProfile,
      botStatus: getBotStatus(env, monitorStatus, botHealth),
      botHealth,
      monitorStatus,
      monitorHealth: computeMonitorHealth(monitorStatus),
      scheduledIntervalMs: getStoreCheckIntervalMs(presentationBundle.pages?.site),
      publicOrigin: resolvePublicOrigin(env, origin),
    });
  }

  if (method === "GET" && url.pathname === "/api/public/bot-banner") {
    const banner = await releaseQueueRequest<PublishedBotBanner | { state: string; reason?: string } | null>(env, "/bot-banner").catch(() => null);
    return banner && "imageUrl" in banner ? json(banner) : json({ error: "No bot drop banner has been confirmed.", ...banner }, 404);
  }

  if (method === "GET" && url.pathname === "/api/public/current-vehicle-ids") {
    const includeDropTiming = url.searchParams.get("dropTiming") === "1";
    const release = await readReleaseQueueStatus(env, includeDropTiming);
    if (!release?.ready) return json({ error: "Verified vehicle IDs are temporarily unavailable." }, 503);
    const verified = Boolean(release.timing && getStoreMonitoringHealth(release.timing).state === "verification_successful");
    return json({ ids: release.availableIds, verified, checkedAt: release.timing?.lastCheckedAt ?? null,
      ...(includeDropTiming ? { firstDetectedAt: verified ? release.firstDetectedAt ?? null : null, soldOut: verified ? release.soldOut ?? null : null } : {}),
    });
  }

  // Return only the final Discord packet. No settings or Discord token leave this Worker.
  if ((method === "GET" || method === "HEAD") && url.pathname === "/api/bot/discord-activity") {
    const authorized = await authorizePresenceRelay(request.headers.get("Authorization"), method, env);
    if (method === "HEAD") {
      // Pairing only: no database, Durable Object, or Discord requests.
      return new Response(null, { status: authorized ? 204 : 401, headers: { "Cache-Control": "no-store" } });
    }
    if (!authorized) return json({ ok: false, error: "Unauthorized." }, 401);
    try {
      const db = getD1Database(env);
      if (!db) return json({ ok: false, error: "Discord activity is temporarily unavailable." }, 503);
      const { config } = await readPresenceSettings(db);
      const siteUrl = resolvePublicOrigin(env, origin);
      const [snapshot, release] = config.enabled ? await Promise.all([
        getPresenceSnapshot(env, siteUrl, activityUsesCatalog(config)),
        config.automaticStoreStatus ? readReleaseQueueStatus(env) : null,
      ]) : [{ now: Date.now(), siteUrl, lastCheckedAt: null }, null];
      const releaseTiming = release?.ready && release.timing &&
        (release.timing.lastCheckedAt ?? 0) >= (snapshot.lastCheckedAt ?? 0) ? release.timing : null;
      const current = {
        ...snapshot,
        ...(release?.ready ? { historyPending: release.historyPending, release: release.release } : {}),
        ...(releaseTiming ? { ...releaseTiming, storeMonitoringState: getStoreMonitoringHealth(releaseTiming).state } : {}),
      };
      const { presence, phase } = buildDiscordPresencePacket(config, {
        ...current, verifiedDropCount: verifiedQueueDropCount(release, current.lastCheckedAt),
      });
      return json({ ok: true, presence, phase: phase ?? null, lastCheckedAt: current.lastCheckedAt ?? null });
    } catch {
      return json({ ok: false, error: "Discord activity is temporarily unavailable." }, 503);
    }
  }

  // 1b. Lightweight Public Monitor Heartbeat & Catalog Version (edge-cached & busted on change)
  if (method === "GET" && (url.pathname === "/api/public/status" || url.pathname === "/api/public/heartbeat")) {
    const compact = url.pathname === "/api/public/heartbeat";
    const edgeCache = getEdgeCache();
    const cacheKey = getPublicCacheRequest(env, url);
    if (edgeCache) {
      try {
        const hit = await edgeCache.match(cacheKey);
        if (hit) return hit;
      } catch {
        // Ignore cache lookup failure
      }
    }

    const releaseStatus = compact ? readReleaseQueueStatus(env) : null;
    const queuedHeartbeat = async () => {
      const release = await releaseStatus;
      if (!release?.ready || !release.timing) return null;
      const timing = release.timing;
      return json({
        ok: true, historyPending: true,
        monitorHealth: getStoreMonitoringHealth(timing),
        lastCheckedAt: timing.lastCheckedAt, lastSuccessAt: timing.lastSuccessAt,
        scheduledIntervalMs: timing.scheduledIntervalMs, authoritative: timing.authoritative,
      });
    };
    const savedMonitoring = compact ? readSavedStoreMonitoring(env) : null;
    const heartbeatInputs = await Promise.all([
      getMonitorStatus(env),
      compact ? getPresentationHeartbeat(env).then(summary => ({ ...summary, bundle: null }))
        : getPresentationConfig(env).then(bundle => ({ version: bundle.version, minutes: bundle.pages?.site?.storeCheckIntervalMinutes, bundle })),
      checkBotHealthSnapshot(env, false),
      savedMonitoring,
    ]).catch(error => {
      if (!compact) throw error;
      console.warn("Public store monitoring data could not be read", { reason: databaseUnavailableReason(error) ?? "dependency" });
      return null;
    });
    if (!heartbeatInputs) {
      const queued = await queuedHeartbeat();
      if (queued) return queued;
      const saved = await savedMonitoring;
      const timing = saved?.timing ?? getStoreCheckTiming(null, getStoreCheckIntervalMs());
      return json({
        ok: false,
        error: "Live store updates are temporarily unavailable.",
        monitorHealth: getStoreMonitoringHealth(timing, Date.now(), true),
        lastCheckedAt: timing.lastCheckedAt,
        lastSuccessAt: timing.lastSuccessAt,
        scheduledIntervalMs: saved?.timing?.scheduledIntervalMs,
      }, 503);
    }
    const [monitorStatus, presentation, botHealth, saved] = heartbeatInputs;
    const release = await releaseStatus;
    const timing = release?.ready && release.timing && (release.timing.lastCheckedAt ?? 0) >= (monitorStatus?.checkedAt ?? 0)
      ? release.timing : getStoreCheckTiming(monitorStatus, getStoreCheckIntervalMs({ storeCheckIntervalMinutes: presentation.minutes }));
    const awaitingVerification = !release?.ready && isAwaitingStoreVerification(timing, saved?.unavailableSince);
    let catalogVersion = monitorStatus?.catalogVersion ?? 0;
    let listingSummary = monitorStatus?.listingSummary;

    if (!catalogVersion || !listingSummary) {
      try {
        await ensureHistoricalKnownListingsPreserved(env, origin);
        const snapshot = await getCatalogSnapshot(env);
        catalogVersion = snapshot.version;
        const available = snapshot.records.filter((r) => r.isAvailable).length;
        listingSummary = {
          total: snapshot.records.length,
          available,
          soldOut: snapshot.records.length - available,
        };
      } catch (error) {
        const queued = await queuedHeartbeat();
        if (queued) return queued;
        throw error;
      }
    }

    const res = publicCachedJson(
      {
        ok: true,
        botStatus: getBotStatus(env, monitorStatus, botHealth),
        ...(compact ? { monitorStatus: monitorStatus && { checkedAt: monitorStatus.checkedAt, lastSuccessAt: monitorStatus.lastSuccessAt, lastSource: monitorStatus.lastSource, listingCount: monitorStatus.listingCount, authoritative: monitorStatus.authoritative } } : { botHealth, monitorStatus }),
        monitorHealth: getStoreMonitoringHealth(timing, Date.now(), awaitingVerification),
        scheduledIntervalMs: timing.scheduledIntervalMs,
        lastCheckedAt: timing.lastCheckedAt,
        lastSuccessAt: timing.lastSuccessAt,
        authoritative: timing.lastCheckedAt ? timing.authoritative : null,
        historyPending: release?.historyPending || undefined,
        catalogVersion,
        presentationVersion: presentation.version,
        totalCount: listingSummary.total,
        availableCount: listingSummary.available,
        soldOutCount: listingSummary.soldOut,
        ...(presentation.bundle ? { hero: presentation.bundle.hero, pages: presentation.bundle.pages || DEFAULT_SITE_PAGES_CONFIG } : {}),
      },
      25
    );
    if (edgeCache) {
      try {
        await edgeCache.put(cacheKey, res.clone());
      } catch {
        // Non-fatal
      }
    }
    return res;
  }

  if (method === "GET" && url.pathname === "/api/public/home-listings") {
    const cache = getEdgeCache();
    const key = getPublicCacheRequest(env, url);
    const hit = await cache?.match(key).catch(() => undefined);
    if (hit) return hit;
    const recent = await ensureHistoricalKnownListingsPreserved(env, origin).then(() => getRecentCatalog(env, 10)).catch(error => {
      if (!databaseUnavailableReason(error)) throw error;
      return null;
    });
    if (!recent) {
      return json(await getPublicListingsFallback(env, origin));
    }
    const { records, overrides, version, summary } = recent;
    const listings = records.map(record => serializeHomeListing(record, overrides[record.id], version));
    if (ctx && env.MEDIA_BUCKET) {
      const soldOut = listings.filter(listing => !listing.isAvailable && listing.soldOutAt).map(listing => ({
        ...listing, presentation: { ...listing.presentation, override: null },
      }));
      ctx.waitUntil(savePublicArchiveSnapshot(env.MEDIA_BUCKET, soldOut, version).catch(error => console.warn("Public archive snapshot could not be saved", error)));
    }
    const response = publicCachedJson({
      listings,
      catalogVersion: version,
      hasMoreArchive: summary.total > records.length,
    }, 45);
    await cache?.put(key, response.clone()).catch(() => undefined);
    return response;
  }

  // Public artwork URLs only. Archive bytes use their own immutable media endpoints.
  if (method === "GET" && url.pathname === "/api/public/gallery-artwork") {
    const ids = [...new Set((url.searchParams.get("ids") || "").split(",").filter(Boolean))];
    if (ids.length > 2 || ids.some(id => !/^\d{1,20}$/.test(id))) return json({ error: "Invalid gallery selection." }, 400);
    const publicOrigin = resolvePublicOrigin(env, origin) || origin;
    const entries = await Promise.all(ids.map(async id => {
      const choice = await readWidgetArtworkChoice(env,id).catch(() => null);
      const automatic = choice ? undefined : await readAutomaticWidgetSlot(env,id).catch(() => undefined);
      return [id, {url:choice ? publicOrigin.replace(/\/$/,"") + "/media/widget-selection/" + id + "/" + choice.revision : null, slot:choice?.slot ?? automatic ?? null}];
    }));
    const banner = url.searchParams.get("banner") === "1" ? await generatedBannerUrl(env, publicOrigin).catch(() => undefined) : undefined;
    return publicCachedJson({ widget: Object.fromEntries(entries), banner: banner ?? null }, 30);
  }

  // 1c. Sanitized Public Presentation Templates (edge-cached & busted on /api/admin/presentation save)
  if (method === "GET" && url.pathname === "/api/public/presentation") {
    const edgeCache = getEdgeCache();
    const cacheKey = getPublicCacheRequest(env, url);
    if (edgeCache) {
      try {
        const hit = await edgeCache.match(cacheKey);
        if (hit) return hit;
      } catch {
        // Ignore cache lookup failure
      }
    }

    let content;
    let source = "published";
    try {
      content = await readPublishedSite(env);
      if (!content) {
        content = env.MEDIA_BUCKET
          ? (await ensureSiteState(env, () => getPresentationConfig(env))).state.published
          : projectPublicSite(await getPresentationConfig(env));
        source = "current";
      }
    } catch {
      content = approvedSiteFallback();
      source = "packaged";
    }
    const res = publicCachedJson({ ok: true, ...publicSiteView(content), source, joinUrl: await readPlatformServer(env).then(config => config.joinUrl).catch(() => null), publicOrigin: resolvePublicOrigin(env, origin) }, source === "packaged" ? 5 : 15);
    if (edgeCache) {
      try {
        await edgeCache.put(cacheKey, res.clone());
      } catch {
        // Non-fatal
      }
    }
    return res;
  }

  // 2. Public Limited Drops Showcase (strictly capped at newest 10 records, single-key snapshot + edge-cached)
  if (method === "GET" && url.pathname === "/api/public/listings") {
    const edgeCache = getEdgeCache();
    const cacheKey = getPublicCacheRequest(env, url);
    if (edgeCache) {
      try {
        const hit = await edgeCache.match(cacheKey);
        if (hit) return hit;
      } catch {
        // Ignore cache lookup failure
      }
    }

    const inputs = await ensureHistoricalKnownListingsPreserved(env, origin).then(() => Promise.all([
      getCatalogSnapshot(env),
      getMonitorStatus(env),
      getPresentationConfig(env),
      getListingOverridesMap(env),
      checkBotHealthSnapshot(env, false),
    ])).catch(error => {
      if (!databaseUnavailableReason(error)) throw error;
      return null;
    });
    if (!inputs) {
      const fallback = await getPublicListingsFallback(env, origin);
      const availableCount = fallback.availableCount ?? 0;
      const soldOutCount = fallback.soldOutCount ?? fallback.listings.length;
      return json({
        monitorStatus: null, monitorHealth: ARCHIVE_MODE_HEALTH, botStatus: "offline",
        lastCheckedAt: null, lastSuccessAt: null, ...fallback,
        availableCount, soldOutCount, totalCount: availableCount + soldOutCount,
      });
    }
    const [snapshot, monitorStatus, presentationBundle, overridesMap, botHealth] = inputs;

    const sorted = [...snapshot.records].sort((a, b) => b.firstSeenAt - a.firstSeenAt);
    const limited = sorted.slice(0, 10).map((r) => serializeListing(r, overridesMap[r.id] || null));
    const availableCount = sorted.filter((item) => item.isAvailable).length;
    const soldOutCount = sorted.filter((item) => !item.isAvailable).length;

    const res = publicCachedJson(
      {
        listings: limited,
        catalogVersion: snapshot.version,
        totalCount: sorted.length,
        availableCount,
        soldOutCount,
        hasMoreArchive: sorted.length > 10,
        botStatus: getBotStatus(env, monitorStatus, botHealth),
        botHealth,
        monitorStatus,
        monitorHealth: computeMonitorHealth(monitorStatus),
        scheduledIntervalMs: getStoreCheckIntervalMs(presentationBundle.pages?.site),
        lastCheckedAt: monitorStatus?.checkedAt ?? null,
        lastSuccessAt: monitorStatus?.lastSuccessAt ?? null,
        hero: presentationBundle.hero,
      },
      45
    );
    if (edgeCache) {
      try {
        await edgeCache.put(cacheKey, res.clone());
      } catch {
        // Non-fatal
      }
    }
    return res;
  }

  // 2b. Public Single Historical Listing Detail (supports direct Discord widget /history/{packageId} links)
  const publicHistoryDetailMatch = url.pathname.match(/^\/api\/public\/history\/([^/]+)$/);
  if (method === "GET" && publicHistoryDetailMatch) {
    let packageId = "";
    try {
      packageId = decodeURIComponent(publicHistoryDetailMatch[1]).trim();
    } catch {
      return json({ ok: false, error: "Invalid vehicle package ID." }, 400);
    }
    if (!packageId || packageId.length > 64 || !/^[a-zA-Z0-9_-]+$/.test(packageId)) {
      return json({ ok: false, error: "Invalid vehicle package ID." }, 400);
    }

    const detail = await ensureHistoricalKnownListingsPreserved(env, origin).then(() => Promise.all([
      getListingRecordById(env, packageId),
      getMonitorStatus(env),
      getListingOverride(env, packageId),
    ])).catch(async error => {
      if (!databaseUnavailableReason(error)) throw error;
      const fallback = await getPublicListingsFallback(env, origin, packageId);
      const listing = fallback.listings.find(item => item.id === packageId);
      if (!listing) throw error;
      return json({ ok: true, listing, monitorStatus: null,
        monitorHealth: listing.isAvailable ? fallback.monitorHealth : ARCHIVE_MODE_HEALTH,
        publicOrigin: resolvePublicOrigin(env, origin), archiveFallback: !listing.isAvailable,
        liveFallback: listing.isAvailable, archiveSavedAt: fallback.archiveSavedAt });
    });
    if (detail instanceof Response) return detail;
    const [record, monitorStatus, override] = detail;

    if (!record) {
      return json(
        {
          ok: false,
          error: `Historical vehicle listing #${packageId} was not found in the archive.`,
        },
        404
      );
    }

    return publicCachedJson(
      {
        ok: true,
        listing: serializeListing(record, override),
        monitorStatus,
        monitorHealth: computeMonitorHealth(monitorStatus),
        publicOrigin: resolvePublicOrigin(env, origin),
      },
      15
    );
  }

  // Authenticated routes below
  const user = await getCurrentSessionUser(request, env);

  const soldArtworkMatch = url.pathname.match(/^\/api\/history\/(\d{1,64})\/repair-sold-out-images$/);
  if (method === "POST" && soldArtworkMatch) {
    if (!user?.isAdmin) return json({ error: "Administrator required." }, 403);
    const listingId = soldArtworkMatch[1];
    const record = await getListingRecordById(env, listingId);
    if (!record || record.isAvailable) return json({ error: "A confirmed sold-out listing is required." }, 409);
    const guilds = await getAllGuildIds(env);
    const results = [];
    for (const guildId of guilds) {
      const result = await retryTrackedSoldOutEdit(env, listingId, guildId, "manual", true).catch(() => ({ status: 502 }));
      if (result.status !== 404) results.push(result.status);
    }
    return json({ updated: results.filter(status => status === 200).length,
      failed: results.filter(status => status !== 200).length });
  }

  const listingDeliveryMatch = url.pathname.match(/^\/api\/history\/(\d{1,64})\/deliveries(?:\/(\d{17,20})\/retry)?$/);
  if (listingDeliveryMatch) {
    if (!user) return json({ error: "Authentication required." }, 401);
    const [, listingId, guildId] = listingDeliveryMatch;
    if (method === "POST" && guildId) {
      if (!user.isAdmin) {
        const authorization = await requireManagedGuild(env, user, guildId);
        if (authorization.error) return authorization.error;
      }
      const result = await retryTrackedSoldOutEdit(env, listingId, guildId);
      return result.status === 200 ? json({ ok: true }) : json({ error: result.error }, result.status);
    }
    if (method !== "GET" || guildId) return json({ error: "Method not allowed." }, 405);
    const record = await getListingRecordById(env, listingId);
    if (!record) return json({ error: "Vehicle not found." }, 404);
    const guilds: { id: string; name: string }[] = user.isAdmin
      ? await Promise.all([getAllGuildIds(env), getBotGuilds(env)]).then(([ids, botGuilds]) => {
        const names = new Map(botGuilds.map(guild => [guild.id, guild.name]));
        return ids.map(id => ({ id, name: names.get(id) || `Server ${id}` }));
      })
      : await getManagedGuildsForUser(env, user.id);
    const tracked = await Promise.all(guilds.map(async guild => {
      const message = await getTrackedListingMessage(env, guild.id, listingId);
      if (!message?.messageId || !message.channelId) return null;
      const channel = (await getGuildControlOptions(env, guild.id)).channels.find(channel => channel.id === message.channelId);
      return {
        guildId: guild.id, guildName: guild.name, channelName: channel?.name ?? null,
        messageUrl: `https://discord.com/channels/${guild.id}/${message.channelId}/${message.messageId}`,
        sentAt: message.sentAt, updatedSoldOutAt: message.updatedSoldOutAt ?? null,
        soldOutUpdated: Boolean(message.isSoldOutRendered), needsSoldOutUpdate: !record.isAvailable && !message.isSoldOutRendered,
      };
    }));
    return json({ deliveries: tracked.filter(Boolean) });
  }
  if (method === "GET" && url.pathname === "/api/changelog") {
    if (!user) return json({ error: "Authentication required." }, 401);
    return json({ entries: await getReleaseNotes(env) });
  }

  if (method === "GET" && url.pathname === "/api/listing-prices") {
    if (!user) return json({ error: "Authentication required." }, 401);
    const snapshot = await getCatalogSnapshot(env);
    const overrides = await getListingPriceOverrides(env);
    const prices = Object.fromEntries(snapshot.records.flatMap(record => {
      const price = normalizeListingPrice(overrides.has(record.id) ? overrides.get(record.id)?.price : record.payload?.price);
      return price ? [[record.id, price]] : [];
    }));
    return new Response(JSON.stringify({ prices }), { headers: { "Content-Type": "application/json", "Cache-Control": "private, no-store", "Vary": "Cookie" } });
  }

  // 3. Complete Historical Archive (all authenticated users)
  if (method === "GET" && url.pathname === "/api/history") {
    if (!user) return json({ error: "Authentication required." }, 401);

    const historyData = await ensureHistoricalKnownListingsPreserved(env, origin).then(() => Promise.all([
      getListingHistory(env), getMonitorStatus(env), getListingOverridesMap(env),
    ])).catch(error => {
      if (!databaseUnavailableReason(error)) throw error;
      return null;
    });
    const saved = historyData ? null : await getSavedPublicArchive(env, origin);
    const [history, monitorStatus, overridesMap] = historyData ?? [[], null, null];
    const botHealth = historyData ? await checkBotHealthSnapshot(env, false) : undefined;

    const query = (url.searchParams.get("q") || "").trim().toLowerCase();
    const statusFilter = url.searchParams.get("status") || "all";
    const page = Math.max(1, Number(url.searchParams.get("page") || "1") || 1);
    const pageSize = Math.min(48, Math.max(1, Number(url.searchParams.get("pageSize") || "12") || 12));

    const allSerialized = saved?.listings ?? [...history]
      .sort((a, b) => b.firstSeenAt - a.firstSeenAt)
      .map((r) => serializeListing(r, overridesMap?.[r.id]));

    const counts = {
      all: allSerialized.length,
      inStock: allSerialized.filter((item) => item.isAvailable).length,
      soldOut: allSerialized.filter((item) => !item.isAvailable).length,
    };

    const filtered = allSerialized.filter((item) => {
      if (statusFilter === "in_stock" && !item.isAvailable) return false;
      if (statusFilter === "sold_out" && item.isAvailable) return false;
      if (query) {
        const effectiveName = item.presentation?.effective?.name || item.name;
        const matchesName =
          item.name.toLowerCase().includes(query) ||
          effectiveName.toLowerCase().includes(query);
        const matchesId = item.id.toLowerCase().includes(query);
        if (!matchesName && !matchesId) return false;
      }
      return true;
    });

    const total = filtered.length;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const safePage = Math.min(page, totalPages);
    const start = (safePage - 1) * pageSize;

    return json({
      items: filtered.slice(start, start + pageSize),
      total,
      page: safePage,
      pageSize,
      totalPages,
      counts,
      botStatus: getBotStatus(env, monitorStatus, botHealth),
      botHealth,
      monitorStatus,
      monitorHealth: saved ? ARCHIVE_MODE_HEALTH : computeMonitorHealth(monitorStatus),
      ...(saved ? { archiveFallback: true, archiveSavedAt: saved.savedAt } : {}),
    });
  }

  const notificationRoleMatch = url.pathname.match(/^\/api\/(admin|dashboard)\/servers\/(\d{17,22})\/notification-role$/);
  if (notificationRoleMatch && (method === "GET" || method === "POST")) {
    if (!user) return json({ error: "Authentication required." }, 401);
    const [, scope, guildId] = notificationRoleMatch;
    if (scope === "admin") {
      if (!user.isAdmin) return json({ error: "Master administrator access required." }, 403);
    } else {
      const auth = await requireManagedGuild(env, user, guildId);
      if (auth.error) return auth.error;
    }
    try {
      if (method === "GET") return json(await notificationRoleRequest(env, guildId, "status"));
      const body = await request.json() as { enabled?: boolean; mode?: "managed" | "existing"; action?: string; confirmation?: unknown };
      if (body.action === "restyle") {
        const result = await notificationRoleRequest(env, guildId, "restyle", { confirmation: body.confirmation });
        await getGuildControlOptions(env, guildId, true).catch(() => {});
        return json(result);
      }
      if (body.mode !== undefined && body.mode !== "managed" && body.mode !== "existing") return json({ error: "Choose existing mention roles or bot-managed EF Limited." }, 400);
      if (body.enabled !== undefined && typeof body.enabled !== "boolean") return json({ error: "Choose whether member notification toggles are enabled." }, 400);
      if (body.mode === undefined && body.enabled === undefined) return json({ error: "Choose a role source or notification toggle setting." }, 400);
      const result = await notificationRoleRequest(env, guildId, "configure", { ...(body.enabled !== undefined ? { enabled: body.enabled } : {}), ...(body.mode !== undefined ? { mode: body.mode } : {}) });
      await getGuildControlOptions(env, guildId, true).catch(() => {});
      return json(result);
    } catch (error) { return json({ error: error instanceof Error ? error.message : "Notification roles are unavailable." }, 400); }
  }

  // 4. User Managed Servers List (includes per-server widget state & safe preview context)
  if (method === "GET" && url.pathname === "/api/dashboard/servers") {
    if (!user) return json({ error: "Authentication required." }, 401);

    const forceRefresh = url.searchParams.get("refresh") === "1";
    const appId = env.DISCORD_APPLICATION_ID || env.DISCORD_CLIENT_ID || "1571958001928245378";
    const [managedGuilds, botGuilds, allWidgets, bundle, snapshot, overridesMap, monitorStatus] =
      await Promise.all([
        getManagedGuildsForUser(env, user.id),
        getBotGuilds(env, forceRefresh),
        getAllWidgetDeployments(env),
        getPresentationConfig(env),
        getCatalogSnapshot(env),
        getListingOverridesMap(env),
        getMonitorStatus(env),
      ]);
    const botGuildIds = new Set(botGuilds.map((g) => g.id));
    const botOnline = Boolean(env.DISCORD_BOT_TOKEN);
    const widgetsByGuild = new Map<string, typeof allWidgets>();
    for (const w of allWidgets) {
      const list = widgetsByGuild.get(w.guildId) || [];
      list.push(w);
      widgetsByGuild.set(w.guildId, list);
    }

    const previewListings = [...snapshot.records]
      .sort((a, b) => b.firstSeenAt - a.firstSeenAt)
      .map((rec) => serializeListing(rec, overridesMap[rec.id] || null));

    const servers = await Promise.all(
      managedGuilds.map(async (g) => {
        const isInstalled = botGuildIds.has(g.id);
        const config = await getGuildConfig(env, g.id);
        const controls = isInstalled
          ? await getGuildControlOptions(env, g.id, forceRefresh)
          : { channels: [], roles: [] };

        const configuredChannel = config?.channelId
          ? controls.channels.find((c) => c.id === config.channelId) || null
          : null;
        const channelMissing =
          Boolean(config?.channelId) && isInstalled && !controls.error && !configuredChannel;
        const channelPermissionError = Boolean(
          configuredChannel &&
            configuredChannel.permissionsChecked &&
            configuredChannel.writable === false
        );
        const channelMissingPermissions = channelPermissionError
          ? configuredChannel?.missingPermissions || []
          : [];
        const channelRemediation = channelPermissionError
          ? configuredChannel?.remediation || null
          : null;

        let status: "active" | "setup_required" | "not_installed" | "offline" = "not_installed";
        let statusReason = "Bot has not joined this server yet.";
        if (isInstalled) {
          if (!botOnline) {
            status = "offline";
            statusReason = "Bot token is not active.";
          } else if (controls.error) {
            status = "setup_required";
            statusReason = controls.error;
          } else if (!config?.channelId) {
            status = "setup_required";
            statusReason = "Select a notification channel to enable limited drop alerts.";
          } else if (channelMissing) {
            status = "setup_required";
            statusReason =
              "The previously selected notification channel is missing or the bot lacks View Channel access.";
          } else if (channelPermissionError) {
            status = "setup_required";
            statusReason =
              channelRemediation ||
              `Bot lacks ${channelMissingPermissions.join(", ") || "required permissions"} in #${configuredChannel?.name || "channel"}.`;
          } else {
            status = "active";
            statusReason = `Delivering alerts to #${configuredChannel?.name || "channel"}.`;
          }
        }

        const automationState = getD1Database(env) && config?.customizations ? await getMonitorStateValue<{ eventId?: string; error?: string; checkedAt?: number; lastSuccessAt?: number; nextStickyAt?: number; failures?: Record<string, string> }>(getD1Database(env)!, `server-automation:${g.id}`) : null;
        const iconUrl = g.icon
          ? `https://cdn.discordapp.com/icons/${encodeURIComponent(g.id)}/${encodeURIComponent(g.icon)}.png?size=64`
          : null;

        return {
          id: g.id,
          name: g.name || `Server ${g.id}`,
          iconUrl,
          isOwner: Boolean(g.owner),
          isInstalled,
          status,
          statusReason,
          config: {
            channelId: config?.channelId || "",
            channelName: configuredChannel?.name || null,
            channelMissing,
            channelPermissionError,
            channelMissingPermissions,
            channelRemediation,
            roleIds: Array.isArray(config?.roleIds) ? config.roleIds : [],
            environment: config?.environment === "test" ? "test" : "production",
            widgetTemplateId: config?.widgetTemplateId || "default",
            customizations: normalizeCustomizations(config?.customizations),
            automationStatus: automationState ? { eventId: automationState.eventId, error: automationState.error, checkedAt: automationState.checkedAt, lastSuccessAt: automationState.lastSuccessAt, nextStickyAt: automationState.nextStickyAt, failures: automationState.failures } : null,
          },
          widgets: widgetsByGuild.get(g.id) || [],
          channels: controls.channels,
          roles: controls.roles,
          controlsError: controls.error || null,
          inviteUrl: buildGuildInstallUrl(appId, g.id),
        };
      })
    );

    const priority: Record<string, number> = {
      setup_required: 0,
      active: 1,
      offline: 2,
      not_installed: 3,
    };
    servers.sort((a, b) => {
      const diff = (priority[a.status] ?? 9) - (priority[b.status] ?? 9);
      return diff !== 0 ? diff : a.name.localeCompare(b.name);
    });

    return json({
      servers,
      appId,
      publicOrigin: resolvePublicOrigin(env, origin),
      widgetDefault: bundle.widgetDefault,
      widgetTemplates: bundle.widgetTemplates,
      announcements: bundle.announcements,
      previewListings,
      monitorStatus,
      refreshedAt: Date.now(),
    });
  }

  // 5. Save Server Configuration (never triggers auto-publish)
  const automationAction = url.pathname.match(/^\/api\/dashboard\/servers\/(\d{17,20})\/automations\/(check|retry)$/);
  if (automationAction && method === "POST") {
    if (!user) return json({ error: "Authentication required." }, 401);
    const guildId = automationAction[1];
    const guilds = await getManagedGuildsForUser(env, user.id);
    if (!guilds.some(g => g.id === guildId)) return json({ error: "Manage Server permission required." }, 403);
    if (!getD1Database(env)) return json({ error: "Automation storage is unavailable." }, 503);
    let body: any;
    try { body = await request.json(); } catch { return json({ error: "Invalid JSON payload." }, 400); }
    if (automationAction[2] === "check") {
      try { return json(await checkAutomationReadiness(env, guildId, normalizeCustomizations(body))); }
      catch { return json({ error: "Could not verify permissions. Try again shortly." }, 502); }
    }
    const task = body?.task;
    if (task !== "event" && task !== "widget") return json({ error: "Select an event or widget recovery action." }, 400);
    const state = await getMonitorStateValue<any>(getD1Database(env)!, "server-automation:" + guildId);
    if (task === "widget" && (typeof body.widgetId !== "string" || !(await getAllWidgetDeployments(env)).some(w => w.guildId === guildId && w.id === body.widgetId))) return json({ error: "Widget not found in this server." }, 404);
    const failureKey = task === "event" ? "event" : "widget:" + body.widgetId;
    if (!state?.failures?.[failureKey]) return json({ error: "This operation has no tracked failure to retry. Reload the server status." }, 409);
    try {
      await runServerAutomations(env, await getCatalogSnapshot(env), { guildId, task, widgetId: body.widgetId });
      const updated = await getMonitorStateValue<any>(getD1Database(env)!, "server-automation:" + guildId);
      if (updated?.failures?.[failureKey]) return json({ error: updated.failures[failureKey] }, 502);
      return json({ ok: true });
    } catch (error) { return json({ error: error instanceof Error ? error.message : "Recovery failed." }, 409); }
  }
  const customizationMatch = url.pathname.match(/^\/api\/dashboard\/servers\/(\d{17,20})\/customizations$/);
  if (customizationMatch && method === "PUT") {
    if (!user) return json({ error: "Authentication required." }, 401);
    const guildId = customizationMatch[1];
    const managedGuilds = await getManagedGuildsForUser(env, user.id);
    if (!managedGuilds.some(g => g.id === guildId)) return json({ error: "Manage Server permission required." }, 403);
    if (!getD1Database(env)) return json({ error: "D1 storage is required for customizations." }, 503);
    let body: unknown;
    try { body = await request.json(); } catch { return json({ error: "Invalid JSON payload." }, 400); }
    const existing = await getGuildConfig(env, guildId) || { channelId: "", roleIds: [] };
    const customizations = normalizeCustomizations(body);
    const previous = normalizeCustomizations(existing.customizations);
    const newlyEnabled = Object.fromEntries(Object.keys(customizations).map(key => [key, customizations[key as keyof typeof customizations] && !previous[key as keyof typeof previous]])) as typeof customizations;
    if (Object.values(newlyEnabled).some(Boolean)) {
      let readiness;
      try { readiness = await checkAutomationReadiness(env, guildId, newlyEnabled); }
      catch { return json({ error: "Could not verify permissions. Try again shortly." }, 502); }
      if (!readiness.ready) return json({ error: readiness.issues.join(" "), readiness }, 400);
    }
    if (JSON.stringify(previous) !== JSON.stringify(customizations)) {
      await setGuildConfig(env, guildId, { ...existing, customizations });
    }
    return json({ ok: true, customizations });
  }
  const saveServerMatch = url.pathname.match(/^\/api\/dashboard\/servers\/(\d{17,20})$/);
  if (saveServerMatch && (method === "PUT" || method === "POST")) {
    if (!user) return json({ error: "Authentication required." }, 401);

    const guildId = saveServerMatch[1];
    const managedGuilds = await getManagedGuildsForUser(env, user.id);
    if (!managedGuilds.some((g) => g.id === guildId)) {
      return json({ error: "You do not have Manage Server permission for this Discord server." }, 403);
    }

    let body: any = {};
    try {
      body = await request.json();
    } catch {
      return json({ error: "Invalid JSON payload." }, 400);
    }

    const channelId = String(body?.channelId || "").trim();
    if (!/^\d{17,20}$/.test(channelId)) {
      return json({ error: "Select a valid notification channel before saving." }, 400);
    }

    let controls = await getGuildControlOptions(env, guildId);
    if (!controls.channels.some((c) => c.id === channelId)) {
      controls = await getGuildControlOptions(env, guildId, true);
    }
    const targetChannel = controls.channels.find((c) => c.id === channelId);
    if (!targetChannel) {
      return json(
        {
          error:
            "The selected channel was not found or the bot cannot view it. Verify View Channel, Send Messages, and Embed Links permissions or select another channel.",
          missingPermissions: ["View Channel"],
          channelId,
        },
        400
      );
    }

    if (env.DISCORD_BOT_TOKEN) {
      const perm = await validateBotChannelPermissions(env.DISCORD_BOT_TOKEN, guildId, channelId, {
        requireView: true,
        requireSend: true,
        requireEmbed: true,
        botUserId: env.DISCORD_APPLICATION_ID || env.DISCORD_CLIENT_ID,
      });
      if (!perm.valid) {
        return json(
          {
            error: perm.remediation || perm.error || "Bot lacks required permissions in that channel.",
            missingPermissions: perm.missingPermissions,
            remediation: perm.remediation || perm.error,
            channelId,
          },
          perm.httpStatus === 502 || perm.httpStatus === 503 ? 502 : 400
        );
      }
    }

    const requestedRoles: string[] = Array.isArray(body?.roleIds)
      ? body.roleIds.map(String)
      : [];
    if (requestedRoles.some(id => !controls.roles.some(role => role.id === id))) {
      controls = await getGuildControlOptions(env, guildId, true);
    }
    const allowedRoleIds = new Set(controls.roles.map((r) => r.id));
    const roleIds = [...new Set(requestedRoles.filter((id) => allowedRoleIds.has(id)))];

    const existing = (await getGuildConfig(env, guildId)) || { channelId: "", roleIds: [] };
    if (env.NOTIFICATION_ROLES) await notificationRoleRequest(env, guildId, "save", { channelId, roleIds });
    else await setGuildConfig(env, guildId, { ...existing, channelId, roleIds, embedConfig: undefined });

    return json({
      ok: true,
      guildId,
      channelId,
      channelName: targetChannel.name,
      roleIds,
      savedAt: Date.now(),
    });
  }

  // 6. Send Per-Server Test Notification (Zero role mentions + cooldown)
  const testServerMatch = url.pathname.match(/^\/api\/dashboard\/servers\/(\d{17,20})\/test$/);
  if (testServerMatch && method === "POST") {
    if (!user) return json({ error: "Authentication required." }, 401);

    const guildId = testServerMatch[1];
    const managedGuilds = await getManagedGuildsForUser(env, user.id);
    if (!managedGuilds.some((g) => g.id === guildId)) {
      return json({ error: "Forbidden for this server." }, 403);
    }

    const token = env.DISCORD_BOT_TOKEN;
    if (!token) {
      return json({ error: "DISCORD_BOT_TOKEN is not configured." }, 503);
    }

    const cfg = await getGuildConfig(env, guildId);
    if (!cfg?.channelId) {
      return json({ error: "Save a valid notification channel before sending a test notification." }, 400);
    }
    if (cfg.environment !== "test") {
      return json({ error: "Test notifications require a designated Test server. Ask the administrator to change the server mode first." }, 403);
    }

    const perm = await validateBotChannelPermissions(token, guildId, cfg.channelId, {
      requireView: true,
      requireSend: true,
      requireEmbed: true,
      botUserId: env.DISCORD_APPLICATION_ID || env.DISCORD_CLIENT_ID,
    });
    if (!perm.valid) {
      return json(
        {
          error: perm.remediation || perm.error || "Bot lacks required permissions in that channel.",
          missingPermissions: perm.missingPermissions,
          remediation: perm.remediation || perm.error,
        },
        perm.httpStatus === 502 || perm.httpStatus === 503 ? 502 : 400
      );
    }

    const db = getD1Database(env);
    if (!db) {
      return json({ error: "Test notification cooldown storage is not configured." }, 503);
    }
    try {
      const now = Date.now();
      const reserved = await reserveTestAlertCooldown(db, guildId, now + 15_000, now);
      if (!reserved) {
        return json(
          { error: "Please wait a few seconds before sending another test notification to this server." },
          429
        );
      }
    } catch (error) {
      console.error(`Failed to reserve test notification cooldown for guild ${guildId}:`, error);
      return json({ error: "Test notification cooldown storage is unavailable." }, 503);
    }

    const testPayload = {
      embeds: [
        {
          title: "Everfall Limited Watcher — Test Notification",
          description:
            "This test confirms Everfall Limited Watcher can deliver limited vehicle drop notifications to this channel. No roles were mentioned.",
          color: 0x5865f2,
          fields: [
            { name: "Channel", value: `<#${cfg.channelId}>`, inline: true },
            {
              name: "Configured Roles",
              value: cfg.roleIds.length > 0 ? `${cfg.roleIds.length} role(s) selected` : "None",
              inline: true,
            },
          ],
          footer: { text: `Triggered by ${user.username} • Verification Test` },
          timestamp: new Date().toISOString(),
        },
      ],
      allowed_mentions: { parse: [], roles: [], users: [] },
    };

    const result = await sendDiscordChannelMessage(token, cfg.channelId, testPayload);
    await appendDeliveryLog(env, {
      id: crypto.randomUUID(),
      listingId: "test-notification",
      listingName: "Server Verification Test",
      guildId,
      channelId: cfg.channelId,
      messageId: result.messageId,
      method: "test",
      environment: cfg.environment === "test" ? "test" : "production",
      status: result.ok ? "delivered" : "failed",
      httpStatus: result.httpStatus,
      error: result.error,
      timestamp: Date.now(),
    });

    if (!result.ok) {
      return json({ error: result.error || "Discord rejected the test message." }, 502);
    }

    return json({
      ok: true,
      messageId: result.messageId,
      channelId: cfg.channelId,
      sentAt: Date.now(),
    });
  }

  // 6b. Server Admin Live Status Widget Controls (/api/dashboard/servers/:guildId/widgets*)
  const serverWidgetDeployMatch = url.pathname.match(
    /^\/api\/dashboard\/servers\/(\d{17,20})\/widgets\/deploy$/
  );
  if (serverWidgetDeployMatch && method === "POST") {
    const guildId = serverWidgetDeployMatch[1];
    const authCheck = await requireManagedGuild(env, user, guildId);
    if (authCheck.error) return authCheck.error;

    if (!env.DISCORD_BOT_TOKEN) {
      return json({ error: "DISCORD_BOT_TOKEN is not configured." }, 503);
    }

    let body: any = {};
    try {
      body = await request.json();
    } catch {
      return json({ error: "Invalid JSON payload." }, 400);
    }

    const channelId = String(body?.channelId || "").trim();
    if (!/^\d{17,20}$/.test(channelId)) {
      return json({ error: "Select a valid Discord channel before deploying a widget." }, 400);
    }

    let controls = await getGuildControlOptions(env, guildId);
    if (!controls.channels.some((c) => c.id === channelId)) {
      controls = await getGuildControlOptions(env, guildId, true);
    }
    if (!controls.channels.some((c) => c.id === channelId)) {
      return json(
        {
          error:
            "The bot cannot view or access this channel. Verify View Channel, Send Messages, and Embed Links permissions.",
          missingPermissions: ["View Channel"],
        },
        400
      );
    }
    const perm = await validateBotChannelPermissions(env.DISCORD_BOT_TOKEN, guildId, channelId, {
      requireView: true,
      requireSend: true,
      requireEmbed: true,
      botUserId: env.DISCORD_APPLICATION_ID || env.DISCORD_CLIENT_ID,
    });
    if (!perm.valid) {
      return json(
        {
          ok: false,
          error: perm.remediation || perm.error || "Bot lacks required permissions in that channel.",
          missingPermissions: perm.missingPermissions,
          remediation: perm.remediation || perm.error,
        },
        perm.httpStatus === 502 || perm.httpStatus === 503 ? 502 : 400
      );
    }

    const bundle = await getPresentationConfig(env);
    const requestedTpl = typeof body?.templateId === "string" ? body.templateId.trim() : "default";
    const validTemplateIds = new Set(["default", ...bundle.widgetTemplates.map((t) => t.id)]);
    const templateId = validTemplateIds.has(requestedTpl) ? requestedTpl : "default";

    const res = await deployStatusWidgetToChannel(
      env,
      guildId,
      channelId,
      resolvePublicOrigin(env, origin),
      {
        deployedBy: user!.id,
        deployedByUsername: user!.username,
        templateId,
      }
    );
    if (!res.ok) {
      return json({ ok: false, error: res.error || "Failed to deploy widget." }, 502);
    }

    return json({
      ok: true,
      widget: res.widget,
      messageId: res.messageId,
      jumpUrl: `https://discord.com/channels/${guildId}/${channelId}/${res.messageId}`,
    });
  }

  const serverWidgetRefreshMatch = url.pathname.match(
    /^\/api\/dashboard\/servers\/(\d{17,20})\/widgets\/([^/]+)\/refresh$/
  );
  if (serverWidgetRefreshMatch && method === "POST") {
    const guildId = serverWidgetRefreshMatch[1];
    const widgetId = decodeURIComponent(serverWidgetRefreshMatch[2]);
    const authCheck = await requireManagedGuild(env, user, guildId);
    if (authCheck.error) return authCheck.error;

    const existing = await getWidgetDeploymentById(env, widgetId);
    if (!existing || existing.guildId !== guildId) {
      return json({ error: "Widget deployment not found for this server." }, 404);
    }

    const res = await refreshWidgetById(env, widgetId, resolvePublicOrigin(env, origin), {
      force: true,
      trigger: "server-dashboard",
    });
    if (!res.ok) {
      return json(
        { ok: false, error: res.error || "Failed to refresh widget.", widget: res.widget },
        502
      );
    }
    return json({ ...res, ok: true, refreshedAt: Date.now() });
  }

  const serverWidgetTemplateMatch = url.pathname.match(
    /^\/api\/dashboard\/servers\/(\d{17,20})\/widgets\/([^/]+)\/template$/
  );
  if (serverWidgetTemplateMatch && method === "PUT") {
    const guildId = serverWidgetTemplateMatch[1];
    const widgetId = decodeURIComponent(serverWidgetTemplateMatch[2]);
    const authCheck = await requireManagedGuild(env, user, guildId);
    if (authCheck.error) return authCheck.error;

    const existing = await getWidgetDeploymentById(env, widgetId);
    if (!existing || existing.guildId !== guildId) {
      return json({ error: "Widget deployment not found for this server." }, 404);
    }

    let body: any = {};
    try {
      body = await request.json();
    } catch {
      return json({ error: "Invalid JSON payload." }, 400);
    }

    const bundle = await getPresentationConfig(env);
    const requestedTpl = typeof body?.templateId === "string" ? body.templateId.trim() : "default";
    const validTemplateIds = new Set(["default", ...bundle.widgetTemplates.map((t) => t.id)]);
    if (!validTemplateIds.has(requestedTpl)) {
      return json({ error: "Unknown widget template preset." }, 400);
    }

    const updated = await setWidgetDeployment(env, {
      ...existing,
      templateId: requestedTpl,
      customTemplate: null,
    });
    const refreshRes = await refreshWidgetById(env, updated.id, resolvePublicOrigin(env, origin), {
      force: true,
      trigger: "server-template",
    });
    return json({
      ok: refreshRes.ok,
      widget: refreshRes.widget || updated,
      error: refreshRes.error || null,
    });
  }

  const serverWidgetMoveMatch = url.pathname.match(
    /^\/api\/dashboard\/servers\/(\d{17,20})\/widgets\/([^/]+)\/move$/
  );
  if (serverWidgetMoveMatch && method === "POST") {
    const guildId = serverWidgetMoveMatch[1];
    const widgetId = decodeURIComponent(serverWidgetMoveMatch[2]);
    const authCheck = await requireManagedGuild(env, user, guildId);
    if (authCheck.error) return authCheck.error;

    const existing = await getWidgetDeploymentById(env, widgetId);
    if (!existing || existing.guildId !== guildId) {
      return json({ error: "Widget deployment not found for this server." }, 404);
    }

    let body: any = {};
    try {
      body = await request.json();
    } catch {
      return json({ error: "Invalid JSON payload." }, 400);
    }
    const targetChannelId = String(body?.channelId || "").trim();
    if (!/^\d{17,20}$/.test(targetChannelId)) {
      return json({ error: "Valid target channel ID is required." }, 400);
    }

    let controls = await getGuildControlOptions(env, guildId);
    if (!controls.channels.some((c) => c.id === targetChannelId)) {
      controls = await getGuildControlOptions(env, guildId, true);
    }
    if (!controls.channels.some((c) => c.id === targetChannelId)) {
      return json(
        {
          error:
            "Destination channel not found or bot lacks View Channel access.",
          missingPermissions: ["View Channel"],
        },
        400
      );
    }
    if (env.DISCORD_BOT_TOKEN) {
      const perm = await validateBotChannelPermissions(env.DISCORD_BOT_TOKEN, guildId, targetChannelId, {
        requireView: true,
        requireSend: true,
        requireEmbed: true,
        botUserId: env.DISCORD_APPLICATION_ID || env.DISCORD_CLIENT_ID,
      });
      if (!perm.valid) {
        return json(
          {
            ok: false,
            error: perm.remediation || perm.error || "Bot lacks required permissions in destination channel.",
            missingPermissions: perm.missingPermissions,
            remediation: perm.remediation || perm.error,
          },
          perm.httpStatus === 502 || perm.httpStatus === 503 ? 502 : 400
        );
      }
    }

    const deployRes = await deployStatusWidgetToChannel(
      env,
      guildId,
      targetChannelId,
      resolvePublicOrigin(env, origin),
      {
        deployedBy: user!.id,
        deployedByUsername: user!.username,
        templateId: existing.templateId,
        customTemplate: existing.customTemplate ?? null,
      }
    );
    if (!deployRes.ok) {
      return json(
        { ok: false, error: deployRes.error || "Failed to post widget in destination channel." },
        502
      );
    }

    if (existing.channelId !== targetChannelId) {
      if (existing.messageId && env.DISCORD_BOT_TOKEN) {
        await deleteDiscordChannelMessage(
          env.DISCORD_BOT_TOKEN,
          existing.channelId,
          existing.messageId
        ).catch(() => null);
      }
      await deleteWidgetDeploymentById(env, existing.id);
    }

    return json({
      ok: true,
      widget: deployRes.widget,
      jumpUrl: `https://discord.com/channels/${guildId}/${targetChannelId}/${deployRes.messageId}`,
    });
  }

  const serverWidgetDeleteMatch = url.pathname.match(
    /^\/api\/dashboard\/servers\/(\d{17,20})\/widgets\/([^/]+)$/
  );
  if (serverWidgetDeleteMatch && method === "DELETE") {
    const guildId = serverWidgetDeleteMatch[1];
    const widgetId = decodeURIComponent(serverWidgetDeleteMatch[2]);
    const authCheck = await requireManagedGuild(env, user, guildId);
    if (authCheck.error) return authCheck.error;

    const existing = await getWidgetDeploymentById(env, widgetId);
    if (!existing || existing.guildId !== guildId) {
      return json({ error: "Widget deployment not found for this server." }, 404);
    }

    if (existing.channelId && existing.messageId && env.DISCORD_BOT_TOKEN) {
      await deleteDiscordChannelMessage(
        env.DISCORD_BOT_TOKEN,
        existing.channelId,
        existing.messageId
      ).catch(() => null);
    }
    await deleteWidgetDeploymentById(env, existing.id);
    return json({ ok: true, id: existing.id, guildId });
  }

  // Administrator-only endpoints below
  if (url.pathname.startsWith("/api/admin/")) {
    if (!user) return json({ error: "Authentication required." }, 401);
    if (!user.isAdmin) return json({ error: "Master administrator access required." }, 403);
    if (url.pathname === "/api/admin/platform-server" || url.pathname.startsWith("/api/admin/platform-server/")) {
      return handlePlatformServer(request, env, url);
    }
    if (url.pathname === "/api/admin/pages-editor") {
      try {
        let state = (await ensureSiteState(env, () => getPresentationConfig(env))).state;
        if (method === "PUT" || method === "POST") {
          let body: any;
          try { body = await request.json(); } catch { return json({ error: "Invalid JSON payload." }, 400); }
          if (!Number.isSafeInteger(body?.expectedRevision)) return json({ error: "Reload the editor before saving." }, 409);
          if (method === "PUT") state = await saveSiteDraft(env, body.expectedRevision, body);
          else if (body.action === "publish" || body.action === "rollback") {
            if (body.action === "rollback" && typeof body.restoreId !== "string") return json({ error: "Choose a saved revision." }, 400);
            state = await publishSite(env, body.expectedRevision, body.action === "rollback" ? body.restoreId : undefined);
            await purgePublicEdgeCaches(resolvePublicOrigin(env, origin));
          } else if (body.action !== "sync") return json({ error: "Unknown publication action." }, 400);
          if (method === "POST") {
            try {
              await savePresentationPages(env, state.published.pages, state.published.hero, state.published.version);
              state = await markSiteOperationalSync(env, state.published.version);
              await refreshPresenceAfterCheck(env);
            } catch {
              // Keep the verified publication and expose pending sync. Another
              // editor may have published while synchronization was running.
              const latest = await readSiteState(env).catch(() => null);
              if (latest) state = latest.state;
            }
          }
        } else if (method !== "GET") return json({ error: "Method not allowed." }, 405);
        return json({ ok: true, ...(url.searchParams.get("summary") === "1" && method === "GET" ? {} : { bundle: editorBundle(state) }), publication: publicationSummary(state, url.searchParams.get("summary") !== "1"), packagedVersion: approvedSiteFallback().version });
      } catch (error) {
        return json({ error: error instanceof SiteEditorError ? error.message : "Website storage could not confirm this action. Reload to check the saved draft and active publication before retrying." }, error instanceof SiteEditorError ? error.status : 503);
      }
    }
    if (url.pathname === "/api/admin/changelog") {
      if (method === "GET") return json({ entries: await getReleaseNotes(env, true) });
      if (method === "POST" || method === "PUT") {
        if (!getD1Database(env)) return json({ error: "Release-note storage is unavailable." }, 503);
        let body: any;
        try { body = await request.json(); } catch { return json({ error: "Invalid JSON payload." }, 400); }
        try { body = normalizeReleaseNote(body); } catch (error) { return json({ error: error instanceof Error ? error.message : "Invalid release notes." }, 400); }
        const exists = (await getReleaseNotes(env, true)).some(note => note.version === body?.version);
        if (method === "POST" && exists) return json({ error: "That version already exists. Select it to edit its release notes." }, 409);
        if (method === "PUT" && !exists) return json({ error: "Release version not found." }, 404);
        try { return json({ entry: await saveReleaseNote(env, body, method === "POST") }); }
        catch (error) { return json({ error: error instanceof Error ? error.message : "Could not save release notes." }, error instanceof ReleaseConflictError ? 409 : 400); }
      }
    }

    // 7. Admin Overview & Shared Data
    if (method === "GET" && url.pathname === "/api/admin/overview") {
      await ensureHistoricalKnownListingsPreserved(env, origin);
      const forceRefresh = url.searchParams.get("refresh") === "1";

      const [
        snapshot,
        monitorStatus,
        monitorLogs,
        embedConfig,
        presentationConfig,
        overridesMap,
        deliveryLogs,
        botGuilds,
        allGuildIds,
        allWidgets,
        botHealth,
      ] = await Promise.all([
        getCatalogSnapshot(env),
        getMonitorStatus(env),
        getMonitorLogs(env),
        getEmbedConfig(env),
        getPresentationConfig(env),
        getListingOverridesMap(env),
        getDeliveryLogs(env),
        getBotGuilds(env, forceRefresh),
        getAllGuildIds(env),
        getAllWidgetDeployments(env),
        checkBotHealthSnapshot(env, forceRefresh),
      ]);
      const history = snapshot.records;

      const botGuildMap = new Map(botGuilds.map((g) => [g.id, g]));
      const guildIdSet = new Set([...botGuilds.map((g) => g.id), ...allGuildIds]);
      const widgetsByGuild = new Map<string, typeof allWidgets>();
      for (const w of allWidgets) {
        const arr = widgetsByGuild.get(w.guildId) || [];
        arr.push(w);
        widgetsByGuild.set(w.guildId, arr);
      }

      const connectedGuilds = await Promise.all(
        [...guildIdSet].map(async (guildId) => {
          const botGuild = botGuildMap.get(guildId);
          const [cfg, sentMessages, controls] = await Promise.all([
            getGuildConfig(env, guildId),
            getGuildSentMessages(env, guildId),
            botGuild && env.DISCORD_BOT_TOKEN
              ? getGuildControlOptions(env, guildId, forceRefresh).catch(() => ({
                  channels: [],
                  roles: [],
                  error: undefined,
                }))
              : Promise.resolve({ channels: [], roles: [], error: undefined }),
          ]);
          const sentListingIds: Record<string, boolean> = {};
          for (const listingId of Object.keys(sentMessages)) {
            sentListingIds[listingId] = true;
          }
          const iconUrl = botGuild?.icon
            ? `https://cdn.discordapp.com/icons/${encodeURIComponent(guildId)}/${encodeURIComponent(botGuild.icon)}.png?size=64`
            : null;
          const guildWidgets = widgetsByGuild.get(guildId) || [];
          const configuredChannel = cfg?.channelId
            ? controls.channels.find((c) => c.id === cfg.channelId) || null
            : null;
          const channelMissing =
            Boolean(cfg?.channelId) &&
            Boolean(botGuild) &&
            !controls.error &&
            controls.channels.length > 0 &&
            !configuredChannel;
          const channelPermissionError = Boolean(
            configuredChannel &&
              configuredChannel.permissionsChecked &&
              configuredChannel.writable === false
          );
          const channelMissingPermissions = channelPermissionError
            ? configuredChannel?.missingPermissions || []
            : [];
          const channelRemediation = channelPermissionError
            ? configuredChannel?.remediation || null
            : channelMissing
              ? "Previously configured channel is missing or inaccessible (View Channel denied)."
              : null;

          return {
            id: guildId,
            name: botGuild?.name || `Server ${guildId}`,
            iconUrl,
            memberCount: botGuild?.approximate_member_count ?? null,
            inBotGuilds: Boolean(botGuild),
            channelId: cfg?.channelId || "",
            channelName: configuredChannel?.name || null,
            channelMissing,
            channelPermissionError,
            channelMissingPermissions,
            channelRemediation,
            roleIds: cfg?.roleIds || [],
            environment: cfg?.environment === "test" ? "test" : "production",
            configured: Boolean(cfg?.channelId),
            widgetTemplateId: cfg?.widgetTemplateId || "default",
            sentListingIds,
            sentMessages,
            widget: guildWidgets[0] || null,
            widgets: guildWidgets,
          };
        })
      );

      connectedGuilds.sort((a, b) => a.name.localeCompare(b.name));
      const serializedListings = [...history]
        .sort((a, b) => b.firstSeenAt - a.firstSeenAt)
        .map((r) => serializeListing(r, overridesMap[r.id] || null));

      return json({
        botStatus: getBotStatus(env, monitorStatus, botHealth),
        botHealth,
        catalogVersion: snapshot.version,
        monitorStatus,
        monitorHealth: computeMonitorHealth(monitorStatus),
        scheduledIntervalMs: getStoreCheckIntervalMs(presentationConfig.pages?.site),
        monitorLogs,
        embedConfig,
        presentationConfig,
        deliveryLogs,
        connectedGuilds,
        widgets: allWidgets,
        listings: serializedListings,
        stats: {
          totalListings: serializedListings.length,
          availableListings: serializedListings.filter((l) => l.isAvailable).length,
          soldOutListings: serializedListings.filter((l) => !l.isAvailable).length,
          connectedServers: connectedGuilds.length,
          configuredServers: connectedGuilds.filter((g) => g.configured).length,
          testServers: connectedGuilds.filter((g) => g.environment === "test").length,
          deployedWidgets: allWidgets.length,
          recentFailures: deliveryLogs.filter((d) => d.status === "failed").length,
        },
      });
    }

    // 7b. Ultra-light Admin Monitor Delta Endpoint (1 KV read when idle)
    if (method === "GET" && url.pathname === "/api/admin/monitor/updates") {
      const sinceCheckedAt = Number(url.searchParams.get("checkedAt") || "0") || 0;
      const sinceCatalogVersion = Number(url.searchParams.get("catalogVersion") || "0") || 0;

      const [monitorStatus, botHealth] = await Promise.all([
        getMonitorStatus(env),
        checkBotHealthSnapshot(env, false),
      ]);
      const currentCheckedAt = monitorStatus?.checkedAt ?? 0;
      const currentCatalogVersion = monitorStatus?.catalogVersion ?? 0;
      const botStatus = getBotStatus(env, monitorStatus, botHealth);

      if (
        sinceCheckedAt > 0 &&
        currentCheckedAt === sinceCheckedAt &&
        currentCatalogVersion === sinceCatalogVersion
      ) {
        return json({
          changed: false,
          botStatus,
          botHealth,
          checkedAt: monitorStatus?.checkedAt ?? null,
          catalogVersion: currentCatalogVersion,
        });
      }

      const needListings = sinceCatalogVersion === 0 || currentCatalogVersion !== sinceCatalogVersion;
      const [monitorLogs, snapshot, overridesMap] = await Promise.all([
        getMonitorLogs(env),
        needListings ? getCatalogSnapshot(env) : Promise.resolve(null),
        needListings ? getListingOverridesMap(env) : Promise.resolve(null),
      ]);

      return json({
        changed: true,
        botStatus,
        botHealth,
        monitorStatus,
        monitorHealth: computeMonitorHealth(monitorStatus),
        monitorLogs,
        catalogVersion: snapshot?.version ?? currentCatalogVersion,
        ...(snapshot
          ? {
              listings: [...snapshot.records]
                .sort((a, b) => b.firstSeenAt - a.firstSeenAt)
                .map((r) => serializeListing(r, overridesMap?.[r.id] || null)),
            }
          : {}),
      });
    }

    // 8. Save Global Embed Config (Legacy compatibility -> syncs into presentationConfig.announcements.inStock)
    if ((method === "PUT" || method === "POST") && url.pathname === "/api/admin/embed-config") {
      let body: any = {};
      try {
        body = await request.json();
      } catch {
        return json({ error: "Invalid JSON payload." }, 400);
      }

      const rawColor = String(body?.color || "").trim().toUpperCase();
      if (!/^#[0-9A-F]{6}$/.test(rawColor)) {
        return json({ error: "Accent color must be a valid 6-digit hex color (e.g. #F59E0B)." }, 400);
      }

      const nextConfig: EmbedConfig = {
        color: rawColor,
        titlePrefix:
          typeof body?.titlePrefix === "string"
            ? body.titlePrefix.trim().slice(0, 120)
            : DEFAULT_EMBED_CONFIG.titlePrefix,
        footerText:
          typeof body?.footerText === "string"
            ? body.footerText.trim().slice(0, 180)
            : DEFAULT_EMBED_CONFIG.footerText,
        galleryHeading: "",
        storeButtonLabel:
          String(body?.storeButtonLabel || "").trim().slice(0, 80) ||
          DEFAULT_EMBED_CONFIG.storeButtonLabel,
        soldOutButtonLabel:
          String(body?.soldOutButtonLabel || "").trim().slice(0, 80) ||
          DEFAULT_EMBED_CONFIG.soldOutButtonLabel,
        showDetectionTime: body?.showDetectionTime !== false,
        showLastVerified: body?.showLastVerified !== false,
      };

      const existingBundle = await getPresentationConfig(env);
      const updatedBundle: PresentationConfigBundle = {
        ...existingBundle,
        updatedBy: user.username || user.id,
        announcements: {
          inStock: {
            ...existingBundle.announcements.inStock,
            accentColor: rawColor,
            titlePrefix: nextConfig.titlePrefix || DEFAULT_IN_STOCK_TEMPLATE.titlePrefix,
            footerText: nextConfig.footerText || DEFAULT_IN_STOCK_TEMPLATE.footerText,
            storeButtonLabel:
              nextConfig.storeButtonLabel || DEFAULT_IN_STOCK_TEMPLATE.storeButtonLabel,
            showDetectionTime: nextConfig.showDetectionTime !== false,
            showLastVerified: nextConfig.showLastVerified !== false,
          },
          soldOut: {
            ...existingBundle.announcements.soldOut,
            storeButtonLabel:
              nextConfig.soldOutButtonLabel || DEFAULT_SOLD_OUT_TEMPLATE.storeButtonLabel,
          },
        },
      };
      await setPresentationConfig(env, updatedBundle);
      await purgePublicEdgeCaches(resolvePublicOrigin(env, origin));
      return json({ ok: true, embedConfig: nextConfig, savedAt: Date.now() });
    }

    // 8b. Unified Presentation & Hero Configuration API
    if (method === "GET" && url.pathname === "/api/admin/presentation") {
      const bundle = await getPresentationConfig(env);
      return json({ ok: true, bundle });
    }

    if (method === "PUT" && url.pathname === "/api/admin/presentation") {
      let body: any = {};
      try {
        body = await request.json();
      } catch {
        return json({ error: "Invalid JSON payload." }, 400);
      }

      const legalErrors = legalContentErrors(body?.pages);
      if (legalErrors.length) return json({ error: legalErrors.join(" ") }, 400);
      if ((body.pages || body.hero) && await readSiteState(env)) return json({ error: "Use the Pages editor to save a private draft and publish website changes." }, 409);
      const cadence = body?.pages?.site?.storeCheckIntervalMinutes;
      if (cadence !== undefined && (typeof cadence !== "number" || !Number.isInteger(cadence) || cadence < 1 || cadence > 1440)) {
        return json({ error: "Store check interval must be a whole number from 1 to 1,440 minutes." }, 400);
      }

      const current = await getPresentationConfig(env);

      const sanitizeAnnouncementTemplate = (
        incoming: any,
        fallback: AnnouncementTemplate
      ): AnnouncementTemplate => {
        if (!incoming || typeof incoming !== "object") {
          return normalizeAnnouncementTemplate(fallback, fallback);
        }
        const descMode =
          incoming.descriptionMode === "short_summary" ||
          incoming.descriptionMode === "full_description" ||
          incoming.descriptionMode === "custom"
            ? incoming.descriptionMode
            : fallback.descriptionMode;
        const galleryMode =
          incoming.galleryMode === "all_gallery" ||
          incoming.galleryMode === "primary_only" ||
          incoming.galleryMode === "custom_slot" ||
          incoming.galleryMode === "full_gallery" ||
          incoming.galleryMode === "generated_banner" ||
          incoming.galleryMode === "widget_slot" ||
          incoming.galleryMode === "none"
            ? incoming.galleryMode
            : fallback.galleryMode;
        const urlMode =
          incoming.storeButtonUrlMode === "listing" ||
          incoming.storeButtonUrlMode === "category" ||
          incoming.storeButtonUrlMode === "store_home" ||
          incoming.storeButtonUrlMode === "website" ||
          incoming.storeButtonUrlMode === "custom"
            ? incoming.storeButtonUrlMode
            : fallback.storeButtonUrlMode;
        const secUrlMode =
          incoming.secondaryButtonUrlMode === "listing" ||
          incoming.secondaryButtonUrlMode === "category" ||
          incoming.secondaryButtonUrlMode === "store_home" ||
          incoming.secondaryButtonUrlMode === "website" ||
          incoming.secondaryButtonUrlMode === "custom"
            ? incoming.secondaryButtonUrlMode
            : fallback.secondaryButtonUrlMode || "website";
        return normalizeAnnouncementTemplate(
          {
            accentColor: sanitizeHexColor(incoming.accentColor, fallback.accentColor),
            titlePrefix: String(incoming.titlePrefix ?? fallback.titlePrefix).trim().slice(0, 120),
            titleEmoji:
              incoming.titleEmoji === null
                ? null
                : validateEmojiRef(incoming.titleEmoji) ?? fallback.titleEmoji ?? null,
            availabilityHeading:
              String(incoming.availabilityHeading ?? fallback.availabilityHeading).trim().slice(0, 60) ||
              "Availability",
            statusLabel:
              String(incoming.statusLabel ?? fallback.statusLabel).trim().slice(0, 60) ||
              fallback.statusLabel,
            statusEmoji:
              incoming.statusEmoji === null
                ? null
                : validateEmojiRef(incoming.statusEmoji) ?? fallback.statusEmoji ?? null,
            descriptionMode: descMode,
            customDescription: String(incoming.customDescription ?? fallback.customDescription).slice(0, 2000),
            showFeatures: incoming.showFeatures !== false,
            featureOrder: Array.isArray(incoming.featureOrder)
              ? incoming.featureOrder.map(String).slice(0, 15)
              : fallback.featureOrder,
            featureStyle: incoming.featureStyle === "bullet_list" ? "bullet_list" : "inline_badges",
            showTradingInfo: incoming.showTradingInfo !== false,
            tradingLabel:
              String(incoming.tradingLabel ?? fallback.tradingLabel ?? "Trading").trim().slice(0, 50) ||
              "Trading",
            showDeliveryInfo: incoming.showDeliveryInfo !== false,
            deliveryLabel:
              String(incoming.deliveryLabel ?? fallback.deliveryLabel ?? "Delivery").trim().slice(0, 50) ||
              "Delivery",
            showDetectionTime: incoming.showDetectionTime !== false,
            firstDetectedLabel:
              String(incoming.firstDetectedLabel ?? fallback.firstDetectedLabel ?? "First Detected")
                .trim()
                .slice(0, 50) || "First Detected",
            showLastVerified: incoming.showLastVerified !== false,
            lastVerifiedLabel:
              String(incoming.lastVerifiedLabel ?? fallback.lastVerifiedLabel ?? "Last Verified")
                .trim()
                .slice(0, 50) || "Last Verified",
            showSoldOutTime: Boolean(incoming.showSoldOutTime),
            soldOutLabel:
              String(incoming.soldOutLabel ?? fallback.soldOutLabel ?? "Confirmed Sold Out")
                .trim()
                .slice(0, 50) || "Confirmed Sold Out",
            sectionOrder: Array.isArray(incoming.sectionOrder)
              ? incoming.sectionOrder.map(String)
              : fallback.sectionOrder,
            customSections: Array.isArray(incoming.customSections)
              ? incoming.customSections
              : fallback.customSections,
            galleryMode,
            primaryImageSlot: Math.max(0, Math.min(9, Math.round(Number(incoming.primaryImageSlot ?? 0) || 0))),
            footerText: String(incoming.footerText ?? fallback.footerText).trim().slice(0, 200),
            footerEmoji:
              incoming.footerEmoji === null
                ? null
                : validateEmojiRef(incoming.footerEmoji) ?? fallback.footerEmoji ?? null,
            showStoreButton: incoming.showStoreButton !== false,
            storeButtonLabel:
              String(incoming.storeButtonLabel ?? fallback.storeButtonLabel).trim().slice(0, 80) ||
              fallback.storeButtonLabel,
            storeButtonEmoji:
              incoming.storeButtonEmoji === null
                ? null
                : validateEmojiRef(incoming.storeButtonEmoji) ?? fallback.storeButtonEmoji ?? null,
            storeButtonUrlMode: urlMode,
            customButtonUrl: String(incoming.customButtonUrl ?? fallback.customButtonUrl ?? "")
              .trim()
              .slice(0, 300),
            showSecondaryButton: Boolean(incoming.showSecondaryButton),
            secondaryButtonLabel: String(
              incoming.secondaryButtonLabel ?? fallback.secondaryButtonLabel ?? "View Archive Portal"
            )
              .trim()
              .slice(0, 80),
            secondaryButtonUrlMode: secUrlMode,
            secondaryCustomButtonUrl: String(
              incoming.secondaryCustomButtonUrl ?? fallback.secondaryCustomButtonUrl ?? ""
            )
              .trim()
              .slice(0, 300),
          },
          fallback
        );
      };

      const sanitizeWidgetTemplate = (
        incoming: any,
        fallback: WidgetTemplateConfig
      ): WidgetTemplateConfig => {
        if (!incoming || typeof incoming !== "object") {
          return normalizeWidgetTemplateConfig(fallback, fallback);
        }
        const labelOverrides: Record<string, string> = {};
        if (incoming.featureLabelOverrides && typeof incoming.featureLabelOverrides === "object") {
          for (const [k, v] of Object.entries(incoming.featureLabelOverrides)) {
            const clean = String(v || "").trim().slice(0, 60);
            if (k && clean) labelOverrides[k] = clean;
          }
        }
        const hasExplicitIndependent =
          typeof incoming.showLastStoreCheck === "boolean" ||
          typeof incoming.showLastVerifiedStock === "boolean" ||
          typeof incoming.showMonitorState === "boolean" ||
          typeof incoming.showLastUpdated === "boolean";
        const legacyAllOn =
          incoming.showTimestamps !== undefined
            ? incoming.showTimestamps !== false
            : fallback.showTimestamps !== false;

        return normalizeWidgetTemplateConfig(
          {
            id: String(incoming.id || fallback.id || "default").trim().slice(0, 64),
            name: String(incoming.name || fallback.name).trim().slice(0, 80),
            title: String(incoming.title ?? fallback.title).trim().slice(0, 200) || DEFAULT_WIDGET_TEMPLATE.title,
            titleEmoji:
              incoming.titleEmoji === null
                ? null
                : validateEmojiRef(incoming.titleEmoji) ?? fallback.titleEmoji ?? null,
            subtitle: String(incoming.subtitle ?? fallback.subtitle).trim().slice(0, 300),
            introMessage: String(incoming.introMessage ?? fallback.introMessage).trim().slice(0, 600),
            accentColor: sanitizeHexColor(incoming.accentColor, fallback.accentColor),
            inStockColor: sanitizeHexColor(incoming.inStockColor, fallback.inStockColor),
            soldOutColor: sanitizeHexColor(incoming.soldOutColor, fallback.soldOutColor),
            useDynamicStockColor: incoming.useDynamicStockColor !== false,
            inStockLabel: String(incoming.inStockLabel ?? fallback.inStockLabel).trim().slice(0, 50) || "In Stock",
            soldOutLabel: String(incoming.soldOutLabel ?? fallback.soldOutLabel).trim().slice(0, 50) || "Sold Out",
            inStockEmoji:
              incoming.inStockEmoji === null
                ? null
                : validateEmojiRef(incoming.inStockEmoji) ?? fallback.inStockEmoji ?? null,
            soldOutEmoji:
              incoming.soldOutEmoji === null
                ? null
                : validateEmojiRef(incoming.soldOutEmoji) ?? fallback.soldOutEmoji ?? null,
            galleryMode: ["all_gallery","primary_only","custom_slot","widget_slot","generated_banner","none"].includes(incoming.galleryMode) ? incoming.galleryMode : fallback.galleryMode,
            featuredImageSlot: Math.max(0, Math.min(9, Math.round(Number(incoming.featuredImageSlot ?? 3) || 0))),
            showFeaturedImage: incoming.showFeaturedImage !== false,
            vehicleCount: Math.max(1, Math.min(6, Math.round(Number(incoming.vehicleCount ?? 3) || 3))),
            vehicleOrdering: incoming.vehicleOrdering === "in_stock_first" ? "in_stock_first" : "newest_first",
            showActiveSummary: incoming.showActiveSummary !== false,
            activeSummaryHeading:
              String(incoming.activeSummaryHeading ?? fallback.activeSummaryHeading).trim().slice(0, 80) ||
              "Active Listings",
            showFeatures: incoming.showFeatures !== false,
            featureOrder: Array.isArray(incoming.featureOrder)
              ? incoming.featureOrder.map(String).slice(0, 15)
              : fallback.featureOrder,
            featureLabelOverrides: labelOverrides,
            hiddenFeatureKeys: Array.isArray(incoming.hiddenFeatureKeys)
              ? incoming.hiddenFeatureKeys.map(String).slice(0, 15)
              : fallback.hiddenFeatureKeys,
            showLastStoreCheck:
              typeof incoming.showLastStoreCheck === "boolean"
                ? incoming.showLastStoreCheck
                : hasExplicitIndependent
                  ? fallback.showLastStoreCheck !== false
                  : legacyAllOn,
            lastStoreCheckLabel:
              String(incoming.lastStoreCheckLabel ?? fallback.lastStoreCheckLabel ?? "Last Store Check")
                .trim()
                .slice(0, 60) || "Last Store Check",
            showLastVerifiedStock:
              typeof incoming.showLastVerifiedStock === "boolean"
                ? incoming.showLastVerifiedStock
                : hasExplicitIndependent
                  ? fallback.showLastVerifiedStock !== false
                  : legacyAllOn,
            lastVerifiedStockLabel:
              String(
                incoming.lastVerifiedStockLabel ??
                  fallback.lastVerifiedStockLabel ??
                  "Last Verified Stock"
              )
                .trim()
                .slice(0, 60) || "Last Verified Stock",
            showMonitorState:
              typeof incoming.showMonitorState === "boolean"
                ? incoming.showMonitorState
                : hasExplicitIndependent
                  ? fallback.showMonitorState !== false
                  : legacyAllOn,
            monitorStateLabel:
              String(incoming.monitorStateLabel ?? fallback.monitorStateLabel ?? "Monitor State")
                .trim()
                .slice(0, 60) || "Monitor State",
            showLastUpdated:
              typeof incoming.showLastUpdated === "boolean"
                ? incoming.showLastUpdated
                : hasExplicitIndependent
                  ? fallback.showLastUpdated !== false
                  : legacyAllOn,
            lastUpdatedLabel:
              String(incoming.lastUpdatedLabel ?? fallback.lastUpdatedLabel ?? "Widget Last Updated")
                .trim()
                .slice(0, 60) || "Widget Last Updated",
            showEmbedTimestamp:
              typeof incoming.showEmbedTimestamp === "boolean"
                ? incoming.showEmbedTimestamp
                : fallback.showEmbedTimestamp !== false,
            showStaleWarning: incoming.showStaleWarning !== false,
            staleWarningText:
              String(incoming.staleWarningText ?? fallback.staleWarningText).trim().slice(0, 300) ||
              DEFAULT_WIDGET_TEMPLATE.staleWarningText,
            sectionOrder: Array.isArray(incoming.sectionOrder)
              ? incoming.sectionOrder.map(String)
              : fallback.sectionOrder,
            customSections: Array.isArray(incoming.customSections)
              ? incoming.customSections
              : fallback.customSections,
            emptyStateMessage:
              String(incoming.emptyStateMessage ?? fallback.emptyStateMessage).trim().slice(0, 300) ||
              DEFAULT_WIDGET_TEMPLATE.emptyStateMessage,
            footerText:
              String(incoming.footerText ?? fallback.footerText).trim().slice(0, 200) ||
              DEFAULT_WIDGET_TEMPLATE.footerText,
            footerEmoji:
              incoming.footerEmoji === null
                ? null
                : validateEmojiRef(incoming.footerEmoji) ?? fallback.footerEmoji ?? null,
            viewButtonLabel:
              String(incoming.viewButtonLabel ?? fallback.viewButtonLabel).trim().slice(0, 40) || "View",
            showButtonsRow: incoming.showButtonsRow !== false,
            websiteButtonLabel: String(incoming.websiteButtonLabel ?? fallback.websiteButtonLabel)
              .trim()
              .slice(0, 60),
            websiteButtonEmoji:
              incoming.websiteButtonEmoji === null
                ? null
                : validateEmojiRef(incoming.websiteButtonEmoji) ?? fallback.websiteButtonEmoji ?? null,
            storeButtonLabel: String(incoming.storeButtonLabel ?? fallback.storeButtonLabel)
              .trim()
              .slice(0, 60),
            storeButtonEmoji:
              incoming.storeButtonEmoji === null
                ? null
                : validateEmojiRef(incoming.storeButtonEmoji) ?? fallback.storeButtonEmoji ?? null,
            customStoreButtonUrl: String(
              incoming.customStoreButtonUrl ?? fallback.customStoreButtonUrl ?? ""
            )
              .trim()
              .slice(0, 300),
          },
          fallback
        );
      };

      const sanitizeHeroConfig = (incoming: any, fallback: HeroConfig): HeroConfig => {
        if (!incoming || typeof incoming !== "object") return fallback;
        const validStyles = new Set([
          "soft_reveal",
          "float_down",
          "fade_slide",
          "character_reveal",
          "word_stagger",
          "decrypting_text",
        ]);
        const messages = Array.isArray(incoming.messages)
          ? incoming.messages
              .filter((m: any) => m && typeof m.text === "string" && m.text.trim())
              .slice(0, 12)
              .map((m: any, idx: number) => ({
                id: String(m.id || `hero-${idx + 1}`).slice(0, 64),
                text: String(m.text).trim().slice(0, 140),
                highlightText: typeof m.highlightText === "string" ? m.highlightText.trim().slice(0, 80) : "",
                subtext: typeof m.subtext === "string" ? m.subtext.trim().slice(0, 320) : "",
                enabled: m.enabled !== false,
                isDefault: Boolean(m.isDefault),
              }))
          : fallback.messages;
        if (messages.length > 0 && !messages.some((m: any) => m.isDefault)) {
          messages[0].isDefault = true;
        }
        return {
          version: (fallback.version || 1) + 1,
          autoRotate: incoming.autoRotate !== false,
          intervalMs: Math.max(2500, Math.min(20000, Math.round(Number(incoming.intervalMs ?? fallback.intervalMs) || 5500))),
          animationStyle: validStyles.has(incoming.animationStyle)
            ? incoming.animationStyle
            : fallback.animationStyle,
          durationMs: Math.max(200, Math.min(2500, Math.round(Number(incoming.durationMs ?? fallback.durationMs) || 650))),
          delayMs: Math.max(0, Math.min(600, Math.round(Number(incoming.delayMs ?? fallback.delayMs) || 60))),
          fontSizePreset:
            incoming.fontSizePreset === "compact" ||
            incoming.fontSizePreset === "display" ||
            incoming.fontSizePreset === "standard"
              ? incoming.fontSizePreset
              : fallback.fontSizePreset,
          secondaryDescription:
            String(incoming.secondaryDescription ?? fallback.secondaryDescription).trim().slice(0, 340) ||
            DEFAULT_HERO_CONFIG.secondaryDescription,
          messages: messages.length > 0 ? messages : DEFAULT_HERO_CONFIG.messages,
        };
      };

      const nextBundle: PresentationConfigBundle = {
        ...current,
        updatedBy: user.username || user.id,
        announcements: {
          inStock: sanitizeAnnouncementTemplate(
            body?.announcements?.inStock,
            current.announcements.inStock
          ),
          soldOut: sanitizeAnnouncementTemplate(
            body?.announcements?.soldOut,
            current.announcements.soldOut
          ),
        },
        widgetDefault: sanitizeWidgetTemplate(body?.widgetDefault, current.widgetDefault),
        widgetTemplates: Array.isArray(body?.widgetTemplates)
          ? body.widgetTemplates
              .slice(0, 12)
              .map((tpl: any, idx: number) =>
                sanitizeWidgetTemplate(tpl, {
                  ...current.widgetDefault,
                  id: `tpl-${idx + 1}`,
                  name: `Widget Template ${idx + 1}`,
                })
              )
          : current.widgetTemplates,
        hero: sanitizeHeroConfig(body?.hero, current.hero),
        pages: normalizeSitePagesConfig(
          body?.pages && typeof body.pages === "object"
            ? { ...(current.pages || DEFAULT_SITE_PAGES_CONFIG), ...body.pages }
            : current.pages,
          current.pages || DEFAULT_SITE_PAGES_CONFIG
        ),
        recentEmojis: Array.isArray(body?.recentEmojis)
          ? (body.recentEmojis.map(validateEmojiRef).filter(Boolean) as DiscordEmojiRef[]).slice(0, 24)
          : current.recentEmojis,
      };

      const pageOnly = Object.keys(body).every(key => key === "pages" || key === "hero");
      const savedBundle = pageOnly && body.pages && typeof body.pages === "object"
        ? await savePresentationPages(env, Object.fromEntries(Object.keys(body.pages).filter(key => ["home", "features", "about", "privacy", "terms", "site"].includes(key)).map(key => [key, nextBundle.pages![key as keyof typeof nextBundle.pages]])), body.hero ? nextBundle.hero : undefined)
        : await setPresentationConfig(env, nextBundle);
      await purgePublicEdgeCaches(resolvePublicOrigin(env, origin));
      if (cadence !== undefined && cadence !== current.pages?.site.storeCheckIntervalMinutes) await refreshPresenceAfterCheck(env);

      let widgetRefresh: { refreshed: number; skipped: number; failed: number } | null = null;
      if (body?.refreshWidgets === true) {
        widgetRefresh = await refreshAllWidgets(env, resolvePublicOrigin(env, origin), {
          force: false,
          trigger: "presentation-save",
          catalogChanged: true,
          preloadedBundle: savedBundle,
        });
      }

      return json({
        ok: true,
        bundle: savedBundle,
        widgetRefresh,
        savedAt: savedBundle.updatedAt,
      });
    }

    // 8c. Discord Emoji Picker Source Endpoint (Application Emojis + Connected Server Emojis)
    if (method === "GET" && url.pathname === "/api/admin/emojis") {
      const [identity, botGuilds, bundle] = await Promise.all([
        fetchBotApplicationInfo(env),
        env.DISCORD_BOT_TOKEN ? getBotGuilds(env, url.searchParams.get("refresh") === "1") : Promise.resolve([]),
        getPresentationConfig(env),
      ]);
      const emojis = await fetchBotEmojis(env, botGuilds, identity.appId);
      return json({
        ok: true,
        botOnline: identity.ok,
        appId: identity.appId,
        applicationEmojis: emojis.applicationEmojis,
        guildEmojis: emojis.guildEmojis,
        recentEmojis: bundle.recentEmojis || [],
        errors: emojis.errors,
      });
    }

    const priceMatch = url.pathname.match(/^\/api\/admin\/listings\/(\d+)\/price$/);
    if (priceMatch && ["GET", "PUT", "DELETE"].includes(method)) {
      const id = priceMatch[1];
      const record = (await getCatalogSnapshot(env)).records.find(record => record.id === id);
      if (!record) return json({ error: "Vehicle not found." }, 404);
      const db = getD1Database(env);
      if (!db) return json({ error: "Price storage is unavailable." }, 503);
      if (method === "PUT") {
        let body: any; try { body = await request.json(); } catch { return json({ error: "Invalid price." }, 400); }
        try { await setManualListingPrice(env, id, body.price); } catch (error) { return json({ error: error instanceof Error ? error.message : "Invalid price." }, 400); }
      } else if (method === "DELETE") await db.prepare("DELETE FROM monitor_state WHERE key = ?").bind("listing-price:" + id).run();
      return json({ price: await getEffectiveListingPrice(env, id, record.payload?.price) || null });
    }

    // 8d. Per-Listing Metadata Overrides (/admin/metadata)
    const listingMetaMatch = url.pathname.match(/^\/api\/admin\/listings\/(\d+)\/metadata$/);
    if (listingMetaMatch && method === "GET") {
      const listingId = listingMetaMatch[1];
      const [snapshot, overridesMap] = await Promise.all([
        getCatalogSnapshot(env),
        getListingOverridesMap(env),
      ]);
      const record = snapshot.records.find((r) => r.id === listingId);
      if (!record) return json({ error: "Listing not found." }, 404);
      return json({
        ok: true,
        listing: serializeListing(record, overridesMap[listingId] || null),
      });
    }

    if (listingMetaMatch && method === "PUT") {
      const listingId = listingMetaMatch[1];
      const snapshot = await getCatalogSnapshot(env);
      const record = snapshot.records.find((r) => r.id === listingId);
      if (!record) return json({ error: "Listing not found." }, 404);

      let body: any = {};
      try {
        body = await request.json();
      } catch {
        return json({ error: "Invalid JSON payload." }, 400);
      }

      const validIcons = new Set([
        "sparkles",
        "volume",
        "wrench",
        "clock",
        "shield",
        "zap",
        "star",
        "gauge",
        "tag",
        "flame",
        "award",
        "check",
      ]);

      const featuresOverride: VehicleFeature[] | null = Array.isArray(body?.featuresOverride)
        ? body.featuresOverride
            .filter((f: any) => f && f.key && f.label)
            .slice(0, 12)
            .map((f: any, index: number) => ({
              key: String(f.key).trim().slice(0, 50),
              label: String(f.label).trim().slice(0, 80),
              value: typeof f.value === "string" ? f.value.trim().slice(0, 80) : undefined,
              icon: validIcons.has(f.icon) ? f.icon : "tag",
              emoji: validateEmojiRef(f.emoji),
              visibleOn: Array.isArray(f.visibleOn)
                ? f.visibleOn.filter((s: unknown) =>
                    ["card", "in_stock_embed", "sold_out_embed", "widget"].includes(String(s))
                  )
                : undefined,
              priority: typeof f.priority === "number" ? f.priority : (index + 1) * 10,
              source: f.source === "extracted" ? "extracted" : "admin",
            }))
        : null;

      const override: VehicleMetadataOverride = {
        listingId,
        displayName: typeof body?.displayName === "string" ? body.displayName.trim().slice(0, 140) : undefined,
        shortDescription:
          typeof body?.shortDescription === "string"
            ? normalizeWhitespace(body.shortDescription).slice(0, 400)
            : undefined,
        fullDescription:
          typeof body?.fullDescription === "string"
            ? normalizeWhitespace(body.fullDescription).slice(0, 2500)
            : undefined,
        featuresOverride,
        hiddenFeatureKeys: Array.isArray(body?.hiddenFeatureKeys)
          ? body.hiddenFeatureKeys.map(String).slice(0, 20)
          : [],
        updatedAt: Date.now(),
        updatedBy: user.username || user.id,
      };

      await setListingOverride(env, listingId, override);
      const baseOrigin = resolvePublicOrigin(env, origin);
      await purgePublicEdgeCaches(baseOrigin);
      const widgetRefresh = await refreshAllWidgets(env, baseOrigin, {
        trigger: "metadata-update",
        catalogChanged: true,
      });

      let embedUpdateResults: any[] = [];
      if (body?.updateDeployedEmbeds === true) {
        const car: CarListing = {
          ...record.payload,
          id: record.id,
          detectedAt: record.firstSeenAt,
          lastVerifiedAt: record.lastVerifiedAt,
          soldOutAt: record.soldOutAt,
          isAvailable: record.isAvailable,
        };
        const guildIds = await getAllGuildIds(env);
        for (const gid of guildIds) {
          const sentMap = await getGuildSentMessages(env, gid);
          const meta = sentMap[listingId];
          if (!meta?.messageId) continue;
          const r = await updateSentListingEmbedForGuild(env, car, gid, {
            overrideChannelId: meta.channelId,
            overrideMessageId: meta.messageId,
          });
          embedUpdateResults.push({ guildId: gid, ...r });
        }
      }

      return json({
        ok: true,
        listing: serializeListing(record, override),
        widgetRefresh,
        embedUpdateResults,
      });
    }

    if (listingMetaMatch && method === "DELETE") {
      const listingId = listingMetaMatch[1];
      const snapshot = await getCatalogSnapshot(env);
      const record = snapshot.records.find((r) => r.id === listingId);
      if (!record) return json({ error: "Listing not found." }, 404);

      await deleteListingOverride(env, listingId);
      const baseOrigin = resolvePublicOrigin(env, origin);
      await purgePublicEdgeCaches(baseOrigin);
      const widgetRefresh = await refreshAllWidgets(env, baseOrigin, {
        trigger: "metadata-reset",
        catalogChanged: true,
      });
      return json({
        ok: true,
        listing: serializeListing(record, null),
        widgetRefresh,
      });
    }

    // 9. Read-Only Manual Store Scan (never publishes Discord alerts)
    if (method === "POST" && url.pathname === "/api/admin/monitor/scan") {
      const result = await manualScanStoreOnly(env, origin);
      const [monitorStatus, monitorLogs, snapshot, overridesMap] = await Promise.all([
        getMonitorStatus(env),
        getMonitorLogs(env),
        getCatalogSnapshot(env),
        getListingOverridesMap(env),
      ]);
      return json({
        ok: true,
        usedVerifiedStoreResponse: result.usedVerifiedStoreResponse,
        newDiscoveries: result.newDiscoveries,
        notice: result.notice || null,
        catalogVersion: snapshot.version,
        monitorStatus,
        monitorHealth: computeMonitorHealth(monitorStatus),
        monitorLogs,
        listings: [...snapshot.records]
          .sort((a, b) => b.firstSeenAt - a.firstSeenAt)
          .map((r) => serializeListing(r, overridesMap[r.id] || null)),
        scannedAt: Date.now(),
      });
    }

    // 10. Manual Controlled Dispatch to Selected Servers
    if (method === "POST" && url.pathname === "/api/admin/dispatch") {
      let body: any = {};
      try {
        body = await request.json();
      } catch {
        return json({ error: "Invalid JSON payload." }, 400);
      }

      const listingId = String(body?.listingId || "").trim();
      const rawGuildIds: string[] = Array.isArray(body?.guildIds)
        ? body.guildIds.map((val: unknown) => String(val)).filter((id: string) => /^\d{17,20}$/.test(id))
        : [];
      const guildIds: string[] = Array.from(new Set<string>(rawGuildIds));
      const forceResend = Boolean(body?.forceResend);
      const includeRoleMentions = body?.includeRoleMentions !== false;

      if (!listingId) return json({ error: "Select a vehicle listing to publish." }, 400);
      if (guildIds.length === 0) {
        return json({ error: "Select at least one destination server." }, 400);
      }

      const history = await getListingHistory(env);
      const record = history.find((item) => item.id === listingId);
      if (!record) return json({ error: "Selected vehicle listing could not be found." }, 404);

      if (getReadinessStatus(record) !== "ready" && !body?.allowIncomplete) {
        return json(
          { error: "Listing metadata is incomplete. Verify details via store scan before publishing." },
          400
        );
      }

      const car: CarListing = {
        ...record.payload,
        id: record.id,
        detectedAt: record.firstSeenAt,
        lastVerifiedAt: record.lastVerifiedAt,
        soldOutAt: record.soldOutAt,
        isAvailable: record.isAvailable,
      };

      const results: Array<{
        guildId: string;
        ok: boolean;
        skippedAlreadySent?: boolean;
        messageId?: string;
        error?: string;
      }> = [];

      for (const guildId of guildIds) {
        const res = await dispatchListingToGuild(env, car, guildId, {
          method: "manual",
          forceResend,
          includeRoleMentions,
        });
        results.push({ guildId, ...res });
      }

      const deliveryLogs = await getDeliveryLogs(env);
      return json({
        ok: true,
        results,
        deliveredCount: results.filter((r) => r.ok).length,
        skippedCount: results.filter((r) => r.skippedAlreadySent).length,
        failedCount: results.filter((r) => !r.ok && !r.skippedAlreadySent).length,
        deliveryLogs,
      });
    }

    // Explicit administrator-only simulation routes, isolated from real event tracking.
    if (method === "GET" && url.pathname === "/api/admin/testing/events") {
      try { return json({ ok: true, ...await getTestEventStatus(env, url.searchParams.get("guildId") || "") }); }
      catch (error) { return json({ error: error instanceof Error ? error.message : "Test event status failed." }, error instanceof TestEventError ? error.status : 502); }
    }
    if (method === "POST" && /^\/api\/admin\/testing\/events\/(preview|deploy|end)$/.test(url.pathname)) {
      let body: any;
      try { body = await request.json(); } catch { return json({ error: "Invalid JSON payload." }, 400); }
      try {
        const guildId = String(body?.guildId || "");
        const options = { guildId, maxListings: body?.maxListings, durationMinutes: body?.durationMinutes, repeatSamples: body?.repeatSamples === true, requestId: body?.requestId, previewId: body?.previewId };
        if (url.pathname.endsWith("/deploy") && typeof options.previewId !== "string") return json({ error: "Generate an event preview before deploying." }, 400);
        if (url.pathname.endsWith("/preview")) return json({ ok: true, ...await previewTestEvent(env, options) });
        if (url.pathname.endsWith("/end")) return json(await endTestEvent(env, guildId));
        return json({ ok: true, ...await deployTestEvent(env, options) });
      } catch (error) { return json({ error: error instanceof Error ? error.message : "Test event operation failed." }, error instanceof TestEventError ? error.status : 502); }
    }

    // 11. Toggle Server Environment (Production vs Test)
    if (method === "PUT" && url.pathname === "/api/admin/testing/server-mode") {
      let body: any = {};
      try {
        body = await request.json();
      } catch {
        return json({ error: "Invalid JSON payload." }, 400);
      }
      const guildId = String(body?.guildId || "").trim();
      const environment = body?.environment === "test" ? "test" : "production";
      if (!/^\d{17,20}$/.test(guildId)) {
        return json({ error: "Invalid server ID." }, 400);
      }
      const existing = (await getGuildConfig(env, guildId)) || { channelId: "", roleIds: [] };
      await setGuildConfig(env, guildId, { ...existing, environment });
      return json({ ok: true, guildId, environment });
    }

    // 12. Isolated Test Dispatch (Strictly requires environment === 'test' on server)
    if (method === "POST" && url.pathname === "/api/admin/testing/send") {
      let body: any = {};
      try {
        body = await request.json();
      } catch {
        return json({ error: "Invalid JSON payload." }, 400);
      }
      const listingId = String(body?.listingId || "").trim();
      const guildId = String(body?.guildId || "").trim();
      if (!listingId || !/^\d{17,20}$/.test(guildId)) {
        return json({ error: "Select both a listing and a designated Test server." }, 400);
      }

      const cfg = await getGuildConfig(env, guildId);
      if (cfg?.environment !== "test") {
        return json(
          {
            error:
              "Blocked: Testing cannot target a Production server. Switch the server to Test mode first.",
          },
          403
        );
      }

      const history = await getListingHistory(env);
      const record = history.find((item) => item.id === listingId);
      if (!record) return json({ error: "Listing not found." }, 404);

      const car: CarListing = {
        ...record.payload,
        id: record.id,
        detectedAt: record.firstSeenAt,
        lastVerifiedAt: record.lastVerifiedAt,
        soldOutAt: record.soldOutAt,
        isAvailable: record.isAvailable,
      };

      const res = await dispatchListingToGuild(env, car, guildId, {
        method: "test",
        includeRoleMentions: false,
      });

      const deliveryLogs = await getDeliveryLogs(env);
      if (!res.ok) {
        return json({ ok: false, error: res.error || "Test dispatch failed.", deliveryLogs }, 502);
      }

      return json({
        ok: true,
        messageId: res.messageId,
        guildId,
        listingId,
        deliveryLogs,
      });
    }

    // 13. Manually Edit / Update Deployed Discord Embeds In-Place (single message, listing across servers, or bulk all)
    if (method === "POST" && url.pathname === "/api/admin/dispatch/edit") {
      let body: any = {};
      try {
        body = await request.json();
      } catch {
        return json({ error: "Invalid JSON payload." }, 400);
      }

      const scope = body?.scope === "bulk" ? "bulk" : "listing";
      const history = await getListingHistory(env);
      const historyById = new Map(history.map((item) => [item.id, item]));

      const results: Array<{
        guildId: string;
        listingId: string;
        listingName?: string;
        ok: boolean;
        skippedNotSent?: boolean;
        messageId?: string;
        channelId?: string;
        error?: string;
      }> = [];

      if (scope === "bulk") {
        const filterListingId = typeof body?.listingId === "string" ? body.listingId.trim() : "";
        const filterGuildSet =
          Array.isArray(body?.guildIds) && body.guildIds.length > 0
            ? new Set<string>(body.guildIds.map((v: unknown) => String(v)))
            : null;
        const guildIds: string[] = filterGuildSet
          ? Array.from(filterGuildSet)
          : await getAllGuildIds(env);

        for (const guildId of guildIds) {
          const sentMap = await getGuildSentMessages(env, guildId);
          for (const [lid, meta] of Object.entries(sentMap)) {
            if (filterListingId && lid !== filterListingId) continue;
            if (!meta?.messageId || !meta?.channelId) continue;
            const record = historyById.get(lid);
            if (!record) continue;
            const car: CarListing = {
              ...record.payload,
              id: record.id,
              detectedAt: record.firstSeenAt,
              lastVerifiedAt: record.lastVerifiedAt,
              soldOutAt: record.soldOutAt,
              isAvailable: record.isAvailable,
            };
            const res = await updateSentListingEmbedForGuild(env, car, guildId, {
              overrideChannelId: meta.channelId,
              overrideMessageId: meta.messageId,
            });
            results.push({ guildId, listingId: lid, listingName: car.name, ...res });
          }
        }
      } else {
        const listingId = String(body?.listingId || "").trim();
        const rawGuildIds: string[] = Array.isArray(body?.guildIds)
          ? body.guildIds.map((val: unknown) => String(val)).filter((id: string) => /^\d{17,20}$/.test(id))
          : [];
        const guildIds = Array.from(new Set<string>(rawGuildIds));

        if (!listingId) return json({ error: "Select a vehicle listing to update." }, 400);
        if (guildIds.length === 0) {
          return json({ error: "Select at least one destination server." }, 400);
        }

        const record = historyById.get(listingId);
        if (!record) return json({ error: "Selected vehicle listing could not be found." }, 404);

        const car: CarListing = {
          ...record.payload,
          id: record.id,
          detectedAt: record.firstSeenAt,
          lastVerifiedAt: record.lastVerifiedAt,
          soldOutAt: record.soldOutAt,
          isAvailable: record.isAvailable,
        };

        for (const guildId of guildIds) {
          const res = await updateSentListingEmbedForGuild(env, car, guildId, {
            overrideMessageId:
              typeof body?.overrideMessageId === "string" && guildIds.length === 1
                ? body.overrideMessageId
                : undefined,
            overrideChannelId:
              typeof body?.overrideChannelId === "string" && guildIds.length === 1
                ? body.overrideChannelId
                : undefined,
          });
          results.push({ guildId, listingId, listingName: car.name, ...res });
        }
      }

      const deliveryLogs = await getDeliveryLogs(env);
      return json({
        ok: true,
        scope,
        results,
        updatedCount: results.filter((r) => r.ok).length,
        skippedCount: results.filter((r) => r.skippedNotSent).length,
        failedCount: results.filter((r) => !r.ok && !r.skippedNotSent).length,
        deliveryLogs,
      });
    }

    // 13b. Recover Legacy Untracked Discord Embed (Inspect + Confirm without reposting or pinging)
    if (method === "POST" && url.pathname === "/api/admin/dispatch/recover/preview") {
      let body: any = {};
      try {
        body = await request.json();
      } catch {
        return json({ error: "Invalid JSON payload." }, 400);
      }
      const guildId = String(body?.guildId || "").trim();
      const channelId = String(body?.channelId || "").trim();
      const listingId = String(body?.listingId || "").trim();
      const messageIdOrUrl = String(body?.messageIdOrUrl || body?.messageId || "").trim();

      if (!/^\d{17,22}$/.test(guildId)) {
        return json({ error: "Select a destination Discord server." }, 400);
      }
      if (!listingId) {
        return json({ error: "Select the vehicle listing to link." }, 400);
      }
      if (!messageIdOrUrl) {
        return json({ error: "Enter a Discord Message ID or full Discord message link." }, 400);
      }

      const inspected = await inspectRecoverableDiscordEmbed(env, {
        guildId,
        channelId,
        messageIdOrUrl,
        listingId,
      });
      if (!inspected.ok) {
        return json({ ok: false, error: inspected.error || "Embed inspection failed." }, inspected.httpStatus);
      }
      return json(inspected);
    }

    if (method === "POST" && url.pathname === "/api/admin/dispatch/recover") {
      let body: any = {};
      try {
        body = await request.json();
      } catch {
        return json({ error: "Invalid JSON payload." }, 400);
      }
      const guildId = String(body?.guildId || "").trim();
      const channelId = String(body?.channelId || "").trim();
      const listingId = String(body?.listingId || "").trim();
      const messageIdOrUrl = String(body?.messageIdOrUrl || body?.messageId || "").trim();
      const allowOverwrite = Boolean(body?.allowOverwrite);
      const applyTemplateNow = Boolean(body?.applyTemplateNow);

      if (!/^\d{17,22}$/.test(guildId)) {
        return json({ error: "Select a destination Discord server." }, 400);
      }
      if (!listingId) {
        return json({ error: "Select the vehicle listing to link." }, 400);
      }
      if (!messageIdOrUrl) {
        return json({ error: "Enter a Discord Message ID or full Discord message link." }, 400);
      }

      const res = await recoverDiscordEmbedTracking(env, {
        guildId,
        channelId,
        messageIdOrUrl,
        listingId,
        allowOverwrite,
        applyTemplateNow,
      });
      const deliveryLogs = await getDeliveryLogs(env);
      if (!res.ok) {
        return json(
          {
            ok: false,
            error: res.error || "Embed recovery failed.",
            preview: res.preview,
            recoveredMeta: res.recoveredMeta,
            deliveryLogs,
          },
          res.httpStatus
        );
      }
      return json({
        ok: true,
        preview: res.preview,
        updatedInPlace: Boolean(res.updatedInPlace),
        recoveredMeta: res.recoveredMeta,
        deliveryLogs,
      });
    }

    // 14. Admin Widget Manager (List / Deploy / Refresh / Move / Assign Template / Remove)
    if (method === "GET" && url.pathname === "/api/admin/widgets") {
      const forceRefresh = url.searchParams.get("refresh") === "1";
      const [widgets, botGuilds, allGuildIds, bundle] = await Promise.all([
        getAllWidgetDeployments(env),
        getBotGuilds(env, forceRefresh),
        getAllGuildIds(env),
        getPresentationConfig(env),
      ]);
      const botGuildMap = new Map(botGuilds.map((g) => [g.id, g]));
      const guildIdSet = new Set([
        ...botGuilds.map((g) => g.id),
        ...allGuildIds,
        ...widgets.map((w) => w.guildId),
      ]);

      const guilds = await Promise.all(
        [...guildIdSet].map(async (guildId) => {
          const botGuild = botGuildMap.get(guildId);
          const [cfg, controls] = await Promise.all([
            getGuildConfig(env, guildId),
            botGuild && env.DISCORD_BOT_TOKEN
              ? getGuildControlOptions(env, guildId, forceRefresh)
              : Promise.resolve({ channels: [], roles: [] }),
          ]);
          return {
            id: guildId,
            name: botGuild?.name || `Server ${guildId}`,
            inBotGuilds: Boolean(botGuild),
            alertChannelId: cfg?.channelId || "",
            widgetTemplateId: cfg?.widgetTemplateId || "default",
            channels: controls.channels,
          };
        })
      );
      guilds.sort((a, b) => a.name.localeCompare(b.name));

      return json({
        ok: true,
        widgets,
        guilds,
        widgetDefault: bundle.widgetDefault,
        widgetTemplates: bundle.widgetTemplates,
        configVersion: bundle.version,
      });
    }

    if (method === "POST" && url.pathname === "/api/admin/widgets/deploy") {
      let body: any = {};
      try {
        body = await request.json();
      } catch {
        return json({ error: "Invalid JSON payload." }, 400);
      }
      const guildId = String(body?.guildId || "").trim();
      const channelId = String(body?.channelId || "").trim();
      const templateId = typeof body?.templateId === "string" ? body.templateId.trim() : undefined;
      if (!/^\d{17,20}$/.test(guildId) || !/^\d{17,20}$/.test(channelId)) {
        return json({ error: "Valid Discord server ID and channel ID are required." }, 400);
      }

      if (env.DISCORD_BOT_TOKEN) {
        const perm = await validateBotChannelPermissions(env.DISCORD_BOT_TOKEN, guildId, channelId, {
          requireView: true,
          requireSend: true,
          requireEmbed: true,
          botUserId: env.DISCORD_APPLICATION_ID || env.DISCORD_CLIENT_ID,
        });
        if (!perm.valid) {
          return json(
            {
              ok: false,
              error: perm.remediation || perm.error || "Bot lacks required permissions in that channel.",
              missingPermissions: perm.missingPermissions,
              remediation: perm.remediation || perm.error,
            },
            perm.httpStatus === 502 || perm.httpStatus === 503 ? 502 : 400
          );
        }
      }

      const res = await deployStatusWidgetToChannel(env, guildId, channelId, resolvePublicOrigin(env, origin), {
        deployedBy: user.id,
        deployedByUsername: user.username,
        templateId,
      });
      if (!res.ok) {
        return json({ ok: false, error: res.error || "Failed to deploy widget." }, 502);
      }
      return json({
        ok: true,
        widget: res.widget,
        messageId: res.messageId,
        jumpUrl: `https://discord.com/channels/${guildId}/${channelId}/${res.messageId}`,
      });
    }

    if (method === "POST" && url.pathname === "/api/admin/widgets/refresh") {
      let body: any = {};
      try {
        body = await request.json();
      } catch {
        body = {};
      }
      const result = await refreshAllWidgets(env, resolvePublicOrigin(env, origin), {
        force: body?.force !== false,
        widgetIds: Array.isArray(body?.widgetIds) ? body.widgetIds.map(String) : undefined,
        trigger: "admin-bulk",
      });
      return json({
        ok: true,
        ...result,
        refreshedAt: Date.now(),
      });
    }

    const singleWidgetRefreshMatch = url.pathname.match(/^\/api\/admin\/widgets\/([^/]+)\/refresh$/);
    if (singleWidgetRefreshMatch && method === "POST") {
      const widgetId = decodeURIComponent(singleWidgetRefreshMatch[1]);
      const res = await refreshWidgetById(env, widgetId, resolvePublicOrigin(env, origin), {
        force: true,
        trigger: "admin-single",
      });
      if (!res.ok) {
        return json({ ok: false, error: res.error || "Failed to refresh widget.", widget: res.widget }, 502);
      }
      return json({ ...res, ok: true, refreshedAt: Date.now() });
    }

    const singleWidgetMoveMatch = url.pathname.match(/^\/api\/admin\/widgets\/([^/]+)\/move$/);
    if (singleWidgetMoveMatch && method === "POST") {
      const widgetId = decodeURIComponent(singleWidgetMoveMatch[1]);
      let body: any = {};
      try {
        body = await request.json();
      } catch {
        return json({ error: "Invalid JSON payload." }, 400);
      }
      const targetChannelId = String(body?.channelId || "").trim();
      if (!/^\d{17,20}$/.test(targetChannelId)) {
        return json({ error: "Valid target channel ID is required." }, 400);
      }
      const existing = await getWidgetDeploymentById(env, widgetId);
      if (!existing) return json({ error: "Widget deployment not found." }, 404);

      if (env.DISCORD_BOT_TOKEN) {
        const perm = await validateBotChannelPermissions(
          env.DISCORD_BOT_TOKEN,
          existing.guildId,
          targetChannelId,
          {
            requireView: true,
            requireSend: true,
            requireEmbed: true,
            botUserId: env.DISCORD_APPLICATION_ID || env.DISCORD_CLIENT_ID,
          }
        );
        if (!perm.valid) {
          return json(
            {
              ok: false,
              error: perm.remediation || perm.error || "Bot lacks required permissions in destination channel.",
              missingPermissions: perm.missingPermissions,
              remediation: perm.remediation || perm.error,
            },
            perm.httpStatus === 502 || perm.httpStatus === 503 ? 502 : 400
          );
        }
      }

      const deployRes = await deployStatusWidgetToChannel(
        env,
        existing.guildId,
        targetChannelId,
        resolvePublicOrigin(env, origin),
        {
          deployedBy: user.id,
          deployedByUsername: user.username,
          templateId: existing.templateId,
          customTemplate: existing.customTemplate ?? null,
        }
      );
      if (!deployRes.ok) {
        return json({ ok: false, error: deployRes.error || "Failed to post widget in new channel." }, 502);
      }

      if (existing.channelId !== targetChannelId && existing.messageId && env.DISCORD_BOT_TOKEN) {
        await fetchDiscordWithRetry(
          `https://discord.com/api/v10/channels/${existing.channelId}/messages/${existing.messageId}`,
          {
            method: "DELETE",
            headers: { Authorization: `Bot ${env.DISCORD_BOT_TOKEN}` },
          }
        ).catch(() => null);
        await deleteWidgetDeploymentById(env, widgetId);
      }

      return json({
        ok: true,
        widget: deployRes.widget,
        jumpUrl: `https://discord.com/channels/${existing.guildId}/${targetChannelId}/${deployRes.messageId}`,
      });
    }

    const singleWidgetTemplateMatch = url.pathname.match(/^\/api\/admin\/widgets\/([^/]+)\/template$/);
    if (singleWidgetTemplateMatch && method === "PUT") {
      const widgetId = decodeURIComponent(singleWidgetTemplateMatch[1]);
      const existing = await getWidgetDeploymentById(env, widgetId);
      if (!existing) return json({ error: "Widget deployment not found." }, 404);

      let body: any = {};
      try {
        body = await request.json();
      } catch {
        return json({ error: "Invalid JSON payload." }, 400);
      }

      const updated = await setWidgetDeployment(env, {
        ...existing,
        templateId: typeof body?.templateId === "string" ? body.templateId.trim() : undefined,
        customTemplate: body?.customTemplate || null,
      });
      const refreshRes = await refreshWidgetById(env, updated.id, resolvePublicOrigin(env, origin), {
        force: true,
        trigger: "template-assign",
      });
      return json({
        ok: refreshRes.ok,
        widget: refreshRes.widget || updated,
        error: refreshRes.error || null,
      });
    }

    const deleteWidgetMatch = url.pathname.match(/^\/api\/admin\/widgets\/([^/]+)$/);
    if (deleteWidgetMatch && method === "DELETE") {
      const widgetKey = decodeURIComponent(deleteWidgetMatch[1]);
      const byId = await getWidgetDeploymentById(env, widgetKey);
      if (byId) {
        if (byId.channelId && byId.messageId && env.DISCORD_BOT_TOKEN) {
          await fetchDiscordWithRetry(
            `https://discord.com/api/v10/channels/${byId.channelId}/messages/${byId.messageId}`,
            {
              method: "DELETE",
              headers: { Authorization: `Bot ${env.DISCORD_BOT_TOKEN}` },
            }
          ).catch(() => null);
        }
        await deleteWidgetDeploymentById(env, byId.id);
        return json({ ok: true, id: byId.id, guildId: byId.guildId });
      }
      const existingWidget = await getWidgetDeployment(env, widgetKey);
      if (existingWidget?.channelId && existingWidget?.messageId && env.DISCORD_BOT_TOKEN) {
        await fetchDiscordWithRetry(
          `https://discord.com/api/v10/channels/${existingWidget.channelId}/messages/${existingWidget.messageId}`,
          {
            method: "DELETE",
            headers: { Authorization: `Bot ${env.DISCORD_BOT_TOKEN}` },
          }
        ).catch(() => null);
      }
      await deleteWidgetDeployment(env, widgetKey);
      return json({ ok: true, guildId: widgetKey });
    }

    // 15. R2 Media Asset Manager & Placement Modifier (/admin/images)
    const allowedMediaTypes = new Set([
      "image/png",
      "image/jpeg",
      "image/jpg",
      "image/webp",
      "image/gif",
      "image/avif",
    ]);

    const buildListingImageState = async (listingId: string) => {
      const r2 = env.MEDIA_BUCKET as R2Bucket | undefined;
      const kv = env.DISCORD_BOT as KVNamespace | undefined;
      const snapshot = await getCatalogSnapshot(env);
      const record = snapshot.records.find((r) => r.id === listingId);
      if (!record) return null;

      const baseOrigin = resolvePublicOrigin(env, origin) || origin;
      const storedUrls: string[] = Array.isArray(record.payload?.images) ? record.payload.images : [];
      const slots: Array<{
        index: number;
        exists: boolean;
        storage: "r2" | "kv" | "external" | "empty";
        size: number;
        contentType: string;
        etag: string | null;
        url: string | null;
        sourceUrl: string | null;
      }> = [];

      for (let idx = 0; idx < 10; idx++) {
        const key = `media:${listingId}:${idx}`;
        const r2Head = r2 ? await r2.head(key) : null;
        if (r2Head) {
          slots.push({
            index: idx,
            exists: true,
            storage: "r2",
            size: r2Head.size,
            contentType: r2Head.httpMetadata?.contentType || "image/webp",
            etag: r2Head.httpEtag || null,
            url: `${baseOrigin}/media/listings/${listingId}/${idx}`,
            sourceUrl: storedUrls[idx] || null,
          });
          continue;
        }
        const kvEntry = kv ? await kv.getWithMetadata<{ contentType?: string }>(key, "arrayBuffer") : null;
        if (kvEntry?.value) {
          slots.push({
            index: idx,
            exists: true,
            storage: "kv",
            size: kvEntry.value.byteLength,
            contentType: kvEntry.metadata?.contentType || "image/webp",
            etag: `kv-${listingId}-${idx}-${kvEntry.value.byteLength}`,
            url: `${baseOrigin}/media/listings/${listingId}/${idx}`,
            sourceUrl: storedUrls[idx] || null,
          });
          continue;
        }
        const rawUrl = storedUrls[idx];
        const isExternal =
          typeof rawUrl === "string" &&
          /^https?:\/\//i.test(rawUrl) &&
          !rawUrl.includes(`/media/listings/${listingId}/`);
        slots.push({
          index: idx,
          exists: isExternal,
          storage: isExternal ? "external" : "empty",
          size: 0,
          contentType: "",
          etag: null,
          url: isExternal ? rawUrl : null,
          sourceUrl: rawUrl || null,
        });
      }

      const [choice, automaticSlot, rules] = await Promise.all([
        readWidgetArtworkChoice(env, listingId), readAutomaticWidgetSlot(env, listingId), readWidgetArtworkRules(env),
      ]);
      const matchingSlot = choice ? slots.find(slot => slot.etag?.replaceAll(String.fromCharCode(34), "") === choice.sourceETag)?.index : undefined;
      const automatic = automaticSlot ?? 3;
      const widgetSourceSlot = choice ? matchingSlot ?? null : slots[automatic]?.exists ? automatic : slots[0]?.exists ? 0 : null;
      return {
        widgetSourceSlot, widgetArtworkCustom: Boolean(choice), defaultWidgetSlot: rules.at(-1)?.slot ?? null,
        listingId,
        listingName: record.payload?.name || `Limited Vehicle #${listingId}`,
        isAvailable: record.isAvailable,
        slots,
        payloadUrls: storedUrls,
        r2Bound: Boolean(r2),
      };
    };

    const syncRecordUrlsFromStorage = async (listingId: string, deletedIndex?: number) => {
      const r2 = env.MEDIA_BUCKET as R2Bucket | undefined;
      const kv = env.DISCORD_BOT as KVNamespace | undefined;
      const baseOrigin = resolvePublicOrigin(env, origin) || origin;
      const snapshot = await getCatalogSnapshot(env);
      const record = snapshot.records.find((r) => r.id === listingId);
      const existingUrls: string[] = Array.isArray(record?.payload?.images) ? record.payload.images : [];
      const urls: string[] = [];

      for (let idx = 0; idx < 10; idx++) {
        const key = `media:${listingId}:${idx}`;
        const hasR2 = r2 ? Boolean(await r2.head(key)) : false;
        const hasKv = !hasR2 && kv ? Boolean(await kv.get(key, "arrayBuffer")) : false;
        if (hasR2 || hasKv) {
          urls.push(`${baseOrigin}/media/listings/${listingId}/${idx}`);
        } else if (
          deletedIndex !== idx &&
          typeof existingUrls[idx] === "string" &&
          /^https?:\/\//i.test(existingUrls[idx]) &&
          !existingUrls[idx].includes(`/media/listings/${listingId}/`)
        ) {
          urls.push(existingUrls[idx]);
        }
      }

      await updateListingImages(env, listingId, urls);
      await purgeListingMediaEdgeCaches(listingId, baseOrigin);
      await purgePublicEdgeCaches(baseOrigin);
      await refreshAllWidgets(env, baseOrigin, {
        trigger: "image-update",
        catalogChanged: true,
      });
      return urls;
    };

    if (method === "GET" && url.pathname === "/api/admin/widgets/generated-banner") {
      return json({ url: await generatedBannerUrl(env, resolvePublicOrigin(env, origin) || origin) ?? null });
    }
    if (method === "GET" && url.pathname === "/api/admin/widgets/artwork-preview") {
      const ids = [...new Set((url.searchParams.get("ids") || "").split(","))];
      const slot = Math.max(0, Math.min(9, Math.trunc(Number(url.searchParams.get("slot") ?? 3)) || 0));
      if (ids.length > 3 || ids.some(id => !/^\d{1,20}$/.test(id))) return json({ error: "Choose up to three listings." }, 400);
      const records = (await Promise.all(ids.map(id => getListingRecordById(env, id)))).flatMap(record => record ? [{
        id: record.id, firstSeenAt: record.firstSeenAt, isAvailable: record.isAvailable, payload: record.payload || {},
      }] : []);
      const artwork = await widgetCompositeUrl(env, records, { ...DEFAULT_WIDGET_TEMPLATE, galleryMode: "widget_slot", featuredImageSlot: slot }, resolvePublicOrigin(env, origin) || origin);
      return json({ url: artwork ?? null });
    }

    const widgetPreviewMatch = url.pathname.match(/^\/api\/admin\/listings\/(\d{1,20})\/images\/widget-preview$/);
    if (method === "GET" && widgetPreviewMatch) {
      const listing = await getListingRecordById(env, widgetPreviewMatch[1]);
      if (!listing) return json({ error: "Listing not found." }, 404);
      return json({ url: await singleSoldOutArtworkUrl(env, listing.id, listing.payload?.images ?? [], 3, resolvePublicOrigin(env, origin) || origin) ?? null });
    }

    const imagesListMatch = url.pathname.match(/^\/api\/admin\/listings\/(\d+)\/images$/);
    if (imagesListMatch && method === "GET") {
      const state = await buildListingImageState(imagesListMatch[1]);
      if (!state) return json({ error: "Listing not found." }, 404);
      return json({ ok: true, ...state });
    }

    if (url.pathname === "/api/admin/listing-artwork/default" && method === "PUT") {
      const body = await request.json().catch(() => null) as { slot?: number } | null;
      const slot = body?.slot;
      if (typeof slot !== "number" || !Number.isInteger(slot) || slot < 0 || slot > 9) return json({ error: "Choose a slot from 0 to 9." }, 400);
      if (!env.MEDIA_BUCKET) return json({ error: "Media storage is not configured." }, 503);
      await saveWidgetArtworkDefault(env, slot);
      return json({ ok: true, defaultWidgetSlot: slot });
    }

    const imagesWidgetMatch = url.pathname.match(/^\/api\/admin\/listings\/(\d{1,20})\/images\/widget$/);
    if (imagesWidgetMatch && method === "PUT") {
      const listingId = imagesWidgetMatch[1];
      const record = await getListingRecordById(env, listingId);
      if (!record) return json({ error: "Listing not found." }, 404);
      const body = await request.json().catch(() => null) as { slot?: number } | null;
      const slot = body?.slot;
      if (typeof slot !== "number" || !Number.isInteger(slot) || slot < 0 || slot > 9) return json({ error: "Choose a slot from 0 to 9." }, 400);
      if (!env.MEDIA_BUCKET) return json({ error: "Media storage is not configured." }, 503);
      try {
        await saveWidgetArtworkChoice(env, listingId, slot, decodeListingImage);
      } catch {
        return json({ error: "Choose an archived JPEG, PNG, or WebP image no larger than 8 MB." }, 422);
      }
      const refresh = await refreshAllWidgets(env, resolvePublicOrigin(env, origin) || origin, { trigger: "image-update", artworkListingId: listingId }).catch(() => ({ refreshed: 0, failed: 1 }));
      let announcements = 0;
      let failures = refresh.failed;
      if (!record.isAvailable) {
        const guilds = await getAllGuildIds(env).catch(() => { failures++; return []; });
        for (const guildId of guilds) {
          const result = await retryTrackedSoldOutEdit(env, listingId, guildId, "manual", true).catch(() => ({ status: 502 }));
          if (result.status === 200) announcements++;
          else if (result.status !== 404) failures++;
        }
      }
      const eventSync = await runServerAutomations(env, await getCatalogSnapshot(env), undefined, listingId).catch(() => ({ updated: 0, failed: 1 }));
      const bannerSync = env.RELEASE_QUEUE ? await releaseQueueRequest<{ queued: boolean }>(env, "/bot-banner/artwork", { listingId }).catch(() => { failures++; return null; }) : null;
      const state = await buildListingImageState(listingId);
      return json({ ok: true, ...state, artworkSync: { widgets: refresh.refreshed, announcements, events: eventSync?.updated ?? 0, bannerQueued: bannerSync?.queued ?? false, failures: failures + (eventSync?.failed ?? 0) } });
    }

    const imagesReorderMatch = url.pathname.match(/^\/api\/admin\/listings\/(\d+)\/images\/reorder$/);
    if (imagesReorderMatch && method === "PUT") {
      const listingId = imagesReorderMatch[1];
      const r2 = env.MEDIA_BUCKET as R2Bucket | undefined;
      const kv = env.DISCORD_BOT as KVNamespace | undefined;
      if (!r2) return json({ error: "R2 media storage is not configured." }, 503);
      const snapshot = await getCatalogSnapshot(env);
      const record = snapshot.records.find((r) => r.id === listingId);
      if (!record) return json({ error: "Listing not found." }, 404);

      let body: any = {};
      try {
        body = await request.json();
      } catch {
        return json({ error: "Invalid JSON payload." }, 400);
      }

      // Read all existing blobs (R2 first, fallback KV, fallback external fetch)
      const blobMap = new Map<number, { data: ArrayBuffer; contentType: string }>();
      const storedUrls: string[] = Array.isArray(record.payload?.images) ? record.payload.images : [];
      for (let idx = 0; idx < 10; idx++) {
        const key = `media:${listingId}:${idx}`;
        if (r2) {
          const obj = await r2.get(key);
          if (obj) {
            blobMap.set(idx, {
              data: await obj.arrayBuffer(),
              contentType: obj.httpMetadata?.contentType || "image/webp",
            });
            continue;
          }
        }
        if (kv) {
          const kvObj = await kv.getWithMetadata<{ contentType?: string }>(key, "arrayBuffer");
          if (kvObj?.value) {
            blobMap.set(idx, {
              data: kvObj.value,
              contentType: kvObj.metadata?.contentType || "image/webp",
            });
            continue;
          }
        }
        const candidateUrl = storedUrls[idx];
        if (
          typeof candidateUrl === "string" &&
          /^https?:\/\//i.test(candidateUrl) &&
          !candidateUrl.includes(`/media/listings/${listingId}/`)
        ) {
          try {
            const res = await fetch(candidateUrl);
            if (res.ok) {
              blobMap.set(idx, {
                data: await res.arrayBuffer(),
                contentType: res.headers.get("content-type") || "image/webp",
              });
            }
          } catch {
            // Skip unreachable external image
          }
        }
      }

      // Compute slot permutation 0..9 -> oldSlot
      const targetMapping: number[] = Array.from({ length: 10 }, (_, i) => i);
      if (Array.isArray(body?.order) && body.order.length > 0) {
        const seen = new Set<number>();
        const cleaned = body.order
          .map((n: unknown) => Number(n))
          .filter((n: number) => Number.isInteger(n) && n >= 0 && n < 10 && !seen.has(n) && (seen.add(n), true));
        for (let i = 0; i < 10; i++) {
          if (!seen.has(i)) cleaned.push(i);
        }
        for (let i = 0; i < 10; i++) targetMapping[i] = cleaned[i];
      } else if (
        Number.isInteger(Number(body?.fromIndex)) &&
        Number.isInteger(Number(body?.toIndex))
      ) {
        const from = Number(body.fromIndex);
        const to = Number(body.toIndex);
        if (from < 0 || from > 9 || to < 0 || to > 9) {
          return json({ error: "Slot indices must be between 0 and 9." }, 400);
        }
        if (body?.mode === "move") {
          const seq = Array.from({ length: 10 }, (_, i) => i);
          const [moved] = seq.splice(from, 1);
          seq.splice(to, 0, moved);
          for (let i = 0; i < 10; i++) targetMapping[i] = seq[i];
        } else {
          targetMapping[from] = to;
          targetMapping[to] = from;
        }
      } else {
        return json({ error: "Provide either { order } or { fromIndex, toIndex }." }, 400);
      }

      for (let newIdx = 0; newIdx < 10; newIdx++) {
        const oldIdx = targetMapping[newIdx];
        const key = `media:${listingId}:${newIdx}`;
        const blob = blobMap.get(oldIdx);
        if (blob) {
          await r2.put(key, blob.data, { httpMetadata: { contentType: blob.contentType } });
        } else {
          await r2.delete(key).catch(() => null);
          if (kv) await kv.delete(key).catch(() => null);
        }
        await r2.delete(listingCoverKey(listingId, newIdx)).catch(() => null);
      }

      await syncRecordUrlsFromStorage(listingId);
      const nextState = await buildListingImageState(listingId);
      return json({ ok: true, ...nextState });
    }

    const imageSlotMatch = url.pathname.match(/^\/api\/admin\/listings\/(\d+)\/images\/(\d+)$/);
    if (imageSlotMatch && method === "POST") {
      const listingId = imageSlotMatch[1];
      const slotIndex = Number(imageSlotMatch[2]);
      if (!Number.isInteger(slotIndex) || slotIndex < 0 || slotIndex > 9) {
        return json({ error: "Image slot index must be between 0 and 9." }, 400);
      }

      const r2 = env.MEDIA_BUCKET as R2Bucket | undefined;
      const kv = env.DISCORD_BOT as KVNamespace | undefined;
      if (!r2) return json({ error: "R2 media storage is not configured." }, 503);
      const reqContentType = request.headers.get("content-type") || "";
      let fileBytes: ArrayBuffer | null = null;
      let mimeType = "image/webp";

      if (reqContentType.includes("multipart/form-data")) {
        const formData = await request.formData();
        const file = formData.get("file");
        if (!file || typeof file === "string") {
          return json({ error: "Missing uploaded file field ('file')." }, 400);
        }
        mimeType = file.type || "image/webp";
        fileBytes = await file.arrayBuffer();
      } else {
        mimeType = reqContentType.split(";")[0].trim() || "image/webp";
        fileBytes = await request.arrayBuffer();
      }

      if (!fileBytes || fileBytes.byteLength === 0) {
        return json({ error: "Uploaded image file is empty." }, 400);
      }
      if (fileBytes.byteLength > 25 * 1024 * 1024) {
        return json({ error: "Image file exceeds the 25 MB upload limit." }, 413);
      }
      if (!allowedMediaTypes.has(mimeType.toLowerCase())) {
        return json({ error: `Unsupported image content type: ${mimeType}` }, 400);
      }

      const key = `media:${listingId}:${slotIndex}`;
      await r2.put(key, fileBytes, { httpMetadata: { contentType: mimeType } });
      await r2.delete(listingCoverKey(listingId, slotIndex)).catch(() => null);
      if (kv) await kv.delete(key).catch(() => null);

      await syncRecordUrlsFromStorage(listingId);
      const nextState = await buildListingImageState(listingId);
      return json({ ok: true, ...nextState });
    }

    if (imageSlotMatch && method === "DELETE") {
      const listingId = imageSlotMatch[1];
      const slotIndex = Number(imageSlotMatch[2]);
      if (!Number.isInteger(slotIndex) || slotIndex < 0 || slotIndex > 9) {
        return json({ error: "Image slot index must be between 0 and 9." }, 400);
      }

      const r2 = env.MEDIA_BUCKET as R2Bucket | undefined;
      const kv = env.DISCORD_BOT as KVNamespace | undefined;
      const key = `media:${listingId}:${slotIndex}`;
      if (r2) await r2.delete(key).catch(() => null);
      if (r2) await r2.delete(listingCoverKey(listingId, slotIndex)).catch(() => null);
      if (kv) await kv.delete(key).catch(() => null);

      await syncRecordUrlsFromStorage(listingId, slotIndex);
      const nextState = await buildListingImageState(listingId);
      return json({ ok: true, ...nextState });
    }

    // 16. Bot Control Center (Inspect Bot, Slash Command Sync, Availability Diagnostics, Guild Cache & Widget Refresh)
    if (method === "GET" && url.pathname === "/api/admin/bot/presence") {
      const db = getD1Database(env);
      if (!db) return json({ error: "The D1 database binding (DB) is not configured." }, 503);
      const [settings, storedWebhookState, snapshot, savedMonitoring, release] = await Promise.all([
        readPresenceSettings(db),
        getMonitorStateValue<unknown>(db, RICH_PRESENCE_WEBHOOK_KEY),
        getPresenceSnapshot(env, resolvePublicOrigin(env, origin)),
        readSavedStoreMonitoring(env),
        readReleaseQueueStatus(env),
      ]);
      const webhookState = normalizeRichPresenceWebhookState(storedWebhookState);
      let serviceStatus: RichPresenceGatewayStatus | null = null;
      let gatewayError: string | null = null;
      let gatewayResponse: Response | null = null;
      try {
        gatewayResponse = await requestRichPresenceGateway(env, "status");
      } catch {
        gatewayError = "Could not reach the Rich Presence Durable Object.";
      }
      if (gatewayResponse?.ok) {
        try {
          serviceStatus = (await gatewayResponse.json()) as RichPresenceGatewayStatus;
        } catch {
          gatewayError = "Could not read the Durable Object Gateway status.";
        }
      } else if (gatewayResponse) {
        gatewayError = "The Durable Object Gateway returned an error.";
      } else if (!gatewayError) {
        gatewayError = "The Rich Presence Durable Object binding is not configured.";
      }
      const profilePaused = isDiscordProfileActivityPaused(env.DISCORD_PROFILE_ACTIVITY_PAUSED);
      const now = Date.now();
      const lastHeartbeatAt = serviceStatus?.lastHeartbeatAt;
      const serviceOnline =
        typeof lastHeartbeatAt === "number" &&
        now - lastHeartbeatAt < RICH_PRESENCE_SERVICE_STALE_MS;
      const queueTiming = release?.ready ? release.timing : null;
      const timing = queueTiming && (queueTiming.lastCheckedAt ?? 0) >= (snapshot.lastCheckedAt ?? 0)
        ? queueTiming : snapshot.storeCheckTiming;
      const unavailable = !queueTiming && isAwaitingStoreVerification(timing, savedMonitoring?.unavailableSince);
      return json({
        ok: true,
        ...settings,
        snapshot: {
          ...snapshot,
          ...timing,
          monitoringUnavailable: unavailable,
          historyPending: release?.historyPending ?? false,
          release: release?.release,
          storeMonitoringState: getStoreMonitoringHealth(timing, now, unavailable).state,
        },
        service: {
          profilePaused,
          online: profilePaused ? serviceStatus !== null : serviceOnline,
          connected: serviceOnline && serviceStatus?.connected === true,
          lastHeartbeatAt: serviceStatus?.lastHeartbeatAt ?? null,
          activity: serviceStatus?.activity ?? null,
          phase: serviceStatus?.phase ?? null,
          error: serviceStatus?.error ?? gatewayError,
          webhookConfigured: (profilePaused || serviceOnline) && serviceStatus?.webhookConfigured === true,
        },
        webhookCard: {
          exists: Boolean(webhookState.messageId),
          pending: Boolean(
            webhookState.requestId &&
              webhookState.requestId !== webhookState.processedRequestId
          ),
          error: webhookState.error,
        },
      });
    }

    if (method === "PUT" && url.pathname === "/api/admin/bot/presence") {
      let body: unknown;
      try {
        body = await request.json();
      } catch {
        return json({ error: "Invalid JSON presence configuration." }, 400);
      }
      const errors = validateRichPresenceConfig(body);
      if (errors.length) return json({ error: errors[0], errors }, 400);
      const db = getD1Database(env);
      if (!db) return json({ error: "The D1 database binding (DB) is not configured." }, 503);
      const current = await readPresenceSettings(db);
      const revision = (body as { revision?: unknown }).revision;
      if (revision !== undefined && revision !== current.revision) {
        return json({ error: "Activity settings changed in another session. Reload the saved settings before editing." }, 409);
      }
      const config = normalizeRichPresenceConfig({
        phaseLayouts: current.config.phaseLayouts,
        phaseOrder: current.config.phaseOrder,
        releaseDisplayMinutes: current.config.releaseDisplayMinutes,
        activitySettingsLocked: current.config.activitySettingsLocked,
        ...(body as Record<string, unknown>),
      });
      if (current.config.activitySettingsLocked && (!config.activitySettingsLocked ||
        JSON.stringify(presenceActivitySettings(config)) !== JSON.stringify(presenceActivitySettings(current.config)))) {
        return json({ error: "Activity settings are locked. Unlock them before making changes." }, 409);
      }
      const savedAt = await savePresenceSettings(db, config, current.revision);
      if (savedAt === null) return json({ error: "Presence settings changed while saving. Reload the saved settings and try again." }, 409);
      let warning: string | null = null;
      try {
        const syncResponse = await requestRichPresenceGateway(env, "sync");
        if (!syncResponse?.ok) {
          warning = "Settings were saved, but the Gateway did not respond to an immediate sync.";
        }
      } catch {
        warning = "Settings were saved, but the Gateway could not be reached for an immediate sync.";
      }
      return json({ ok: true, config, revision: savedAt, savedAt, warning });
    }

    if (method === "POST" && url.pathname === "/api/admin/bot/presence/unlock") {
      const db = getD1Database(env);
      if (!db) return json({ error: "The D1 database binding (DB) is not configured." }, 503);
      const current = await readPresenceSettings(db);
      if (!current.config.activitySettingsLocked) return json({ ok: true, ...current });
      const config = { ...current.config, activitySettingsLocked: false };
      const revision = await savePresenceSettings(db, config, current.revision);
      if (revision === null) return json({ error: "Presence settings changed while unlocking. Reload them and try again." }, 409);
      return json({ ok: true, config, revision });
    }

    if (method === "POST" && url.pathname === "/api/admin/bot/presence/webhook-card") {
      let body: any = {};
      try {
        body = await request.json();
      } catch {
        return json({ error: "Invalid webhook card action." }, 400);
      }
      const action = body?.action;
      if (action !== "sync" && action !== "delete") {
        return json({ error: "Choose a valid webhook card action." }, 400);
      }
      const db = getD1Database(env);
      if (!db) return json({ error: "The D1 database binding (DB) is not configured." }, 503);
      const [storedConfig, storedWebhookState] = await Promise.all([
        getMonitorStateValue<unknown>(db, RICH_PRESENCE_CONFIG_KEY),
        getMonitorStateValue<unknown>(db, RICH_PRESENCE_WEBHOOK_KEY),
      ]);
      const config = normalizeRichPresenceConfig(storedConfig ?? DEFAULT_RICH_PRESENCE_CONFIG);
      const webhookState = normalizeRichPresenceWebhookState(storedWebhookState);
      let gatewayResponse: Response | null;
      try {
        gatewayResponse = await requestRichPresenceGateway(env, "status");
      } catch {
        return json({ error: "Could not reach the Rich Presence Durable Object." }, 503);
      }
      if (!gatewayResponse?.ok) {
        return json({ error: "The Rich Presence Durable Object is unavailable." }, 503);
      }
      const serviceStatus = (await gatewayResponse.json()) as RichPresenceGatewayStatus;
      const now = Date.now();
      const lastHeartbeatAt = serviceStatus.lastHeartbeatAt;
      const serviceOnline =
        typeof lastHeartbeatAt === "number" &&
        now - lastHeartbeatAt < RICH_PRESENCE_SERVICE_STALE_MS;
      if (!serviceOnline && !isDiscordProfileActivityPaused(env.DISCORD_PROFILE_ACTIVITY_PAUSED)) {
        return json({ error: "The Rich Presence Gateway is not connected." }, 503);
      }
      if (!serviceStatus?.webhookConfigured) {
        return json({ error: "The optional status-card webhook is not configured." }, 503);
      }
      if (action === "sync" && !config.webhookCardEnabled) {
        return json({ error: "Enable the webhook status card and save it before publishing." }, 400);
      }
      if (action === "delete" && !webhookState.messageId) {
        return json({ error: "There is no published webhook status card to remove." }, 404);
      }

      const requestId = crypto.randomUUID();
      await setMonitorStateValue(
        db,
        RICH_PRESENCE_WEBHOOK_KEY,
        {
          ...webhookState,
          requestId,
          action,
          requestedAt: now,
          error: null,
        },
        now
      );
      let warning: string | null = null;
      try {
        const syncResponse = await requestRichPresenceGateway(env, "sync");
        if (!syncResponse?.ok) {
          warning = "The card action is queued and will retry on the next Gateway sync.";
        }
      } catch {
        warning = "The card action is queued, but the Gateway could not be woken immediately.";
      }
      return json({ ok: true, requestId, action, queuedAt: now, warning }, 202);
    }

    const buildBotStatePayload = async (forceRefreshGuilds = false, checkAvailability = true) => {
      const [identity, syncMeta, botGuilds, allWidgets, monitorStatus, botHealth] =
        await Promise.all([
          fetchBotApplicationInfo(env),
          getBotCommandSyncMeta(env),
          env.DISCORD_BOT_TOKEN ? getBotGuilds(env, forceRefreshGuilds) : Promise.resolve([]),
          getAllWidgetDeployments(env),
          getMonitorStatus(env),
          checkBotHealthSnapshot(env, forceRefreshGuilds),
        ]);

      const liveCommandsRes = await fetchLiveDiscordCommands(env, undefined, identity.appId);
      const comparison = compareDiscordCommands(liveCommandsRes.commands);
      const availability =
        checkAvailability && env.DISCORD_BOT_TOKEN
          ? await inspectGuildCommandAvailability(
              env,
              botGuilds.map((g) => ({ id: g.id, name: g.name })),
              liveCommandsRes.commands,
              identity.appId
            )
          : null;

      const publicOrigin = resolvePublicOrigin(env, origin);
      const interactionsUrl = `${publicOrigin}/interactions`;
      const botTokenConfigured = Boolean(env.DISCORD_BOT_TOKEN);
      const publicKeyConfigured = Boolean(env.DISCORD_PUBLIC_KEY);
      const kvBound = Boolean(env.DISCORD_BOT);
      const d1Bound = Boolean(getD1Database(env));

      const readinessChecks = buildBotReadinessChecks({
        identity,
        comparisons: comparison.comparisons,
        availability,
        expectedInteractionsUrl: interactionsUrl,
        botTokenConfigured,
        publicKeyConfigured,
        d1Bound,
      });

      return {
        ok: true,
        botStatus: getBotStatus(env, monitorStatus, botHealth),
        botHealth,
        identity,
        liveCommandsOk: liveCommandsRes.ok,
        liveCommandsError: liveCommandsRes.error || null,
        totalLocalCommands: COMMANDS.length,
        totalRemoteCommands: liveCommandsRes.commands.length,
        ...comparison,
        syncMeta,
        availability,
        readinessChecks,
        guilds: botGuilds.map((g) => ({
          id: g.id,
          name: g.name,
          inviteUrl: buildGuildInstallUrl(identity.appId, g.id),
        })),
        environment: {
          botTokenConfigured,
          publicKeyConfigured,
          clientSecretConfigured: Boolean(env.DISCORD_CLIENT_SECRET),
          kvBound,
          d1Bound,
          r2Bound: Boolean(env.MEDIA_BUCKET),
          publicOrigin,
          interactionsUrl,
        },
        counts: {
          connectedServers: botGuilds.length,
          deployedWidgets: allWidgets.length,
        },
      };
    };

    if (method === "GET" && url.pathname === "/api/admin/bot") {
      const checkAvailability = url.searchParams.get("checkAvailability") !== "0";
      const payload = await buildBotStatePayload(false, checkAvailability);
      return json(payload);
    }

    if (method === "POST" && url.pathname === "/api/admin/bot/verify-availability") {
      const payload = await buildBotStatePayload(true, true);
      return json(payload);
    }

    if (method === "POST" && url.pathname === "/api/admin/bot/guild-commands") {
      let body: any = {};
      try {
        body = await request.json();
      } catch {
        return json({ error: "Invalid JSON payload." }, 400);
      }
      const action =
        body?.action === "clear-all"
          ? "clear-all"
          : body?.action === "clear"
            ? "clear"
            : "sync";

      if (action === "clear-all") {
        const botGuilds = env.DISCORD_BOT_TOKEN ? await getBotGuilds(env, false) : [];
        const clearRes = await clearAllGuildCommands(
          env,
          botGuilds.map((g) => g.id)
        );
        const botState = await buildBotStatePayload(false, true);
        return json({
          ok: clearRes.failedCount === 0,
          action: "clear-all",
          clearedCount: clearRes.clearedCount,
          failedCount: clearRes.failedCount,
          errors: clearRes.errors,
          botState,
        });
      }

      const guildId = String(body?.guildId || "").trim();
      if (!/^\d{17,20}$/.test(guildId)) {
        return json({ error: "Valid Discord guildId is required." }, 400);
      }
      if (action === "clear") {
        const res = await clearGuildCommands(env, guildId);
        if (!res.ok) return json({ ok: false, error: res.error || "Failed to clear guild commands." }, 502);
        const botState = await buildBotStatePayload(false, true);
        return json({ ok: true, action: "clear", guildId, botState });
      }
      const syncRes = await syncDiscordCommands(env, { guildId });
      await setBotCommandSyncMeta(env, {
        syncedAt: Date.now(),
        syncedBy: user.username || user.id,
        scope: "guild",
        guildId,
        ok: syncRes.ok,
        httpStatus: syncRes.status,
        commandCount: syncRes.ok ? syncRes.commands.length : 0,
        commandNames: syncRes.ok ? syncRes.commands.map((c) => c.name) : [],
        ...(syncRes.error ? { error: syncRes.error } : {}),
      });
      if (!syncRes.ok) {
        return json({ ok: false, error: syncRes.error || "Guild command sync failed." }, 502);
      }
      const botState = await buildBotStatePayload(false, true);
      return json({
        ok: true,
        action: "sync",
        guildId,
        registeredCount: syncRes.commands.length,
        botState,
      });
    }

    if (method === "POST" && url.pathname === "/api/admin/bot/register-commands") {
      let body: any = {};
      try {
        body = await request.json();
      } catch {
        body = {};
      }
      const guildId =
        typeof body?.guildId === "string" && /^\d{17,20}$/.test(body.guildId.trim())
          ? body.guildId.trim()
          : undefined;

      const syncResult = await syncDiscordCommands(env, guildId ? { guildId } : undefined);
      const syncMeta = await setBotCommandSyncMeta(env, {
        syncedAt: Date.now(),
        syncedBy: user.username || user.id,
        scope: syncResult.scope,
        ...(syncResult.guildId ? { guildId: syncResult.guildId } : {}),
        ok: syncResult.ok,
        httpStatus: syncResult.status,
        commandCount: syncResult.ok ? syncResult.commands.length : 0,
        commandNames: syncResult.ok ? syncResult.commands.map((c) => c.name) : [],
        ...(syncResult.error ? { error: syncResult.error } : {}),
      });

      if (!syncResult.ok) {
        return json(
          {
            ok: false,
            error: syncResult.error || "Failed to register slash commands with Discord.",
            status: syncResult.status,
            syncMeta,
          },
          syncResult.status >= 400 && syncResult.status < 500 ? syncResult.status : 502
        );
      }

      const botState = await buildBotStatePayload(false, false);
      return json({
        ok: true,
        scope: syncResult.scope,
        registeredCount: syncResult.commands.length,
        syncMeta,
        botState,
      });
    }

    if (method === "POST" && url.pathname === "/api/admin/bot/refresh") {
      let body: any = {};
      try {
        body = await request.json();
      } catch {
        body = {};
      }

      const doCommands = body?.syncCommands !== false;
      const doGuilds = body?.refreshGuilds !== false;
      const doWidgets = body?.refreshWidgets !== false;
      const doCaches = body?.purgeCaches !== false;

      let commandStep: {
        ran: boolean;
        ok: boolean;
        count: number;
        error?: string;
      } = { ran: false, ok: true, count: 0 };

      if (doCommands) {
        const syncResult = await syncDiscordCommands(env);
        await setBotCommandSyncMeta(env, {
          syncedAt: Date.now(),
          syncedBy: user.username || user.id,
          scope: "global",
          ok: syncResult.ok,
          httpStatus: syncResult.status,
          commandCount: syncResult.ok ? syncResult.commands.length : 0,
          commandNames: syncResult.ok ? syncResult.commands.map((c) => c.name) : [],
          ...(syncResult.error ? { error: syncResult.error } : {}),
        });
        commandStep = {
          ran: true,
          ok: syncResult.ok,
          count: syncResult.commands.length,
          ...(syncResult.error ? { error: syncResult.error } : {}),
        };
      }

      let guildsRefreshedCount = 0;
      if (doGuilds && env.DISCORD_BOT_TOKEN) {
        await clearBotGuildsCache(env);
        const refreshed = await getBotGuilds(env, true);
        guildsRefreshedCount = refreshed.length;
      }

      let widgetResult = { refreshed: 0, skipped: 0, failed: 0 };
      if (doWidgets) {
        widgetResult = await refreshAllWidgets(env, resolvePublicOrigin(env, origin), {
          force: true,
          trigger: "bot-refresh",
        });
      }

      if (doCaches) {
        await purgePublicEdgeCaches(resolvePublicOrigin(env, origin));
      }

      await checkBotHealthSnapshot(env, true);
      const botState = await buildBotStatePayload(false, Boolean(body?.checkAvailability));
      const overallOk = commandStep.ok;

      return json(
        {
          ok: overallOk,
          refreshedAt: Date.now(),
          error: commandStep.error || null,
          steps: {
            commands: commandStep,
            guilds: { ran: doGuilds, count: guildsRefreshedCount },
            widgets: { ran: doWidgets, ...widgetResult },
            caches: { ran: doCaches },
          },
          botState,
        },
        overallOk ? 200 : 502
      );
    }
  }

  return json({ error: "Not found" }, 404);
}


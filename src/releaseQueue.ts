import { rememberDropWidgetSlots } from "./widgetArtworkSource";
import { advanceDropCycle, inferLatestCompleteSellout, type DropCycle } from "./dropCycle";
import { botBannerEnabled, initialBotBannerJob, publishBotBanner, selectBotBannerListings, type BotBannerJob, type PublishedBotBanner } from "./botBanner";
import { isMissingListingDescription } from "./shared/features";
import { getD1Database } from "./d1";
import { getGuildConfig, getListingRecordById, getTrackedListingMessage, markListingSentToGuild } from "./kv";
import { refreshPresenceAfterCheck } from "./presenceEvents";
import { getReleaseDestination, type ReleaseDestination, type ReleaseQueueStatus, type ReleaseReceipt, type QueuedPublicListing, type QueuedPublicStock, type StoreScan } from "./releaseQueueClient";
import { loadReleaseQueueBaseline, persistQueuedStoreScan, sendQueuedRelease, updateAfterQueuedStoreScan } from "./scraper";
import { SCHEDULED_CRON_INTERVAL_MS } from "./shared/appConfig";
import type { AnnouncementTemplate } from "./shared/presentation";
import type { PresenceRelease } from "./shared/richPresence";
import { findPublishedListingEmbeds, loadDiscordContinuity, readLegacyWidgetTargets, refreshContinuityEmbed, refreshContinuityWidget, refreshLegacyWidgetStock, type DiscordContinuity, type EmbedTarget } from "./releaseDiscordContinuity";
import { getStoreMonitoringHealth } from "./shared/storeMonitoring";
import { readPublishedSite } from "./publicSitePublication";

const SCAN = "scan:";
const DISPATCH = "dispatch:";
const ACCEPTED = "accepted:";
const DESTINATION = "destination:";
const SUSPENDED = "suspended:";
const READY = "ready";
const TIMING = "timing";
const PUBLIC_STOCK = "public-stock:v3";
const PRIOR_PUBLIC_STOCK = "public-stock:v2";
const PUBLIC_LIMIT = 10;
const ARTWORK_BATCH = "release-artwork:latest";
const BOT_BANNER_JOB = "bot-banner:job";
const BOT_BANNER_PUBLISHED = "bot-banner:published";
const BOT_BANNER_RETRY_MS = 120_000;
const BOT_BANNER_MAX_ATTEMPTS = 4;

function mergePublicStock(previous: QueuedPublicListing[], scan: StoreScan) {
  const listings = new Map(previous.map(listing => [listing.id, listing]));
  for (const listing of scan.result.listings) {
    if (!/^\d{1,64}$/.test(listing.id)) continue;
    const previousDescription = listings.get(listing.id)?.description;
    const description = previousDescription && !isMissingListingDescription(previousDescription) && isMissingListingDescription(listing.description)
      ? previousDescription : listing.description;
    listings.set(listing.id, {
      id: listing.id, name: listing.name.slice(0, 140), description: description.slice(0, 2500),
      images: [...new Set(listing.images.filter(url => url.length <= 2048 && /^https:\/\//i.test(url)))].slice(0, 10),
      detectedAt: listings.get(listing.id)?.detectedAt ?? scan.observedAt,
      verifiedAt: scan.observedAt,
    });
  }
  const observed = new Set(scan.result.listings.map(listing => listing.id));
  for (const id of scan.result.confirmedSoldOutIds ?? []) {
    const listing = listings.get(id);
    if (!listing || observed.has(id) || listing.soldOutAt) continue;
    listings.set(id, { ...listing, verifiedAt: scan.observedAt, soldOutAt: scan.observedAt });
  }
  const sorted = [...listings.values()].sort((a, b) => b.detectedAt - a.detectedAt || b.verifiedAt - a.verifiedAt);
  return [...sorted.filter(listing => !listing.soldOutAt).slice(0, PUBLIC_LIMIT),
    ...sorted.filter(listing => listing.soldOutAt).slice(0, PUBLIC_LIMIT)];
}
const KNOWN = "known";
const PRESENTATION = "presentation";
const UPDATES = "post-scan-updates";
const PRESENCE_RELEASE = "presence:release";
const CONTINUITY = "discord-continuity:v1";
const CONTINUITY_EPOCH = "discord-continuity:epoch";
const REFRESHED = "discord-continuity:refreshed";
const RECEIPT = "discord-continuity:receipt:";
const DISCOVERY = "discord-continuity:discovery-v2:";
const RECOVERED = "discord-continuity:recovered:";
const WIDGET_INVALID = "discord-continuity:widget-invalid:";
const REFRESH_LIMIT = 12;

interface QueuedPresenceRelease extends PresenceRelease {
  scanKey: string;
}
const RETRY_MS = 60_000;
const DISCORD_RETRY_WINDOW_MS = 120_000;

interface Storage {
  get<T>(key: string): Promise<T | undefined>;
  put<T>(key: string, value: T): Promise<void>;
  put(entries: Record<string, unknown>): Promise<void>;
  delete(keys: string | string[]): Promise<unknown>;
  list<T>(options: { prefix: string; limit?: number; reverse?: boolean }): Promise<Map<string, T>>;
  getAlarm(): Promise<number | null>;
  setAlarm(time: number): Promise<void>;
}

interface Timing {
  lastCheckedAt: number;
  lastSuccessAt: number | null;
  authoritative: boolean;
  availableIds: string[];
  observedIds: string[];
  confirmedSoldOutIds?: string[];
  dropCycle?: DropCycle;
}

interface Presentation {
  template: AnnouncementTemplate;
  soldOutTemplate?: AnnouncementTemplate;
  intervalMs: number;
  updatedAt: number;
}

interface Delivery {
  destination: ReleaseDestination;
  guildId: string;
  listingId: string;
  startedAt?: number;
  nonce?: string;
  receipt?: ReleaseReceipt;
}

interface PendingScan {
  scan: StoreScan;
  deliveries?: Delivery[];
}

interface SuspendedDestination {
  revision: string;
  timestamp: number;
}

export class ReleaseQueue {
  private readonly storage: Storage;
  private pumping: Promise<void> | null = null;
  private mutations: Promise<unknown> = Promise.resolve();

  constructor(private readonly state: { storage: Storage; waitUntil(promise: Promise<unknown>): void }, private readonly env: any) {
    this.storage = state.storage;
  }

  private async wake(delay = 100) {
    const when = Date.now() + delay;
    const existing = await this.storage.getAlarm();
    if (!existing || existing <= Date.now() || existing > when) await this.storage.setAlarm(when);
  }

  private serialize<T>(mutation: () => Promise<T>): Promise<T> {
    const result = this.mutations.then(mutation);
    this.mutations = result.catch(() => {});
    return result;
  }

  private async status(): Promise<ReleaseQueueStatus> {
    const [ready, timing, presentation, history, dispatch, release] = await Promise.all([
      this.storage.get<boolean>(READY),
      this.storage.get<Timing>(TIMING),
      this.storage.get<Presentation>(PRESENTATION),
      this.storage.list({ prefix: SCAN, limit: 1 }),
      this.storage.list({ prefix: DISPATCH, limit: 1 }),
      this.storage.get<QueuedPresenceRelease>(PRESENCE_RELEASE),
    ]);
    return {
      ready: ready === true,
      timing: timing ? {
        lastCheckedAt: timing.lastCheckedAt,
        lastSuccessAt: timing.lastSuccessAt,
        authoritative: timing.authoritative,
        scheduledIntervalMs: presentation?.intervalMs ?? SCHEDULED_CRON_INTERVAL_MS,
      } : null,
      availableIds: timing?.availableIds ?? [],
      historyPending: history.size > 0,
      deliveriesPending: dispatch.size > 0,
      ...(release ? { release: {
        phase: release.phase, updatedAt: release.updatedAt, listingId: release.listingId,
        listingName: release.listingName, sent: release.sent, total: release.total,
      } } : {}),
    };
  }

  private async publicStock(persistRebuild = false): Promise<QueuedPublicStock | null> {
    const status = await this.status();
    if (!status.ready || !status.timing?.lastSuccessAt) return null;
    let listings = await this.storage.get<QueuedPublicListing[]>(PUBLIC_STOCK);
    if (!listings) {
      // Recover scans queued before rollout without replaying announcements.
      const previous = await this.storage.get<QueuedPublicListing[]>(PRIOR_PUBLIC_STOCK) ?? [];
      listings = [];
      const scans = await this.storage.list<PendingScan>({ prefix: SCAN, limit: 40, reverse: true });
      for (const [, { scan }] of [...scans.entries()].sort(([left], [right]) => left.localeCompare(right))) {
        if (scan.result.authoritative && scan.observedAt <= status.timing.lastSuccessAt) {
          listings = mergePublicStock(listings, scan);
        }
      }
      const restored = new Set(listings.map(item => item.id));
      listings.push(...previous.filter(item => !restored.has(item.id) && status.availableIds.includes(item.id)));
      if (persistRebuild) await this.storage.put(PUBLIC_STOCK, listings);
    }
    const available = new Set(status.availableIds);
    return { timing: status.timing, availableCount: available.size,
      listings: listings.filter(listing => listing.soldOutAt ? !available.has(listing.id) : available.has(listing.id)) };
  }

  private async accept(scan: StoreScan) {
    const key = `${String(scan.observedAt).padStart(13, "0")}:${scan.id}`;
    const result = { accepted: true, checked: scan.result.listings.length, authoritative: scan.result.authoritative, historyPending: true };
    if (await this.storage.get(ACCEPTED + key)) {
      return { ...result, historyPending: Boolean(await this.storage.get(SCAN + key)) };
    }
    const previous = await this.storage.get<Timing>(TIMING);
    const changes: Record<string, unknown> = {
      [SCAN + key]: { scan } satisfies PendingScan, [DISPATCH + key]: true, [ACCEPTED + key]: true,
    };
    if (!previous || scan.observedAt >= previous.lastCheckedAt) {
      const observedIds = scan.result.listings.map(listing => listing.id);
      const soldOut = new Set(previous?.confirmedSoldOutIds || []);
      if (scan.result.authoritative) {
        const observed = new Set(observedIds);
        for (const id of observed) soldOut.delete(id);
        for (const id of scan.result.confirmedSoldOutIds || []) if (!observed.has(id)) soldOut.add(id);
      }
      const timing = {
        lastCheckedAt: scan.observedAt,
        lastSuccessAt: scan.result.authoritative ? scan.observedAt : previous?.lastSuccessAt ?? null,
        authoritative: scan.result.authoritative,
        availableIds: scan.result.authoritative
          ? [...new Set([...(previous?.availableIds || []), ...observedIds])].filter(id => !soldOut.has(id))
          : previous?.availableIds ?? [],
        observedIds: scan.result.authoritative ? observedIds : previous?.observedIds ?? [],
        confirmedSoldOutIds: [...soldOut],
        dropCycle: previous?.dropCycle,
      } satisfies Timing;
      changes[TIMING] = timing;
      if (scan.result.authoritative) {
        const existing = await this.storage.get<QueuedPublicListing[]>(PUBLIC_STOCK)
          ?? (await this.publicStock())?.listings ?? [];
        timing.dropCycle = advanceDropCycle(previous?.availableIds ?? [], timing.availableIds, previous?.dropCycle, existing, scan.observedAt);
        changes[PUBLIC_STOCK] = mergePublicStock(existing, scan);
      }
    }
    // Schedule before committing. The alarm and the scheduled worker both
    // recover accepted work if the response or this instance is interrupted.
    await this.wake();
    await this.storage.put(changes);
    this.state.waitUntil(refreshPresenceAfterCheck(this.env));
    return result;
  }

  private async seed() {
    if (await this.storage.get<boolean>(READY)) return;
    const baseline = await loadReleaseQueueBaseline(this.env);
    await this.serialize(() => this.saveBaseline(baseline));
  }

  private async saveBaseline(baseline: Awaited<ReturnType<typeof loadReleaseQueueBaseline>>) {
    const changes: Record<string, unknown> = {
      [KNOWN]: baseline.knownIds,
      [READY]: true,
    };
    if (!await this.storage.get(PRESENTATION)) changes[PRESENTATION] = {
      template: baseline.template, soldOutTemplate: baseline.soldOutTemplate, intervalMs: baseline.intervalMs, updatedAt: baseline.updatedAt,
    };
    for (const [guildId, destination] of Object.entries(baseline.destinations)) {
      // A concurrent configuration save publishes its own committed route.
      if (!await this.storage.get(DESTINATION + guildId) && !await this.storage.get(SUSPENDED + guildId)) {
        changes[DESTINATION + guildId] = destination;
      }
    }
    const priorTiming = await this.storage.get<Timing>(TIMING);
    if (priorTiming) {
      const soldOut = new Set(priorTiming.confirmedSoldOutIds);
      changes[TIMING] = {
        ...priorTiming,
        availableIds: [...new Set([...baseline.availableIds, ...priorTiming.availableIds])].filter(id => !soldOut.has(id)),
      } satisfies Timing;
    } else if (baseline.status) {
      changes[TIMING] = {
        lastCheckedAt: baseline.status.checkedAt,
        lastSuccessAt: baseline.status.lastSuccessAt ?? (baseline.status.authoritative ? baseline.status.checkedAt : null),
        authoritative: baseline.status.authoritative,
        availableIds: baseline.availableIds,
        observedIds: baseline.availableIds,
      } satisfies Timing;
    }
    await this.storage.put(changes);
  }

  private async repairRoutes() {
    if (!getD1Database(this.env)) return;
    const blocked = await this.storage.list<SuspendedDestination>({ prefix: SUSPENDED });
    for (const [key, hold] of blocked) {
      if (Date.now() - hold.timestamp < RETRY_MS) continue;
      const guildId = key.slice(SUSPENDED.length);
      const destination = getReleaseDestination(await getGuildConfig(this.env, guildId));
      await this.serialize(() => this.confirmRoute(guildId, hold.revision, destination));
    }
  }

  private async confirmRoute(guildId: string, revision: string, destination: ReleaseDestination | null) {
    const hold = await this.storage.get<SuspendedDestination>(SUSPENDED + guildId);
    if (hold?.revision !== revision) return;
    await this.storage.put(DESTINATION + guildId, destination);
    await this.dropContinuityWidgets({ guildId });
    await this.storage.delete(SUSPENDED + guildId);
  }

  private async plan(key: string, job: PendingScan) {
    const known = new Set(await this.storage.get<string[]>(KNOWN) || []);
    const newListings = job.scan.result.authoritative ? job.scan.result.listings.filter(listing => !known.has(listing.id)) : [];
    if (newListings.length) {
      await rememberDropWidgetSlots(this.env, newListings.map(listing=>listing.id), job.scan.observedAt)
        .catch(() => console.warn("Default artwork assignment was unavailable for the new drop."));
    }
    const destinations = await this.storage.list<ReleaseDestination | null>({ prefix: DESTINATION });
    job.deliveries = [];
    for (const listing of newListings) {
      known.add(listing.id);
      for (const [routeKey, destination] of destinations) {
        if (destination) job.deliveries.push({ destination, guildId: routeKey.slice(DESTINATION.length), listingId: listing.id });
      }
    }
    const changes: Record<string, unknown> = { [KNOWN]: [...known], [key]: job };
    await this.serialize(async () => {
      const listings = selectBotBannerListings(newListings);
      if (listings.length) {
        const batch = await this.storage.get<{ observedAt: number }>(ARTWORK_BATCH);
        if (!batch || job.scan.observedAt > batch.observedAt) changes[ARTWORK_BATCH] = { observedAt: job.scan.observedAt, listings };
      }
      if (botBannerEnabled(this.env) && listings.length) {
        const previous = await this.storage.get<BotBannerJob>(BOT_BANNER_JOB);
        if (listings.length && (!previous || job.scan.observedAt > previous.observedAt)) {
          changes[BOT_BANNER_JOB] = { listings, observedAt: job.scan.observedAt, attempts: 0, nextAttemptAt: 0 } satisfies BotBannerJob;
        }
      }
      await this.storage.put(changes);
    });
  }

  private async updateBotBanner() {
    if (!botBannerEnabled(this.env)) return;
    let job = await this.storage.get<BotBannerJob>(BOT_BANNER_JOB);
    if (job?.done && job.revision !== 5 && !await this.storage.get(BOT_BANNER_PUBLISHED)) {
      job = { ...job, attempts: 0, nextAttemptAt: 0, done: false };
    }
    if (!job) {
      const rows = await this.storage.get<QueuedPublicListing[]>(PUBLIC_STOCK) ?? [];
      job = initialBotBannerJob(this.env.EF_BOT_BANNER_INITIAL_IDS, rows, Date.now()) ?? undefined;
      if (!job && typeof this.env.EF_BOT_BANNER_INITIAL_IDS === "string" && /^\d{1,20}(,\d{1,20}){0,2}$/.test(this.env.EF_BOT_BANNER_INITIAL_IDS)) {
        const ids = this.env.EF_BOT_BANNER_INITIAL_IDS.split(",") as string[];
        const records = await Promise.all(ids.map(id => getListingRecordById(this.env, id).catch(() => null)));
        const archived = records.flatMap(record => record ? [{ id: record.id, images: record.payload?.images ?? [], detectedAt: record.firstSeenAt }] : []);
        job = initialBotBannerJob(this.env.EF_BOT_BANNER_INITIAL_IDS, archived, Date.now()) ?? undefined;
      }
      if (!job) return;
    }
    if (job.done || job.nextAttemptAt > Date.now()) return;
    // Claim a bounded attempt before rendering. An isolate restart cannot drive an unbounded upload loop.
    const attempts = job.attempts + 1;
    job = { ...job, revision: 5, attempts, nextAttemptAt: Date.now() + BOT_BANNER_RETRY_MS, done: attempts >= BOT_BANNER_MAX_ATTEMPTS };
    await this.storage.put(BOT_BANNER_JOB, job);
    try {
      const exactBootstrap = !job.artworkRefresh && job.listings.map(item => item.id).join(",") === this.env.EF_BOT_BANNER_INITIAL_IDS;
      const published = await publishBotBanner(this.env, job.listings, { existingHash: exactBootstrap ? this.env.EF_BOT_BANNER_INITIAL_HASH : undefined });
      await this.storage.put({ [BOT_BANNER_PUBLISHED]: published, [BOT_BANNER_JOB]: { ...job, done: true, artworkRefresh: false } });
      console.info("Bot drop banner updated", { listingIds: published.listingIds });
    } catch (error) {
      const message = error instanceof Error ? error.message : "";
      const failure = /^(?:Invalid bot banner configuration\.|Discord identity check returned HTTP \d{3}\.|Discord (?:identity|banner upload) request failed(?: \(subrequest limit\)| \(timed out\)| \(redirect refused\))?\.|Bot banner renderer failed\.|Unexpected Discord bot identity\.|Could not generate a bot banner\.|Discord banner upload returned HTTP \d{3}(?: \(code \d+\))?\.|Discord did not confirm the bot banner\.)$/.test(message) ? message : "Banner processing was interrupted.";
      await this.storage.put(BOT_BANNER_JOB, { ...job, failure });
      console.warn("Bot drop banner was not confirmed", { attempts, willRetry: !job.done, failure });
    }
  }

  private async publishReleasePhase(scanKey: string, job: PendingScan) {
    const newest = job.deliveries?.at(-1);
    if (!newest) return;
    const listing = job.scan.result.listings.find(item => item.id === newest.listingId);
    if (!listing) return;
    const deliveries = job.deliveries!.filter(delivery => delivery.listingId === listing.id);
    const sent = deliveries.filter(delivery => delivery.receipt?.messageId).length;
    const phase = deliveries.some(delivery => !delivery.receipt) ? "sending_alerts"
      : sent === deliveries.length ? "release_announced" : "alert_delivery_issue";
    const previous = await this.storage.get<QueuedPresenceRelease>(PRESENCE_RELEASE);
    if (previous && (previous.scanKey > scanKey ||
      (previous.scanKey === scanKey && previous.phase === phase && previous.sent === sent))) return;
    await this.storage.put(PRESENCE_RELEASE, {
      phase, scanKey, updatedAt: Date.now(), listingId: listing.id,
      listingName: listing.name, sent, total: deliveries.length,
    } satisfies QueuedPresenceRelease);
    this.state.waitUntil(refreshPresenceAfterCheck(this.env));
  }

  private async deliver(key: string, job: PendingScan, presentation: Presentation) {
    for (const delivery of job.deliveries || []) {
      if (delivery.receipt) continue;
      if (await this.storage.get(SUSPENDED + delivery.guildId)) continue;
      const destination = await this.storage.get<ReleaseDestination | null>(DESTINATION + delivery.guildId);
      if (destination && !delivery.startedAt) delivery.destination = destination;
      const base = {
        guildId: delivery.guildId, listingId: delivery.listingId,
        channelId: delivery.destination.channelId, environment: delivery.destination.environment,
      };
      const timing = await this.storage.get<Timing>(TIMING);
      if (!destination || JSON.stringify(destination) !== JSON.stringify(delivery.destination)) {
        delivery.receipt = { ...base, timestamp: Date.now(), error: "The server's alert destination changed." };
      } else if (!delivery.startedAt && timing?.lastSuccessAt && timing.lastSuccessAt > job.scan.observedAt &&
        !timing.observedIds.includes(delivery.listingId)) {
        delivery.receipt = { ...base, timestamp: Date.now(), error: "The newer verified store check no longer listed this vehicle." };
      } else if (delivery.startedAt && Date.now() - delivery.startedAt >= DISCORD_RETRY_WINDOW_MS) {
        delivery.receipt = { ...base, timestamp: Date.now(), error: "Discord delivery could not be confirmed. Check the alert channel before resending." };
      } else {
        const listing = job.scan.result.listings.find(item => item.id === delivery.listingId);
        if (!listing) throw new Error("Queued vehicle is missing.");
        const nonce = delivery.nonce ?? crypto.randomUUID().replaceAll("-", "").slice(0, 24);
        delivery.nonce = nonce;
        delivery.startedAt ??= Date.now();
        await this.storage.put(key, job);
        const sent = await sendQueuedRelease(this.env, listing, destination, presentation.template, job.scan.observedAt, presentation.intervalMs, nonce, delivery.guildId)
          .catch(() => null);
        if (sent?.messageId || (sent?.httpStatus && [400, 401, 403, 404].includes(sent.httpStatus))) {
          delivery.receipt = { ...base, messageId: sent.messageId, timestamp: Date.now(), error: sent.error };
        }
      }
      const receipt = delivery.receipt;
      if (receipt?.messageId) {
        await this.storage.put({ [key]: job, [RECEIPT + receipt.guildId + ":" + receipt.listingId]: receipt });
      } else {
        await this.storage.put(key, job);
      }
    }
  }

  private async dropContinuityWidgets(match: { widgetId?: string; guildId?: string }) {
    const continuity = await this.storage.get<DiscordContinuity>(CONTINUITY);
    const change: Record<string, unknown> = { [CONTINUITY_EPOCH]: crypto.randomUUID() };
    // A retired message must not reappear from the older KV registry.
    if (match.widgetId) change[WIDGET_INVALID + match.widgetId] = true;
    if (match.guildId) change[WIDGET_INVALID + "guild:" + match.guildId] = true;
    if (continuity) {
      continuity.widgets = continuity.widgets.filter(widget => widget.id !== match.widgetId && widget.guildId !== match.guildId);
      change[CONTINUITY] = continuity;
    }
    await this.storage.put(change);
  }

  private async refreshDiscordWithoutArchive(presentation: Presentation) {
    if (!this.env.DISCORD_BOT_TOKEN) return;
    const stock = await this.publicStock();
    if (!stock || getStoreMonitoringHealth(stock.timing).state !== "verification_successful") return;
    const at = stock.timing.lastSuccessAt!;
    // Avoid applying stock or a timestamp superseded by a newer scan.
    const stillCurrent = async () => {
      const timing = await this.storage.get<Timing>(TIMING);
      return timing?.lastCheckedAt === at && timing.authoritative === true;
    };
    const timing = await this.storage.get<Timing>(TIMING);
    if (!timing || timing.lastSuccessAt !== at) return;
    const nonempty = !stock.availableCount || stock.listings.some(item => !item.soldOutAt);
    const [saved, receipts, pendingScans] = await Promise.all([
      this.storage.get<DiscordContinuity>(CONTINUITY),
      this.storage.list<EmbedTarget>({ prefix: RECEIPT, limit: 100 }),
      // Adopt confirmed receipts already saved by the pre-upgrade Worker.
      this.storage.list<PendingScan>({ prefix: SCAN, reverse: true, limit: 30 }),
    ]);
    const embeds = new Map<string, EmbedTarget>();
    for (const ref of [...(saved?.embeds ?? []), ...receipts.values(),
      ...[...pendingScans.values()].flatMap(job => (job.deliveries ?? []).flatMap(delivery =>
        delivery.receipt?.messageId ? [delivery.receipt] : []))]) {
      if (!ref.messageId) continue;
      const key = ref.guildId + ":" + ref.listingId;
      if (!embeds.has(key) || embeds.get(key)!.timestamp < ref.timestamp) embeds.set(key, ref);
    }

    // A cold archive outage can predate the tracking mirror. Recover
    // in-stock posts now as well as recent sellouts, so both edits use the
    // same message reference and a sellout does not depend on rediscovery.
    const discoverable = stock.listings.filter(item => item.soldOutAt
      ? at - item.soldOutAt <= 24 * 60 * 60_000
      : item.verifiedAt === at);
    if (discoverable.length) {
      const configured = await this.storage.list<ReleaseDestination | null>({ prefix: DESTINATION, limit: 30 });
      let probes = 0;
      for (const [key, destination] of configured) {
        if (!destination?.channelId || probes >= 8) continue;
        const guildId = key.slice(DESTINATION.length);
        if (await this.storage.get(SUSPENDED + guildId)) continue;
        const missing = discoverable.filter(item => !embeds.has(guildId + ":" + item.id));
        if (!missing.length || !await stillCurrent()) continue;
        const discoveredAt = await this.storage.get<number>(DISCOVERY + guildId);
        if (discoveredAt === at) continue;
        probes++;
        const found = await findPublishedListingEmbeds(this.env, guildId, destination.channelId, missing).catch(() => null);
        if (!found || !await stillCurrent() || await this.storage.get(SUSPENDED + guildId) ||
          (await this.storage.get<ReleaseDestination | null>(DESTINATION + guildId))?.channelId !== destination.channelId) continue;
        await this.storage.put(DISCOVERY + guildId, at);
        for (const ref of found) {
          const key = guildId + ":" + ref.listingId;
          embeds.set(key, ref);
          await this.storage.put({ [RECEIPT + key]: ref, [RECOVERED + key]: ref });
        }
      }
    }

    const stamp = { checkedAt: at, lastSuccessAt: at, authoritative: true };
    const available = new Set(timing.availableIds);
    const confirmedSoldOut = new Set(timing.confirmedSoldOutIds ?? []);
    const records = new Map((saved?.records ?? []).map(record => [record.id, {
      ...record, isAvailable: available.has(record.id),
      soldOutAt: record.soldOutAt || (confirmedSoldOut.has(record.id) ? at : undefined),
    }]));
    const observed = new Map(stock.listings.map(item => [item.id, item]));
    for (const item of stock.listings) {
      const previous = records.get(item.id);
      records.set(item.id, {
        id: item.id, isAvailable: !item.soldOutAt, firstSeenAt: previous?.firstSeenAt ?? item.detectedAt,
        lastVerifiedAt: item.verifiedAt, soldOutAt: item.soldOutAt,
        payload: { name: item.name, description: item.description, images: item.images,
          url: "https://store.everfallcommunity.com/package/" + item.id },
        override: previous?.override ?? null,
      });
    }
    const savedProgress = await this.storage.get<{ at: number; completed: string[] }>(REFRESHED);
    const completed = new Set(savedProgress?.at === at ? savedProgress.completed : []);
    const tried = new Set<string>();
    let attempts = 0;
    let embedsEdited = 0;
    let widgetsEdited = 0;
    const report = () => {
      if (attempts) console.info("Discord continuity refresh", { verifiedAt: at, attempts, embedsEdited, widgetsEdited });
    };
    const once = async (key: string, edit: () => Promise<"edited" | "skip" | "retry">) => {
      if (completed.has(key) || tried.has(key) || attempts >= REFRESH_LIMIT || !await stillCurrent()) return;
      tried.add(key);
      attempts++;
      const result = await edit().catch(() => "retry" as const);
      if (result === "retry") return;
      if (result === "edited") {
        if (key.startsWith("embed:")) embedsEdited++;
        else widgetsEdited++;
      }
      completed.add(key);
      await this.storage.put(REFRESHED, { at, completed: [...completed] });
    };
    // The published website keeps a verified copy of Discord templates in R2,
    // including pre-upgrade deployments without a saved sold-out template.
    const published = await readPublishedSite(this.env).catch(() => null);
    const soldOutTemplate = presentation.soldOutTemplate ?? published?.announcements.soldOut ?? saved?.soldOutTemplate;
    const refs = new Map((saved?.widgets ?? []).map(widget => [widget.messageId, widget]));
    const widgetRecords = [...records.values()];
    const hasFullStock = nonempty && widgetRecords.filter(record => record.isAvailable).length >= stock.availableCount;
    const legacy = await readLegacyWidgetTargets(this.env).catch(() => []);
    const widgetWork = [
      ...(hasFullStock ? [...refs.values()].map(widget => ({ widget, full: true as const })) : []),
      ...(stock.listings.filter(item => !item.soldOutAt).length >= stock.availableCount
        ? legacy.filter(widget => !refs.has(widget.messageId)).map(widget => ({ widget, full: false as const })) : []),
    ];
    const runWidgets = async (budget: number) => {
      const before = attempts;
      for (const target of widgetWork) {
        if (attempts >= REFRESH_LIMIT || attempts - before >= budget) break;
        const { widget } = target;
        if (await this.storage.get(SUSPENDED + widget.guildId)) continue;
        if (target.full) {
          const current = await this.storage.get<DiscordContinuity>(CONTINUITY);
          if (!current?.widgets.some(item => item.id === widget.id && item.messageId === widget.messageId)) continue;
        } else if (await this.storage.get(WIDGET_INVALID + widget.id) ||
          await this.storage.get(WIDGET_INVALID + "guild:" + widget.guildId) ||
          !await this.storage.get(DESTINATION + widget.guildId)) continue;
        await once("widget:stock-v4:" + widget.messageId, () => target.full
          ? refreshContinuityWidget(this.env, target.widget, widgetRecords, stamp, presentation.intervalMs)
          : refreshLegacyWidgetStock(this.env, target.widget, stock.listings, stock.availableCount, at,
            published?.widgetDefault,
            soldOutTemplate));
      }
    };
    // Reserve part of each outage pass for widgets so listing edits cannot
    // consume the entire budget. Finish remaining widgets with spare capacity.
    await runWidgets(Math.floor(REFRESH_LIMIT / 2));
    // Existing messages only: no new alerts or role pings on the backup path.
    for (const ref of embeds.values()) {
      const item = observed.get(ref.listingId);
      const record = records.get(ref.listingId);
      const soldOut = Boolean(confirmedSoldOut.has(ref.listingId) && record && record.soldOutAt);
      if (!soldOut && (!item || item.soldOutAt || item.verifiedAt !== at)) continue;
      const soldOutKey = soldOut ? (soldOutTemplate ? "discord-sold-out:style-v2:" : "discord-sold-out:") + ref.messageId + ":" + record!.soldOutAt : null;
      if (soldOutKey && await this.storage.get<boolean>(soldOutKey)) continue;
      if (ref.timestamp >= at || !ref.messageId || attempts >= REFRESH_LIMIT) continue;
      // Check (and preserve) the current stored server settings.
      if (await this.storage.get(SUSPENDED + ref.guildId)) continue;
      const destination = await this.storage.get<ReleaseDestination | null>(DESTINATION + ref.guildId);
      if (!destination || destination.channelId !== ref.channelId) continue;
      const source = item ?? record!.payload;
      if (!source?.name) continue;
      await once("embed:style-v2:" + ref.messageId, async () => {
        const result = await refreshContinuityEmbed(this.env, ref, {
          id: ref.listingId, name: source.name!, description: source.description || "",
          url: "https://store.everfallcommunity.com/package/" + ref.listingId,
          images: source.images || [], isAvailable: !soldOut, lastVerifiedAt: at,
          detectedAt: record?.firstSeenAt, ...(soldOut ? { soldOutAt: record?.soldOutAt || at } : {}),
        }, stamp, soldOut ? soldOutTemplate : published?.announcements.inStock ?? presentation.template,
          saved?.widgets.find(widget => widget.guildId === ref.guildId && widget.channelId === ref.channelId)?.template.featuredImageSlot ??
            saved?.widgets.find(widget => widget.guildId === ref.guildId)?.template.featuredImageSlot ??
            published?.widgetDefault?.featuredImageSlot ?? 3);
        if (soldOutKey && result !== "retry") await this.storage.put(soldOutKey, true);
        if (!soldOut && result === "edited") {
          console.info("Discord in-stock verification applied", { listingId: ref.listingId, verifiedAt: at });
        }
        if (soldOut && soldOutTemplate && result === "edited") {
          console.info("Discord sold-out style applied", {
            listingId: ref.listingId, confirmedAt: record?.soldOutAt,
            customDot: soldOutTemplate.statusEmoji?.kind === "custom", accent: soldOutTemplate.accentColor,
          });
        }
        return result;
      });
    }

    await runWidgets(REFRESH_LIMIT - attempts);
    report();
  }

  private pump() {
    if (this.pumping) return this.pumping;
    this.pumping = this.drain().finally(() => { this.pumping = null; });
    return this.pumping;
  }

  private async drain() {
    let continuityPresentation: Presentation | undefined;
    try {
      await this.seed();
      // A database outage must not prevent configured destinations from sending.
      await this.repairRoutes().catch(() => {});
      const presentation = await this.storage.get<Presentation>(PRESENTATION);
      if (!presentation) throw new Error("Release presentation is missing.");
      continuityPresentation = presentation;
      const dispatch = await this.storage.list({ prefix: DISPATCH, limit: 10 });
      for (const dispatchKey of dispatch.keys()) {
        const key = SCAN + dispatchKey.slice(DISPATCH.length);
        const job = await this.storage.get<PendingScan>(key);
        if (job) {
          if (!job.deliveries) await this.plan(key, job);
          await this.publishReleasePhase(key, job);
          await this.deliver(key, job, presentation);
          await this.publishReleasePhase(key, job);
          if (job.deliveries?.some(delivery => !delivery.receipt)) continue;
        }
        await this.storage.delete(dispatchKey);
      }

      // Replay in the order observed, and only after the receipts are saved.
      const scans = await this.storage.list<PendingScan>({ prefix: SCAN, limit: 1 });
      for (const [key, job] of scans) {
        if (await this.storage.get(DISPATCH + key.slice(SCAN.length))) {
          await this.refreshDiscordWithoutArchive(presentation).catch(() => console.warn("Discord continuity refresh will retry"));
          break;
        }
        const receipts = (job.deliveries || []).flatMap(delivery => delivery.receipt ? [delivery.receipt] : []);
        const persisted = await persistQueuedStoreScan(this.env, job.scan, receipts, async () => {
          const timing = await this.storage.get<Timing>(TIMING);
          return timing?.lastSuccessAt === job.scan.observedAt && timing.lastCheckedAt === job.scan.observedAt;
        });
        if (job.scan.result.authoritative) {
          const pending = await this.storage.get<string[]>(UPDATES) || [];
          await this.storage.put(UPDATES, [...new Set([...pending, ...persisted.soldOutIds])]);
        }
        await this.storage.delete(key);
        this.state.waitUntil(refreshPresenceAfterCheck(this.env));
        await this.wake(250);
      }
      if (!scans.size) {
        const soldOutIds = await this.storage.get<string[]>(UPDATES);
        if (soldOutIds) {
          {
            // Register exact pairs found during the outage before the normal
            // sellout catch-up. Never replace a message already tracked by D1
            // or adopt one from a channel that is no longer configured.
            const recovered = await this.storage.list<EmbedTarget>({ prefix: RECOVERED, limit: 100 });
            for (const [key, ref] of recovered) {
              const destination = await this.storage.get<ReleaseDestination | null>(DESTINATION + ref.guildId);
              if (destination?.channelId === ref.channelId && !await this.storage.get(SUSPENDED + ref.guildId)) {
                const config = getReleaseDestination(await getGuildConfig(this.env, ref.guildId));
                if (config?.channelId === ref.channelId && !(await getTrackedListingMessage(this.env, ref.guildId, ref.listingId))?.messageId) {
                  await markListingSentToGuild(this.env, ref.guildId, ref.listingId, {
                    channelId: ref.channelId, messageId: ref.messageId, sentAtOverride: ref.timestamp,
                  });
                }
              }
              await this.storage.delete(key);
            }
            await updateAfterQueuedStoreScan(this.env, soldOutIds);
            if (this.env.DISCORD_BOT_TOKEN) {
              const epoch = await this.storage.get<string>(CONTINUITY_EPOCH);
              const snapshot = await loadDiscordContinuity(this.env);
              await this.serialize(async () => {
                if (epoch !== await this.storage.get<string>(CONTINUITY_EPOCH)) return;
                await this.storage.put(CONTINUITY, snapshot);
              });
              // Archive-confirmed receipts are now discoverable in the mirror.
              const current = await this.storage.list<EmbedTarget>({ prefix: RECEIPT, limit: 100 });
              if (current.size) await this.storage.delete([...current.keys()]);
            }
          }
          await this.storage.delete(UPDATES);
        }
      }
      const old = await this.storage.list({ prefix: ACCEPTED, limit: 20 });
      const cutoff = Date.now() - 7 * 24 * 60 * 60_000;
      const expired = [...old.keys()].filter(key => Number(key.slice(ACCEPTED.length, ACCEPTED.length + 13)) < cutoff);
      if (expired.length) await this.storage.delete(expired);
    } catch (error) {
      console.warn("Release queue retry scheduled", error instanceof Error ? error.name : "Error");
      if (continuityPresentation) {
        await this.refreshDiscordWithoutArchive(continuityPresentation).catch(() => console.warn("Discord continuity refresh will retry"));
      }
    } finally {
      const work = await this.status();
      if (!work.ready || work.historyPending || await this.storage.get(UPDATES) ||
        (await this.storage.list({ prefix: SUSPENDED, limit: 1 })).size) {
        await this.wake(RETRY_MS);
      }
    }
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const path = url.pathname;
    if (request.method === "GET" && path === "/status") {
      if (url.searchParams.get("dropTiming") !== "1") return Response.json(await this.status());
      return Response.json(await this.serialize(async () => {
        const status = await this.status();
        if (!status.ready || !status.timing?.lastCheckedAt) return { ...status, firstDetectedAt: null, soldOut: null };
        const rows = await this.storage.get<QueuedPublicListing[]>(PUBLIC_STOCK) ?? [];
        if (!status.availableIds.length) {
          const timing = await this.storage.get<Timing>(TIMING);
          return { ...status, firstDetectedAt: null,
            soldOut: timing?.dropCycle?.soldOut ?? inferLatestCompleteSellout(rows, status.timing.lastCheckedAt),
          };
        }
        const available = new Set(status.availableIds);
        const dates = new Map(rows.filter(item => available.has(item.id) && !item.soldOutAt &&
          Number.isSafeInteger(item.detectedAt) && item.detectedAt > 0 &&
          item.detectedAt <= status.timing!.lastCheckedAt!).map(item => [item.id, item.detectedAt]));
        return { ...status, firstDetectedAt: dates.size === available.size ? Math.min(...dates.values()) : null };
      }));
    }
    if (request.method === "GET" && path === "/artwork-batch") {
      const batch = await this.storage.get(ARTWORK_BATCH);
      if (batch) return Response.json(batch);
      const legacy = await this.storage.get<BotBannerJob>(BOT_BANNER_JOB);
      return Response.json(legacy?.listings.length ? { observedAt: legacy.observedAt, listings: legacy.listings } : null);
    }
    if (request.method === "GET" && path === "/bot-banner") {
      const live = await this.storage.get<PublishedBotBanner>(BOT_BANNER_PUBLISHED);
      if (live) return Response.json(live);
      const job = await this.storage.get<BotBannerJob>(BOT_BANNER_JOB);
      return Response.json({ state: job?.done ? "failed" : job ? "pending" : "waiting", ...(job?.failure ? { reason: job.failure } : {}) });
    }
    if (request.method === "GET" && path === "/public-stock") return Response.json(await this.serialize(() => this.publicStock(true)));
    if (request.method !== "POST") return new Response(null, { status: 404 });
    if (path === "/bot-banner/tick") {
      this.state.waitUntil(this.serialize(() => this.updateBotBanner()).catch(() => console.warn("Bot drop banner processing unavailable")));
      return Response.json({ ok: true });
    }
    if (path === "/bot-banner/artwork") {
      const { listingId } = await request.json() as { listingId?: string };
      const queued = await this.serialize(async () => {
        if (!botBannerEnabled(this.env) || !listingId || !/^\d{1,20}$/.test(listingId)) return false;
        const published = await this.storage.get<PublishedBotBanner>(BOT_BANNER_PUBLISHED);
        const job = await this.storage.get<BotBannerJob>(BOT_BANNER_JOB);
        if (!published?.listingIds.includes(listingId) || !job || !job.done || job.listings.map(item => item.id).join(",") !== published.listingIds.join(",")) return false;
        await this.storage.put(BOT_BANNER_JOB, { ...job, done: false, attempts: 0, nextAttemptAt: 0, artworkRefresh: true, failure: undefined });
        return true;
      });
      return Response.json({ queued });
    }
    if (path === "/ensure") {
      this.state.waitUntil(this.pump());
      return Response.json({ ok: true });
    }
    if (path === "/scan") {
      const scan = await request.json() as StoreScan;
      const result = await this.serialize(() => this.accept(scan));
      this.state.waitUntil(this.pump());
      return Response.json(result);
    }
    if (path === "/presentation") {
      const presentation = await request.json() as Presentation;
      await this.serialize(async () => {
        const previous = await this.storage.get<Presentation>(PRESENTATION);
        if (!previous || previous.updatedAt <= presentation.updatedAt) {
          await this.storage.put(PRESENTATION, presentation);
          if (!previous || previous.updatedAt < presentation.updatedAt) {
            const saved = await this.storage.get<DiscordContinuity>(CONTINUITY);
            await this.storage.put({
              [CONTINUITY_EPOCH]: crypto.randomUUID(), ...(saved ? { [CONTINUITY]: { ...saved, widgets: [] } } : {}),
            });
          }
        }
      });
      return Response.json({ ok: true });
    }
    if (path === "/discord-widget-invalidate") {
      const match = await request.json() as { widgetId?: string; guildId?: string };
      await this.serialize(() => this.dropContinuityWidgets(match));
      return Response.json({ ok: true });
    }
    if (path === "/destination/suspend" || path === "/destination/confirm") {
      const { guildId, revision, destination } = await request.json() as { guildId: string; revision: string; destination: ReleaseDestination | null };
      if (path.endsWith("/suspend")) {
        const suspended = await this.serialize(async () => {
          if (await this.storage.get(SUSPENDED + guildId)) return false;
          await this.storage.put(SUSPENDED + guildId, { revision, timestamp: Date.now() });
          return true;
        });
        if (!suspended) return Response.json({ error: "Retry the server settings update shortly." }, { status: 409 });
        await this.wake(RETRY_MS);
      } else {
        await this.serialize(() => this.confirmRoute(guildId, revision, destination));
      }
      return Response.json({ ok: true });
    }
    return new Response(null, { status: 404 });
  }

  async alarm() {
    await this.pump();
  }
}

import { getD1Database } from "./d1";
import { getGuildConfig } from "./kv";
import { refreshPresenceAfterCheck } from "./presenceEvents";
import { getReleaseDestination, type ReleaseDestination, type ReleaseQueueStatus, type ReleaseReceipt, type QueuedPublicListing, type QueuedPublicStock, type StoreScan } from "./releaseQueueClient";
import { loadReleaseQueueBaseline, persistQueuedStoreScan, sendQueuedRelease, updateAfterQueuedStoreScan } from "./scraper";
import { SCHEDULED_CRON_INTERVAL_MS } from "./shared/appConfig";
import type { AnnouncementTemplate } from "./shared/presentation";
import type { PresenceRelease } from "./shared/richPresence";

const SCAN = "scan:";
const DISPATCH = "dispatch:";
const ACCEPTED = "accepted:";
const DESTINATION = "destination:";
const SUSPENDED = "suspended:";
const READY = "ready";
const TIMING = "timing";
const PUBLIC_STOCK = "public-stock:v1";
const PUBLIC_LIMIT = 10;

function mergePublicStock(previous: QueuedPublicListing[], scan: StoreScan, availableIds: string[]) {
  const listings = new Map(previous.map(listing => [listing.id, listing]));
  for (const listing of scan.result.listings) {
    if (!/^\d{1,64}$/.test(listing.id)) continue;
    listings.set(listing.id, {
      id: listing.id, name: listing.name.slice(0, 140), description: listing.description.slice(0, 2500),
      images: listing.images.filter(url => url.length <= 2048 && url.startsWith("https://")).slice(0, 3),
      detectedAt: listings.get(listing.id)?.detectedAt ?? scan.observedAt,
      verifiedAt: scan.observedAt,
    });
  }
  const available = new Set(availableIds);
  return [...listings.values()].filter(listing => available.has(listing.id))
    .sort((a, b) => b.detectedAt - a.detectedAt || b.verifiedAt - a.verifiedAt)
    .slice(0, PUBLIC_LIMIT);
}
const KNOWN = "known";
const PRESENTATION = "presentation";
const UPDATES = "post-scan-updates";
const PRESENCE_RELEASE = "presence:release";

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
}

interface Presentation {
  template: AnnouncementTemplate;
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

  private async publicStock(): Promise<QueuedPublicStock | null> {
    const status = await this.status();
    if (!status.ready || !status.timing?.lastSuccessAt) return null;
    let listings = await this.storage.get<QueuedPublicListing[]>(PUBLIC_STOCK);
    if (!listings) {
      // Recover scans queued before rollout without replaying announcements.
      listings = [];
      const scans = await this.storage.list<PendingScan>({ prefix: SCAN, limit: PUBLIC_LIMIT, reverse: true });
      for (const { scan } of [...scans.values()].reverse()) {
        if (scan.result.authoritative && scan.observedAt <= status.timing.lastSuccessAt) {
          listings = mergePublicStock(listings, scan, status.availableIds);
        }
      }
    }
    const available = new Set(status.availableIds);
    return { timing: status.timing, availableCount: available.size, listings: listings.filter(listing => available.has(listing.id)) };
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
        for (const id of scan.result.confirmedSoldOutIds || []) if (!observedIds.includes(id)) soldOut.add(id);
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
      } satisfies Timing;
      changes[TIMING] = timing;
      if (scan.result.authoritative) {
        const existing = await this.storage.get<QueuedPublicListing[]>(PUBLIC_STOCK)
          ?? (await this.publicStock())?.listings ?? [];
        changes[PUBLIC_STOCK] = mergePublicStock(existing, scan, timing.availableIds);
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
      template: baseline.template, intervalMs: baseline.intervalMs, updatedAt: baseline.updatedAt,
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
    await this.storage.delete(SUSPENDED + guildId);
  }

  private async plan(key: string, job: PendingScan) {
    const known = new Set(await this.storage.get<string[]>(KNOWN) || []);
    const newListings = job.scan.result.authoritative ? job.scan.result.listings.filter(listing => !known.has(listing.id)) : [];
    const destinations = await this.storage.list<ReleaseDestination | null>({ prefix: DESTINATION });
    job.deliveries = [];
    for (const listing of newListings) {
      known.add(listing.id);
      for (const [routeKey, destination] of destinations) {
        if (destination) job.deliveries.push({ destination, guildId: routeKey.slice(DESTINATION.length), listingId: listing.id });
      }
    }
    await this.storage.put({ [KNOWN]: [...known], [key]: job });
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
      await this.storage.put(key, job);
    }
  }

  private pump() {
    if (this.pumping) return this.pumping;
    this.pumping = this.drain().finally(() => { this.pumping = null; });
    return this.pumping;
  }

  private async drain() {
    try {
      await this.seed();
      // A database outage must not prevent configured destinations from sending.
      await this.repairRoutes().catch(() => {});
      const presentation = await this.storage.get<Presentation>(PRESENTATION);
      if (!presentation) throw new Error("Release presentation is missing.");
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
        if (await this.storage.get(DISPATCH + key.slice(SCAN.length))) break;
        const receipts = (job.deliveries || []).flatMap(delivery => delivery.receipt ? [delivery.receipt] : []);
        const persisted = await persistQueuedStoreScan(this.env, job.scan, receipts);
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
          await updateAfterQueuedStoreScan(this.env, soldOutIds);
          await this.storage.delete(UPDATES);
        }
      }
      const old = await this.storage.list({ prefix: ACCEPTED, limit: 20 });
      const cutoff = Date.now() - 7 * 24 * 60 * 60_000;
      const expired = [...old.keys()].filter(key => Number(key.slice(ACCEPTED.length, ACCEPTED.length + 13)) < cutoff);
      if (expired.length) await this.storage.delete(expired);
    } catch (error) {
      console.warn("Release queue retry scheduled", error instanceof Error ? error.name : "Error");
    } finally {
      const work = await this.status();
      if (!work.ready || work.historyPending || await this.storage.get(UPDATES) ||
        (await this.storage.list({ prefix: SUSPENDED, limit: 1 })).size) {
        await this.wake(RETRY_MS);
      }
    }
  }

  async fetch(request: Request): Promise<Response> {
    const path = new URL(request.url).pathname;
    if (request.method === "GET" && path === "/status") return Response.json(await this.status());
    if (request.method === "GET" && path === "/public-stock") return Response.json(await this.serialize(() => this.publicStock()));
    if (request.method !== "POST") return new Response(null, { status: 404 });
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
        if (!previous || previous.updatedAt <= presentation.updatedAt) await this.storage.put(PRESENTATION, presentation);
      });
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

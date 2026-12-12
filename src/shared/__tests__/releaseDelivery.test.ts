import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import jpeg from "jpeg-js";
import { createSessionToken } from "../../admin";
import { handleApiRequest } from "../../api";
import { setCachedUserGuilds } from "../../d1";
import { decodeListingImage, initWebp } from "../../eventImage";
import { encodeListingCover, getListingCover, initListingCoverEncoder, listingCoverKey } from "../../listingCover";
import { appendDeliveryLog, getPresentationConfig, setPresentationConfig, getListingRecordById, getTrackedListingMessage, markListingSentToGuild, setGuildConfig, setListingAvailability, setListingOverride, setWidgetDeployment, upsertListingRecord } from "../../kv";
import { createLocalD1 } from "../../localD1";
import { ensureHistoricalKnownListingsPreserved, ingestVerifiedStoreScan } from "../../scraper";
import app from "../../index";
import { ReleaseQueue } from "../../releaseQueue";
import { readReleaseQueueStatus } from "../../releaseQueueClient";

const origin = "https://watcher.example.test";
const listingId = "9000001";
const first = "111111111111111111";
const second = "222222222222222222";
const channel = "333333333333333333";
const message = "444444444444444444";
const member = "555555555555555555";
const secret = "fixture-secret";

test("verified releases arrive and notify Discord without D1, then replay history and the original receipt", async (t) => {
  const db = createLocalD1();
  t.after(() => db.close());
  const prepare = db.prepare.bind(db);
  let offline = false;
  db.prepare = (sql: string) => {
    if (offline) throw new Error("D1_ERROR: daily row read limit");
    return prepare(sql);
  };
  const values = new Map<string, unknown>();
  const work: Promise<unknown>[] = [];
  let alarm: number | null = null;
  const state = {
    waitUntil(task: Promise<unknown>) { work.push(task); },
    storage: {
      async get<T>(key: string) { return structuredClone(values.get(key)) as T | undefined; },
      async put(key: string | Record<string, unknown>, value?: unknown) {
        for (const [id, data] of Object.entries(typeof key === "string" ? { [key]: value } : key)) values.set(id, structuredClone(data));
      },
      async delete(keys: string | string[]) { for (const key of [keys].flat()) values.delete(key); },
      async list<T>({ prefix, limit, reverse }: { prefix: string; limit?: number; reverse?: boolean }) {
        const keys = [...values.keys()].sort();
        return new Map((reverse ? keys.reverse() : keys).filter(key => key.startsWith(prefix)).slice(0, limit)
          .map(key => [key, structuredClone(values.get(key)) as T]));
      },
      async getAlarm() { return alarm; },
      async setAlarm(time: number) { alarm = time; },
    },
  };
  const flush = async () => {
    while (work.length) await Promise.all(work.splice(0));
  };
  const appEnv = { DB: db, PUBLIC_ORIGIN: origin, CRON_SECRET: secret, DISCORD_BOT_TOKEN: "fixture-bot" };
  let queue = new ReleaseQueue(state, appEnv);
  const env = {
    ...appEnv,
    RELEASE_QUEUE: { idFromName: () => "fixture", get: () => ({ fetch: (request: Request) => queue.fetch(request) }) },
  };
  await setGuildConfig(env, first, { channelId: channel, roleIds: [member] });
  await upsertListingRecord(env, "7815819", { name: "Previously recorded" }, false);
  await markListingSentToGuild(env, first, "7815819", { channelId: channel, messageId: message });

  const widgetId = "777777777777777777";
  await setWidgetDeployment(env, { guildId: first, channelId: channel, messageId: widgetId, deployedAt: Date.now() });
  const fallbackEdits: { messageId: string; payload: any }[] = [];
  let captureFallbackEdits = false;

  const sends: { nonce: string; enforce_nonce: boolean; allowed_mentions: { roles: string[] } }[] = [];
  const edits: string[] = [];
  t.mock.method(globalThis, "fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (init?.method === "POST" && url.endsWith(`/channels/${channel}/messages`)) {
      sends.push(JSON.parse(String(init.body)));
      // Discord accepted the first POST and its response was interrupted.
      if (sends.length === 1) throw new Error("connection interrupted");
      return Response.json({ id: message });
    }
    if ((!init?.method || init.method === "GET") && url.endsWith("/messages/" + message)) {
      return Response.json({ id: message, flags: 32768, components: [{ type: 17, components: [
        { type: 10, content: "# Outage release\n\n**Availability:** In Stock\n\n**Quantity:** Limited\n\n**Cosmetic:** Manual wheels" },
      ] }] });
    }
    if (init?.method === "PATCH" && captureFallbackEdits) {
      fallbackEdits.push({ messageId: url.split("/").at(-1)!, payload: JSON.parse(String(init.body)) });
      return Response.json({ id: url.split("/").at(-1) });
    }
    if (init?.method === "PATCH" && url.endsWith(`/channels/${channel}/messages/${message}`)) {
      edits.push(url);
      return Response.json({ id: message });
    }
    return Response.json([]);
  });

  // While D1 is unavailable on a cold start, scans are durable and dispatch
  // waits for a trustworthy list of destinations and previously seen IDs.
  offline = true;
  const observedAt = Date.now();
  const scanId = crypto.randomUUID();
  const normal = {
    verifiedStoreSync: true, authoritative: true, source: "scrapling", observedAt, scanId,
    listings: [{ id: listingId, name: "Outage release", images: Array.from({ length: 6 }, (_, i) => "https://images.example.test/" + i + ".jpg"), price: { amount: 92, currency: "USD" } }],
  };
  const post = (body: unknown, authorized = true) => app.fetch(new Request(`${origin}/cron`, {
    method: "POST", body: JSON.stringify(body),
    headers: { Authorization: authorized ? `Bearer ${secret}` : "invalid", "Content-Type": "application/json" },
  }), env, state);
  assert.equal((await post(normal, false)).status, 401);
  assert.equal((await post({ ...normal, scanId: crypto.randomUUID(), observedAt: observedAt - 1, listings: [] })).status, 202);
  await flush();
  assert.equal((await readReleaseQueueStatus(env))?.ready, false);
  assert.equal(sends.length, 0);

  // Seed the saved settings, then detect and send a new release during the
  // next outage. An interrupted response must reuse the same Discord nonce.
  offline = false;
  await queue.alarm();
  assert.equal((await readReleaseQueueStatus(env))?.ready, true);
  assert.equal(sends.length, 0);
  assert.equal(await getListingRecordById(env, listingId), null);
  // Finish healthy post-scan processing and seed the backup widget targets.
  await queue.alarm();
  assert.equal((values.get("discord-continuity:v1") as any).widgets[0].messageId, widgetId);

  offline = true;
  assert.equal((await post(normal)).status, 202);
  await flush();
  assert.equal(sends.length, 1);
  assert.equal((await readReleaseQueueStatus(env))?.release?.phase, "sending_alerts");
  queue = new ReleaseQueue(state, appEnv);
  assert.equal((await post(normal)).status, 202);
  await flush();
  assert.equal(sends.length, 2);
  assert.equal(sends[0].nonce, sends[1].nonce);
  assert.equal(sends[1].enforce_nonce, true);
  assert.deepEqual(sends[1].allowed_mentions.roles, [member]);
  assert.doesNotMatch(JSON.stringify(sends[1]), /92\.00|92 USD/);
  assert.equal((await readReleaseQueueStatus(env))?.deliveriesPending, false);
  assert.equal((await readReleaseQueueStatus(env))?.release?.phase, "release_announced");
  const heartbeatUrl = new URL("/api/public/heartbeat", origin);
  const heartbeat = await handleApiRequest(new Request(heartbeatUrl), env, heartbeatUrl);
  assert.equal(heartbeat?.status, 200);
  const health = await heartbeat!.json() as any;
  assert.equal(health.monitorHealth.label, "Online");
  assert.equal(health.lastCheckedAt, observedAt);
  assert.equal(health.historyPending, true);
  assert.equal(health.availableCount, undefined);
  const ids = await app.fetch(new Request(`${origin}/api/public/current-vehicle-ids`), env, state);
  assert.deepEqual(await ids.json(), { ids: [listingId], verified: true, checkedAt: observedAt });
  const dated = await app.fetch(new Request(`${origin}/api/public/current-vehicle-ids?dropTiming=1`), env, state);
  assert.deepEqual(await dated.json(), { ids: [listingId], verified: true, checkedAt: observedAt, firstDetectedAt: observedAt, soldOut: null });

  const homeUrl = new URL("/api/public/home-listings", origin);
  const readHome = () => app.fetch(new Request(homeUrl), env, state);
  for (const oldDeployment of [false, true]) {
    if (oldDeployment) values.delete("public-stock:v3");
    const home = await readHome();
    assert.equal(home.status, 200);
    assert.match(home.headers.get("Cache-Control")!, /no-store/);
    const data = await home.json() as any;
    assert.equal(data.liveFallback, true);
    assert.equal(data.listings[0].id, listingId);
    assert.equal(data.listings[0].isAvailable, true);
    assert.equal(data.listings[0].price, undefined);
    assert.deepEqual(data.listings[0].images, normal.listings[0].images);
    assert.ok(data.listings.some((item: any) => item.id === "7815813" && !item.isAvailable));
    const detail = await app.fetch(new Request(`${origin}/api/public/history/${listingId}`), env, state);
    assert.equal((await detail.json() as any).listing.isAvailable, true);
  }
  assert.equal(sends.length, 2);

  // Independently advance tracked announcements and widgets on every new
  // verified check, including a restart and retries of an already applied scan.
  captureFallbackEdits = true;
  fallbackEdits.length = 0;
  const again = { ...normal, scanId: crypto.randomUUID(), observedAt: observedAt + 2_000 };
  const onceMore = { ...normal, scanId: crypto.randomUUID(), observedAt: observedAt + 4_000 };
  // Confirm the alarm does not repeat already acknowledged edits.
  assert.equal((await post(again)).status, 202);
  await flush();
  await queue.alarm();
  assert.deepEqual(fallbackEdits.map(edit => edit.messageId).sort(), [message, widgetId].sort());
  for (const edit of fallbackEdits) {
    assert.deepEqual(edit.payload.allowed_mentions.parse, []);
    assert.deepEqual(edit.payload.allowed_mentions.roles, []);
    assert.doesNotMatch(JSON.stringify(edit.payload), /92\.00|92 USD/);
  }
  queue = new ReleaseQueue(state, appEnv);
  assert.equal((await post(onceMore)).status, 202);
  await flush();
  assert.deepEqual(fallbackEdits.map(edit => edit.messageId), [widgetId, message, widgetId, message]);
  assert.equal(sends.length, 2);

  // A later verified scan catches a sellout before D1 recovers.
  assert.equal((await post({
    ...normal, scanId: crypto.randomUUID(), observedAt: observedAt + 6_000,
    listings: [], confirmedSoldOutIds: [listingId],
  })).status, 202);
  await flush();
  assert.deepEqual(fallbackEdits.map(edit => edit.messageId), [widgetId, message, widgetId, message, widgetId, message]);
  assert.match(JSON.stringify(fallbackEdits.at(-2)?.payload), /sold out/i);
  assert.match(JSON.stringify(fallbackEdits.at(-1)?.payload), /Quantity:\*\* Limited.+Cosmetic:\*\* Manual wheels/);
  assert.match(JSON.stringify(fallbackEdits.at(-1)?.payload), /sold out/i);
  // Recover the same confirmed sale on a cold deployment and preserve its gallery.
  for (const cold of [false, true]) {
    if (cold) values.delete("public-stock:v3");
    const body = await (await readHome()).json() as any;
    const listing = body.listings.find((item: any) => item.id === listingId);
    assert.ok(listing, cold ? "reconstructed sold-out listing is missing" : "saved sold-out listing is missing");
    assert.equal(listing.isAvailable, false);
    assert.equal(listing.soldOutAt, observedAt + 6_000);
    assert.deepEqual(listing.images, normal.listings[0].images);
    const detail = await app.fetch(new Request(`${origin}/api/public/history/${listingId}`), env, state);
    assert.equal((await detail.json() as any).listing.isAvailable, false);
  }
  // A further verified scan does not re-alert or re-edit a confirmed sellout.
  await queue.fetch(new Request("https://releases.internal/discord-widget-invalidate", {
    method: "POST", body: JSON.stringify({ widgetId: first + ":" + channel }),
  }));
  assert.equal((await post({ ...normal, scanId: crypto.randomUUID(), observedAt: observedAt + 8_000, listings: [] })).status, 202);
  await flush();
  assert.equal(fallbackEdits.length, 6);
  captureFallbackEdits = false;
  offline = false;
  for (let step = 0; step < 8; step++) await queue.alarm();
  assert.equal(sends.length, 2);
  assert.equal(edits.length, 1);
  assert.equal((await readReleaseQueueStatus(env))?.historyPending, false);
  const archived = await getListingRecordById(env, listingId);
  assert.equal(archived?.firstSeenAt, observedAt);
  assert.equal(archived?.soldOutAt, observedAt + 6_000);
  assert.equal((await getTrackedListingMessage(env, first, listingId))?.messageId, message);
  assert.equal((await getTrackedListingMessage(env, first, listingId))?.isSoldOutRendered, true);
});

test("private receipts enforce guild authorization and repair only the tracked sold-out message", async (t) => {
  const db = createLocalD1();
  t.after(() => db.close());
  const env = { DB: db, DISCORD_CLIENT_SECRET: secret, DISCORD_BOT_TOKEN: "fixture-bot", PUBLIC_ORIGIN: origin };
  await upsertListingRecord(env, listingId, { name: "Fixture" }, true);
  await setListingAvailability(env, listingId, false, 404);
  for (const guild of [first, second]) {
    await setGuildConfig(env, guild, { channelId: channel, roleIds: [member] });
    await markListingSentToGuild(env, guild, listingId, { channelId: channel, messageId: message });
  }
  await setCachedUserGuilds(db, member, [
    { id: first, name: "Managed", permissions: "32" },
    { id: second, name: "Viewer only", permissions: "1024" },
  ], Date.now() + 60_000);
  const cookie = `everfall_session=${await createSessionToken(member, "manager", "", secret)}`;
  const patches: unknown[] = [];
  t.mock.method(globalThis, "fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (init?.method === "PATCH") {
      assert.equal(url, `https://discord.com/api/v10/channels/${channel}/messages/${message}`);
      patches.push(JSON.parse(String(init.body)));
      return Response.json({ id: message });
    }
    return Response.json([]);
  });
  const makeRequest = (path: string, method = "GET", authenticated = true) => {
    const url = new URL(path, origin);
    return handleApiRequest(new Request(url, { method, headers: authenticated ? { Cookie: cookie } : {} }), env, url);
  };
  const path = `/api/history/${listingId}/deliveries`;
  assert.equal((await makeRequest(path, "GET", false))?.status, 401);
  const response = await makeRequest(path);
  assert.match(response!.headers.get("Cache-Control")!, /private.*|no-store/);
  const { deliveries } = await response!.json() as { deliveries: { guildId: string; needsSoldOutUpdate: boolean }[] };
  assert.deepEqual(deliveries.map(entry => entry.guildId), [first]);
  assert.equal(deliveries[0].needsSoldOutUpdate, true);
  assert.equal((await makeRequest(`${path}/${second}/retry`, "POST"))?.status, 403);
  assert.equal((await makeRequest(`${path}/${first}/retry`, "POST"))?.status, 200);
  assert.equal((await makeRequest(`${path}/${first}/retry`, "POST"))?.status, 200);
  assert.equal(patches.length, 1);
  assert.deepEqual((patches[0] as any).allowed_mentions.parse, []);
  assert.equal((await getTrackedListingMessage(env, first, listingId))?.isSoldOutRendered, true);
  assert.equal((await getTrackedListingMessage(env, second, listingId))?.isSoldOutRendered, false);
});

test("an authoritative scan catches up a recent sold-out edit after the previous attempt failed", async (t) => {
  const db = createLocalD1();
  t.after(() => db.close());
  const env = { DB: db, DISCORD_BOT_TOKEN: "fixture-bot", PUBLIC_ORIGIN: origin };
  await setGuildConfig(env, first, { channelId: channel, roleIds: [] });
  await upsertListingRecord(env, listingId, { name: "Fixture" }, false);
  const prior = Date.now() - 31 * 60_000;
  await db.prepare("UPDATE listings SET sold_out_at = ? WHERE id = ?").bind(prior, listingId).run();
  await markListingSentToGuild(env, first, listingId, { channelId: channel, messageId: message });
  await appendDeliveryLog(env, { id: "prior", listingId, listingName: "Fixture", guildId: first, channelId: channel, messageId: message, method: "auto", environment: "production", status: "failed", httpStatus: 503, timestamp: prior });
  let edits = 0;
  t.mock.method(globalThis, "fetch", async (_input: RequestInfo | URL, init?: RequestInit) => {
    if (!init?.method || init.method === "GET") return Response.json({ flags: 32768, components: [{ type: 17, components: [{ type: 10, content: "# Fixture\n\n**Availability:** In Stock" }] }] });
    assert.equal(init.method, "PATCH");
    edits++;
    return Response.json({ id: message });
  });
  await ingestVerifiedStoreScan(env, origin, { authoritative: false, listings: [], source: "scrapling" });
  assert.equal(edits, 0);
  await ingestVerifiedStoreScan(env, origin, { authoritative: true, listings: [], source: "scrapling" });
  assert.equal(edits, 1);
  assert.equal((await getTrackedListingMessage(env, first, listingId))?.isSoldOutRendered, true);
});

test("homepage catalog is capped and keeps prices and presentation settings out of public polling", async (t) => {
  const db = createLocalD1();
  t.after(() => db.close());
  const env = { DB: db, PUBLIC_ORIGIN: origin };
  for (let n = 0; n < 11; n++) {
    const id = `${9000000 + n}`;
    await upsertListingRecord(env, id, {
      name: `Vehicle ${n}`, images: [`${origin}/media/listings/${id}/0`], price: { amount: 99, currency: "USD" },
    }, true, { firstSeenAtOverride: Date.now() + n });
  }
  const homeUrl = new URL("/api/public/home-listings", origin);
  const home = await handleApiRequest(new Request(homeUrl), env, homeUrl);
  const { listings, hasMoreArchive, catalogVersion } = await home!.json() as any;
  assert.equal(listings.length, 10);
  assert.equal(hasMoreArchive, true);
  assert.equal(listings[0].name, "Vehicle 10");
  assert.equal(listings[0].coverUrl, `/media/listings/9000010/0/cover/${catalogVersion}`);
  assert.equal(listings[0].price, undefined);
  const heartbeatUrl = new URL("/api/public/heartbeat", origin);
  const heartbeat = await handleApiRequest(new Request(heartbeatUrl), env, heartbeatUrl);
  assert.equal(heartbeat!.status, 200);
  const status = await heartbeat!.json() as any;
  assert.equal(status.catalogVersion, catalogVersion);
  assert.equal(status.pages, undefined);
  assert.equal(status.hero, undefined);
});

test("an exhausted database budget preserves public archive access while monitor and private data fail safely", async () => {
  const db = {
    prepare() { throw new Error("D1_ERROR: Your account has exceeded D1's free tier daily row read limit."); },
    batch() { throw new Error("Unreachable"); },
  };
  const ctx = { waitUntil() {} };
  const env = { DB: db, CRON_SECRET: "fixture", DISCORD_CLIENT_SECRET: secret };
  const sessionCookie = `everfall_session=${await createSessionToken(member, "manager", "", secret)}`;
  const read = (path: string, cookie = "") => app.fetch(new Request(`${origin}${path}`, { headers: { Cookie: cookie } }), env, ctx);

  const home = await read("/api/public/home-listings");
  assert.equal(home.status, 200);
  assert.match(home.headers.get("Cache-Control")!, /no-store/);
  const data = await home.json() as any;
  assert.equal(data.archiveFallback, true);
  assert.deepEqual(data.listings.map((listing: any) => listing.id), ["7815819", "7815813"]);
  assert.equal(data.listings.some((listing: any) => listing.isAvailable || listing.price !== undefined), false);
  const detail = await read("/api/public/history/7815819");
  assert.equal((await detail.json() as any).listing.images.length, 7);
  assert.equal((await read("/api/public/history/999999999")).status, 503);
  const session = await read("/api/session", sessionCookie);
  assert.equal((await session.json() as any).user.id, member);
  assert.equal((await read("/api/history")).status, 401);
  const history = await read("/api/history?q=seraph", sessionCookie);
  assert.equal((await history.json() as any).items[0].id, "7815819");
  assert.equal((await read("/api/listing-prices", sessionCookie)).status, 503);
  assert.equal((await read("/api/public/heartbeat")).status, 503);
  assert.equal((await (await read("/api/public/listings")).json() as any).archiveFallback, true);

  const syncRequest = (body: string) => new Request(`${origin}/cron`, {
    method: "POST", body,
    headers: { Authorization: "Bearer fixture", "Content-Type": "application/json" },
  });
  assert.equal((await app.fetch(syncRequest('{'), env, ctx)).status, 400);
  const failedSync = await app.fetch(syncRequest(JSON.stringify({ verifiedStoreSync: true, authoritative: true, listings: [] })), env, ctx);
  assert.equal(failedSync.status, 503);
  assert.deepEqual(await failedSync.json(), { error: "The archive database is temporarily unavailable." });
});

test("the latest successful public archive is saved without live stock, prices, or editor metadata", async (t) => {
  const db = createLocalD1();
  t.after(() => db.close());
  let saved: { value: string; metadata?: Record<string, string> } | undefined;
  const bucket = {
    async head() { return saved ? { customMetadata: saved.metadata } : null; },
    async put(_key: string, value: string, options: R2PutOptions) { saved = { value, metadata: options.customMetadata }; },
    async get() {
      if (!saved) return null;
      const response = new Response(saved.value);
      return { size: new TextEncoder().encode(saved.value).byteLength, body: response.body, arrayBuffer: () => response.arrayBuffer() };
    },
  };
  const work: Promise<unknown>[] = [];
  const ctx = { waitUntil(promise: Promise<unknown>) { work.push(promise); } };
  await ensureHistoricalKnownListingsPreserved({ DB: db }, origin);
  await upsertListingRecord({ DB: db }, listingId, { name: "Saved vehicle", price: { amount: 99, currency: "USD" } }, false);
  await setListingOverride({ DB: db }, listingId, { listingId, displayName: "Saved effective name", updatedBy: "fixture-editor", updatedAt: Date.now() });
  await upsertListingRecord({ DB: db }, "9000002", { name: "Still available" }, true);
  const route = `${origin}/api/public/home-listings`;
  const live = await app.fetch(new Request(route), { DB: db, MEDIA_BUCKET: bucket }, ctx);
  assert.equal(live.status, 200);
  await Promise.all(work);
  assert.ok(saved);
  assert.ok(!saved.value.includes("Still available") && !saved.value.includes('"price":') && !saved.value.includes('"updatedBy":'));
  const blockedDb = { prepare() { throw new Error("D1_ERROR: daily row read limit"); }, batch() { throw new Error("Unreachable"); } };
  const fallback = await app.fetch(new Request(route), { DB: blockedDb, MEDIA_BUCKET: bucket }, ctx);
  const parsed = await fallback.json() as any;
  assert.equal(parsed.archiveFallback, true);
  assert.equal(parsed.listings.find((item: any) => item.id === listingId)?.presentation.effective.name, "Saved effective name");
  assert.ok(parsed.listings.every((item: any) => item.isAvailable === false));
});

test("a revisioned cover shrinks the source and refreshes when the original is replaced", async () => {
  const codec = new URL("../../../node_modules/@jsquash/webp/codec/", import.meta.url);
  await initWebp(await WebAssembly.compile(await readFile(new URL("dec/webp_dec.wasm", codec))));
  await initListingCoverEncoder(await WebAssembly.compile(await readFile(new URL("enc/webp_enc.wasm", codec))));
  const width = 1000, height = 600;
  const pixels = new Uint8Array(width * height * 4).map((_, i) => (i * 11 + Math.floor(i / 127) * 43) % 256);
  const bytes = Uint8Array.from(jpeg.encode({ data: pixels, width, height }, 90).data);
  const resized = await encodeListingCover(bytes.buffer);
  assert.ok(resized && resized.byteLength < bytes.byteLength);
  assert.equal((await decodeListingImage(Uint8Array.from(resized).buffer)).width, 640);
  const id = "9000001";
  const files = new Map<string, { etag: string; bytes: Uint8Array; customMetadata?: Record<string, string> }>();
  const sourceKey = `media:${id}:0`;
  files.set(sourceKey, { etag: "first", bytes });
  const head = (key: string): R2Object | null => {
    const file = files.get(key);
    return file ? { key, etag: file.etag, size: file.bytes.byteLength, uploaded: new Date(), customMetadata: file.customMetadata } : null;
  };
  const bucket: R2Bucket = {
    async head(key) { return head(key); },
    async get(key) {
      const meta = head(key);
      if (!meta) return null;
      const body = new Response(Uint8Array.from(files.get(key)!.bytes));
      return { ...meta, body: body.body!, arrayBuffer: () => body.arrayBuffer() };
    },
    async put(key, data, options) { files.set(key, { etag: "derived", bytes: Uint8Array.from(data as Uint8Array), customMetadata: options?.customMetadata }); },
    async delete(key) { files.delete(key); },
  };
  const url = `${origin}/media/listings/${id}/0/cover/1`;
  const firstCover = await getListingCover(bucket, id, 0, new Request(url));
  assert.equal(firstCover.headers.get("etag"), '"cover-v2-first"');
  assert.equal(files.get(listingCoverKey(id, 0))?.customMetadata?.sourceEtag, "first");
  assert.equal((await getListingCover(bucket, id, 0, new Request(url, { headers: { "If-None-Match": '"cover-v2-first"' } }))).status, 304);
  files.set(sourceKey, { etag: "second", bytes });
  const secondCover = await getListingCover(bucket, id, 0, new Request(url.replace(/1$/, "2")));
  assert.equal(secondCover.headers.get("etag"), '"cover-v2-second"');
  files.delete(sourceKey);
  assert.equal((await getListingCover(bucket, id, 0, new Request(url))).status, 302);
});

test("manual Update Deployed Messages sends the same saved widget source as the embed preview", async (t) => {
  const db = createLocalD1();
  t.after(() => db.close());
  const revision = "a".repeat(64);
  const env = { DB: db, DISCORD_CLIENT_SECRET: secret, DISCORD_BOT_TOKEN: "fixture-bot", DISCORD_PRIMARY_ADMINISTRATOR: member, PUBLIC_ORIGIN: origin,
    MEDIA_BUCKET: {head: async (key: string) => key === "widget-artwork:source:"+listingId ? {customMetadata:{slot:"2",revision}} : null} };
  const images = [0,1,2,3].map(slot => origin+"/media/listings/"+listingId+"/"+slot);
  await upsertListingRecord(env, listingId, {name:"Fixture", images}, true);
  await setListingAvailability(env, listingId, false, 404);
  await setGuildConfig(env, first, {channelId:channel, roleIds:[member]});
  await markListingSentToGuild(env, first, listingId, {channelId:channel, messageId:message});
  const bundle = await getPresentationConfig(env);
  bundle.announcements.soldOut.galleryMode = "widget_slot";
  await setPresentationConfig(env,bundle);
  const cookie = "everfall_session="+await createSessionToken(member,"owner","",secret);
  const patches: any[] = [];
  t.mock.method(globalThis,"fetch",async (input: RequestInfo | URL,init?: RequestInit)=>{
    if(init?.method==="PATCH") {
      assert.equal(String(input),"https://discord.com/api/v10/channels/"+channel+"/messages/"+message);
      patches.push(JSON.parse(String(init.body)));
      return Response.json({id:message});
    }
    if(String(input).includes("discord.com")) return Response.json([]);
    throw new Error("Unexpected external request");
  });
  const endpoint = new URL("/api/admin/dispatch/edit",origin);
  const response = await handleApiRequest(new Request(endpoint,{method:"POST",headers:{Cookie:cookie,Origin:origin,"Content-Type":"application/json"},
    body:JSON.stringify({scope:"listing",listingId,guildIds:[first]})}),env,endpoint);
  assert.equal(response?.status,200);
  assert.equal(patches.length,1);
  const gallery = patches[0].components.find((component:any)=>component.type===17).components.find((component:any)=>component.type===12);
  assert.equal(gallery.items[0].media.url,origin+"/media/widget-photo-v2/"+listingId+"/"+revision+".png");
  assert.deepEqual(patches[0].allowed_mentions.roles,[]);
});

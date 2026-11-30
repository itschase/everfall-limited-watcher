import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import jpeg from "jpeg-js";
import { createSessionToken } from "../../admin";
import { handleApiRequest } from "../../api";
import { setCachedUserGuilds } from "../../d1";
import { decodeListingImage, initWebp } from "../../eventImage";
import { encodeListingCover, getListingCover, initListingCoverEncoder, listingCoverKey } from "../../listingCover";
import { appendDeliveryLog, getTrackedListingMessage, markListingSentToGuild, setGuildConfig, setListingAvailability, setListingOverride, upsertListingRecord } from "../../kv";
import { createLocalD1 } from "../../localD1";
import { ensureHistoricalKnownListingsPreserved, ingestVerifiedStoreScan } from "../../scraper";
import app from "../../index";

const origin = "https://watcher.example.test";
const listingId = "9000001";
const first = "111111111111111111";
const second = "222222222222222222";
const channel = "333333333333333333";
const message = "444444444444444444";
const member = "555555555555555555";
const secret = "fixture-secret";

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
    assert.equal(init?.method, "PATCH");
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
  assert.equal((await read("/api/public/listings")).status, 503);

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

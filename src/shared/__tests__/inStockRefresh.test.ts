import assert from "node:assert/strict";
import test from "node:test";
import { createLocalD1 } from "../../localD1";
import { getListingRecordById, getTrackedListingMessage, markListingSentToGuild, setGuildConfig, upsertListingRecord } from "../../kv";
import { ingestVerifiedStoreScan, persistQueuedStoreScan } from "../../scraper";

test("verified in-stock checks refresh tracked messages, including throttled writes and queued scans", async (t) => {
  const db = createLocalD1(":memory:");
  t.after(() => db.close());
  let now = 1_800_000_000_000;
  t.mock.method(Date, "now", () => now);
  const env = { DB: db, DISCORD_BOT_TOKEN: "fixture", PUBLIC_ORIGIN: "https://watcher.example.test" };
  const car = { id: "9000001", name: "Fixture vehicle", description: "Limited vehicle", url: "https://store.everfallcommunity.com/package/9000001", images: [] };
  await setGuildConfig(env, "111111111111111111", { channelId: "222222222222222222", roleIds: ["333333333333333333"], environment: "production" });
  await upsertListingRecord(env, car.id, car, true, { lastHttpStatus: 200 });
  await markListingSentToGuild(env, "111111111111111111", car.id, { channelId: "222222222222222222", messageId: "444444444444444444" });
  const patches: Array<{ url: string; body: any }> = [];
  let posts = 0;
  let failEdit = false;
  t.mock.method(globalThis, "fetch", async (input: any, init?: RequestInit) => {
    const url = String(input);
    if ((!init?.method || init.method === "GET") && url.endsWith("/messages/444444444444444444")) {
      return Response.json({ flags: 32768, components: [{ type: 17, components: [
        { type: 10, content: "# Fixture vehicle\n\n**Availability:** In Stock\n\n**Quantity:** Limited" },
      ] }] });
    }
    if (init?.method === "PATCH") {
      patches.push({ url, body: JSON.parse(String(init.body)) });
      return new Response(JSON.stringify({ id: "444444444444444444" }), { status: failEdit ? 403 : 200 });
    }
    if (init?.method === "POST" && url.includes("/messages")) posts++;
    return new Response("{}", { status: 404 });
  });
  const payload = { source: "scrapling" as const, authoritative: true, listings: [car] };
  now += 15 * 60_000;
  await ingestVerifiedStoreScan(env, env.PUBLIC_ORIGIN, payload);
  assert.equal(patches.length, 1);
  assert.match(patches[0].url, /channels\/222222222222222222\/messages\/444444444444444444$/);
  assert.match(JSON.stringify(patches[0].body), new RegExp(`<t:${Math.floor(now / 1000)}:f>`));
  assert.deepEqual(patches[0].body.allowed_mentions, { parse: [], roles: [], users: [], replied_user: false });
  assert.match(JSON.stringify(patches[0].body), /Quantity:\*\* Limited/);
  assert.equal((await getListingRecordById(env, car.id))?.lastVerifiedAt, now - 15 * 60_000, "Timestamp refresh must work even when the listing write is throttled");

  now += 15 * 60_000;
  await ingestVerifiedStoreScan(env, env.PUBLIC_ORIGIN, { ...payload, authoritative: false, cloudflareChallenge: true });
  assert.equal(patches.length, 1, "Blocked checks must preserve the verified embed timestamp");

  failEdit = true;
  await ingestVerifiedStoreScan(env, env.PUBLIC_ORIGIN, payload);
  assert.equal(patches.length, 2);
  assert.equal((await getTrackedListingMessage(env, "111111111111111111", car.id))?.updatedAt, now - 15 * 60_000);
  failEdit = false;
  now += 15 * 60_000;
  const result = { ...payload, httpStatus: 200, cloudflareChallenge: false, responseLength: 1000, targetUrl: car.url, durationMs: 100 };
  await persistQueuedStoreScan(env, { id: "fixture-scan", observedAt: now, source: "scrapling", result }, []);
  assert.equal(patches.length, 3, "The queued monitor must refresh existing messages and retry failed edits");
  assert.match(JSON.stringify(patches[2].body), new RegExp(`<t:${Math.floor(now / 1000)}:f>`));
  await persistQueuedStoreScan(env, { id: "older-scan", observedAt: now - 60_000, source: "scrapling", result }, []);
  assert.equal(patches.length, 3, "Older scans must not rewind an embed");
  assert.equal(posts, 0, "Refreshing tracked announcements must never repost them");
});

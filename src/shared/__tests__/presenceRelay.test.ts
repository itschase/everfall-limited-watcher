import test from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { handleApiRequest } from "../../api";
import { createLocalD1 } from "../../localD1";
import { setMonitorStateValue } from "../../d1";
import { setMonitorStatus } from "../../kv";
import { buildDiscordStorePresence, normalizeRichPresenceConfig } from "../richPresence";
import { getStoreMonitoringHealth, getStoreCheckTiming } from "../storeMonitoring";

const scope = "ef-limited-presence:v1:GET:/api/bot/discord-activity";
const token = "fixture-token-not-for-discord";
const url = new URL("https://portal.example.test/api/bot/discord-activity");
function proof(secret = token, issued = Math.floor(Date.now()/1000)) {
  return "PresenceRelay " + issued + "." + createHmac("sha256", secret).update(scope + ":" + issued).digest("hex");
}
const request = (authorization?: string) => new Request(url, { headers: authorization ? { Authorization: authorization } : {} });

test("relay rejects invalid, expired, and raw token credentials before any database access", async () => {
  const env = { DISCORD_BOT_TOKEN: token, get DB(): never { throw new Error("must not touch D1"); } };
  for (const a of [undefined, "Bot " + token, proof("wrong"), proof(token, Math.floor(Date.now()/1000)-91)]) {
    const response = await handleApiRequest(request(a), env, url);
    assert.equal(response?.status, 401);
  }
});

test("new verified Scrapling data uses dashboard formatting verbatim and does not wake the Gateway", async () => {
  const db = createLocalD1();
  const env = { DB: db, DISCORD_BOT_TOKEN: token, PUBLIC_ORIGIN: url.origin, RICH_PRESENCE_GATEWAY: {
    idFromName() { assert.fail("legacy Gateway was woken"); },
  }};
  const config = normalizeRichPresenceConfig({
    enabled:true, automaticStoreStatus:false, status:"dnd", activityType:"watching",
    activityName:"Store Watch | {check_source}", activityState:"{last_check_line}",
    showSeconds:true, timeFormat:"24h", timezone:"America/New_York",
    webhookButtonLabel:"Do not expose raw settings",
  });
  await setMonitorStateValue(db, "bot_rich_presence_config", config);
  for (const checkedAt of [Date.now()-30*60_000, Date.now()-60_000]) {
    const monitor = {checkedAt,lastSuccessAt:checkedAt,authoritative:true,listingCount:0,lastSource:"scrapling" as const};
    await setMonitorStatus({ DB:db }, monitor);
    const result = await handleApiRequest(request(proof()), env, url);
    assert.equal(result?.status,200);
    assert.match(result!.headers.get("Cache-Control") ?? "", /no-store/);
    const body = await result!.json() as any;
    const timing = getStoreCheckTiming(monitor, 1_800_000);
    const formatted = buildDiscordStorePresence(config, { ...timing, lastCheckSource:"scrapling",
      storeMonitoringState:getStoreMonitoringHealth(timing).state });
    assert.deepEqual(body.presence, {status:"dnd",activities:[{type:3,name:formatted.activity?.name,state:formatted.activity?.state}],since:null,afk:false});
    assert.equal(body.lastCheckedAt,checkedAt);
    assert.match(body.presence.activities[0].name,/Scrapling/);
    assert.doesNotMatch(JSON.stringify(body),/Do not expose raw settings|fixture-token|activityName/);
  }
  await setMonitorStateValue(db, "bot_rich_presence_config", {...config,enabled:false});
  const legacyOff = { ...env, EF_PRESENCE_RELAY_LEGACY: "false", GATEWAY_TOKEN: relayKey };
  assert.equal((await handleApiRequest(request(proof()),legacyOff,url))?.status,401);
  const disabled = await handleApiRequest(request(proofV2("GET")),legacyOff,url);
  assert.deepEqual((await disabled!.json() as any).presence.activities,[]);
});

const relayKey = "a".repeat(64);
const previousKey = "b".repeat(64);
function proofV2(method: "GET" | "HEAD", key = relayKey, stamp = Math.floor(Date.now() / 1000)) {
  return "PresenceRelayV2 " + stamp + "." +
    createHmac("sha256", key).update("ef-limited-presence:v2:" + method + ":/api/bot/discord-activity:" + stamp).digest("hex");
}

test("website pairing is method-bound and independent of the bot token; verification does not touch D1", async () => {
  const env = { GATEWAY_TOKEN: relayKey, DISCORD_BOT_TOKEN: token, get DB(): never { throw new Error("must not touch D1"); } };
  const head = async (authorization: string, overrides = {}) =>
    handleApiRequest(new Request(url, { method: "HEAD", headers: { Authorization: authorization } }), { GATEWAY_TOKEN: relayKey, ...overrides, get DB(): never { throw new Error("must not touch D1"); } }, url);
  const directHead = (authorization: string) => handleApiRequest(new Request(url, { method: "HEAD", headers: { Authorization: authorization } }), env, url);
  const accepted = await directHead(proofV2("HEAD"));
  assert.equal(accepted?.status, 204);
  assert.equal(await accepted?.text(), "");
  assert.equal(accepted?.headers.get("Cache-Control"), "no-store");
  for (const p of [proofV2("GET"), proofV2("HEAD", token), proofV2("HEAD", relayKey, Math.floor(Date.now() / 1000) - 91), proof(), "Bearer " + relayKey]) {
    assert.equal((await directHead(p))?.status, 401);
  }
  assert.equal((await handleApiRequest(request(proofV2("HEAD")), env, url))?.status, 401);
  assert.equal((await handleApiRequest(request(proof()), { GATEWAY_TOKEN: relayKey, DISCORD_BOT_TOKEN: token, EF_PRESENCE_RELAY_LEGACY: "true" }, url))?.status, 401);
  assert.equal((await head(proofV2("HEAD", previousKey), { GATEWAY_TOKEN_PREVIOUS: previousKey }))?.status, 204);
  assert.equal((await head(proofV2("HEAD", previousKey)))?.status, 401);
});


test("the Windows bot relay sends the verified drop count, then restores its monitoring activity", async () => {
  const db = createLocalD1();
  const checkedAt = Date.now()-1000;
  const monitor = { checkedAt, lastSuccessAt:checkedAt, authoritative:true, listingCount:2 };
  const timing = getStoreCheckTiming(monitor, 120_000);
  let availableIds = ["7872442", "7872444"];
  let queueTiming = timing;
  const env = { DB: db, GATEWAY_TOKEN:relayKey, PUBLIC_ORIGIN:url.origin, RELEASE_QUEUE:{
    idFromName: () => "fixture",
    get: () => ({ fetch: async () => Response.json({ ready:true, timing:queueTiming, availableIds }) }),
  }};
  await setMonitorStateValue(db, "bot_rich_presence_config", normalizeRichPresenceConfig({ enabled:true }));
  await setMonitorStatus({ DB:db }, monitor);
  async function getPresence() {
    const result = await handleApiRequest(request(proofV2("GET")), env, url);
    assert.equal(result?.status, 200);
    return (await result!.json() as { presence: { status:string; activities:Array<{ name:string; type:number; state?:string }> } }).presence;
  }
  assert.deepEqual((await getPresence()).activities, [{type:3,name:"🔥 2 NEW LIMITEDS",state:"store.everfallcommunity.com"}]);
  availableIds=["7872442"];
  assert.equal((await getPresence()).activities[0].name, "🔥 1 NEW LIMITED");
  queueTiming={...timing,lastCheckedAt:checkedAt-1000};
  assert.doesNotMatch((await getPresence()).activities[0].name, /NEW LIMITED/);
  queueTiming=timing;
  availableIds=[];
  assert.doesNotMatch((await getPresence()).activities[0].name, /NEW LIMITED/);
});

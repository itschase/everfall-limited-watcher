import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { RichPresenceGateway } from "../../richPresenceGateway";
import { DEFAULT_RICH_PRESENCE_CONFIG } from "../richPresence";
import { createLocalD1 } from "../../localD1";
import { getMonitorStateValue, setMonitorStateValue } from "../../d1";

function storageHarness(entries: Array<[string, unknown]> = []) {
  const values = new Map(entries);
  const alarms: number[] = [];
  const writes: string[] = [];
  return {
    values, alarms, writes,
    state: { storage: {
      async get<T>(key: string) { return values.get(key) as T | undefined; },
      async put<T>(key: string, value: T) { writes.push(key); values.set(key, structuredClone(value)); },
      async setAlarm(time: number | Date) { alarms.push(Number(time)); },
      async deleteAlarm() { alarms.length = 0; },
    } },
  };
}

test("a cold configuration failure retains an alarm for recovery", async () => {
  const harness = storageHarness();
  const gateway = new RichPresenceGateway(harness.state, { DISCORD_PROFILE_ACTIVITY_PAUSED: "false" });
  const response = await gateway.fetch(new Request("https://presence.internal/ensure", { method: "POST" }));
  assert.equal(response.status, 200);
  assert.match((await response.json() as { error: string }).error, /D1 database binding/);
  assert.ok(harness.alarms.at(-1)! > Date.now());
  await gateway.alarm();
  assert.equal(harness.alarms.length, 2, "the alarm re-arms while configuration remains unavailable");
});

test("disabled presence skips monitoring reads and never restores a connected flag", async () => {
  const harness = storageHarness([
    ["rich_presence_status", { connected: true, activity: null }],
    ["rich_presence_config_backup", { ...DEFAULT_RICH_PRESENCE_CONFIG, enabled: false }],
  ]);
  const gateway = new RichPresenceGateway(harness.state, {});
  const response = await gateway.fetch(new Request("https://presence.internal/sync", { method: "POST" }));
  assert.equal((await response.json() as { connected: boolean }).connected, false);
  assert.equal(harness.alarms.length, 0);
  assert.ok(!harness.writes.includes("store_monitoring_timing"));
});

test("resuming uses JSON v10 and a healthy socket survives periodic alarms", async () => {
  const originalSocket = globalThis.WebSocket;
  const originalNow = Date.now;
  let now = originalNow();
  const sockets: Socket[] = [];
  class Socket extends EventTarget {
    static CONNECTING = 0;
    static OPEN = 1;
    static CLOSING = 2;
    static CLOSED = 3;
    readyState = Socket.OPEN;
    constructor(readonly url: string) { super(); sockets.push(this); }
    send() {}
    close() { this.readyState = Socket.CLOSED; }
  }
  globalThis.WebSocket = Socket as unknown as typeof WebSocket;
  Date.now = () => now;
  const harness = storageHarness([
    ["rich_presence_config_backup", { ...DEFAULT_RICH_PRESENCE_CONFIG, enabled: true }],
    ["rich_presence_gateway_session", { sessionId: "session", sequence: 7, resumeGatewayUrl: "wss://gateway.example/" }],
  ]);
  try {
    const gateway = new RichPresenceGateway(harness.state, { DISCORD_BOT_TOKEN: "test", DISCORD_PROFILE_ACTIVITY_PAUSED: "false" });
    await gateway.fetch(new Request("https://presence.internal/ensure", { method: "POST" }));
    assert.equal(sockets[0].url, "wss://gateway.example/?v=10&encoding=json");
    now += 11 * 60_000;
    await gateway.alarm();
    assert.equal(sockets.length, 1);
    assert.equal(sockets[0].readyState, Socket.OPEN);
  } finally {
    Date.now = originalNow;
    globalThis.WebSocket = originalSocket;
  }
});

test("pausing Discord profile activity clears stale connection state without overwriting saved preferences", async (t) => {
  const config = { ...DEFAULT_RICH_PRESENCE_CONFIG, enabled: true };
  const harness = storageHarness([
    ["rich_presence_status", { connected: true, activity: "Watching", lastHeartbeatAt: Date.now() }],
    ["rich_presence_config_backup", config],
  ]);
  t.mock.method(globalThis, "WebSocket", () => { throw new Error("No outbound Gateway should open"); });
  const gateway = new RichPresenceGateway(harness.state, {
    DISCORD_PROFILE_ACTIVITY_PAUSED: "true", DISCORD_BOT_TOKEN: "fixture",
  });
  const response = await gateway.fetch(new Request("https://presence.internal/status"));
  assert.equal(response.status, 200);
  const status = await response.json() as { connected: boolean; lastHeartbeatAt: number | null; error: string | null };
  assert.equal(status.connected, false);
  assert.equal(status.lastHeartbeatAt, null);
  assert.equal(status.error, null);
  assert.equal(harness.alarms.length, 0);
  assert.equal(harness.writes.includes("rich_presence_config_backup"), false);
  assert.deepEqual(harness.values.get("rich_presence_config_backup"), config);
});

test("an explicitly queued status card can publish without a profile WebSocket", async (t) => {
  const db = createLocalD1(":memory:");
  t.after(() => db.close());
  const config = { ...DEFAULT_RICH_PRESENCE_CONFIG, enabled: true, webhookCardEnabled: true, webhookTitle: "Store status" };
  await setMonitorStateValue(db, "bot_rich_presence_config", config, Date.now());
  await setMonitorStateValue(db, "bot_rich_presence_webhook", {
    requestId: "card-1", action: "sync", requestedAt: Date.now(), processedRequestId: null,
  }, Date.now());
  const harness = storageHarness();
  const opened = t.mock.method(globalThis, "WebSocket", () => { throw new Error("Unexpected Gateway"); });
  const fetchMock = t.mock.method(globalThis, "fetch", async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(String(input));
    assert.equal(url.hostname, "discord.com");
    assert.equal(init?.method, "POST");
    return Response.json({ id: "123456789012345678" });
  });
  const gateway = new RichPresenceGateway(harness.state, {
    DB: db, DISCORD_PROFILE_ACTIVITY_PAUSED: "true", DISCORD_BOT_TOKEN: "fixture",
    DISCORD_STATUS_WEBHOOK_URL: "https://discord.com/api/webhooks/123456789012345678/mock-token",
  });
  await gateway.fetch(new Request("https://presence.internal/sync", { method: "POST" }));
  assert.equal(opened.mock.callCount(), 0);
  assert.equal(fetchMock.mock.callCount(), 1);
  const receipt = await getMonitorStateValue<{ messageId: string; processedRequestId: string }>(db, "bot_rich_presence_webhook");
  assert.equal(receipt?.messageId, "123456789012345678");
  assert.equal(receipt?.processedRequestId, "card-1");
});

test("the optional gateway stays off when the deployment pause flag is absent or invalid", async (t) => {
  const opened = t.mock.method(globalThis, "WebSocket", () => { throw new Error("Unexpected Gateway"); });
  for (const flag of [undefined, "", "FALSE", "maybe"]) {
    const harness = storageHarness([
      ["rich_presence_config_backup", { ...DEFAULT_RICH_PRESENCE_CONFIG, enabled: true }],
      ["rich_presence_status", { connected: true, activity: "Watching", lastHeartbeatAt: Date.now() }],
    ]);
    const gateway = new RichPresenceGateway(harness.state, {
      DISCORD_PROFILE_ACTIVITY_PAUSED: flag, DISCORD_BOT_TOKEN: "fixture",
    });
    await gateway.alarm();
    const response = await gateway.fetch(new Request("https://presence.internal/status"));
    assert.equal((await response.json() as { connected: boolean }).connected, false, String(flag));
    assert.equal(harness.alarms.length, 0, String(flag));
    assert.ok(!harness.writes.includes("store_monitoring_timing"), String(flag));
  }
  assert.equal(opened.mock.callCount(), 0);
});

test("checked-in Worker deployments keep optional Discord activity paused", () => {
  const config = readFileSync(new URL("../../../wrangler.toml", import.meta.url), "utf8");
  const sections = config.split(/^\[/m).map((section) => section.split(/\r?\n/));
  for (const name of ["vars]", "env.staging.vars]"]) {
    const section = sections.find(([header]) => header?.trim() === name);
    assert.ok(section, name);
    const pause = section.filter((line) => /^\s*DISCORD_PROFILE_ACTIVITY_PAUSED\s*=/.test(line));
    assert.deepEqual(pause.map((line) => line.trim()), ['DISCORD_PROFILE_ACTIVITY_PAUSED = "true"'], name);
  }
});

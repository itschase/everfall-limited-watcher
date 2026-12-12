import { verifiedQueueDropCount } from "../../releaseQueueClient";
import { buildDiscordPresencePacket as makePresencePacket } from "../richPresence";
import { getStoreCheckTiming as dropTiming } from "../storeMonitoring";
import test from "node:test";
import assert from "node:assert/strict";
import { createLocalD1 } from "../../localD1";
import { getMonitorStateValue, setMonitorStateValue } from "../../d1";
import { createSessionToken } from "../../admin";
import { handleApiRequest } from "../../api";
import { RichPresenceGateway } from "../../richPresenceGateway";
import { getMonitorStatus, setMonitorStatus, upsertListingRecord } from "../../kv";
import { getStoreCheckTiming, getStoreMonitoringHealth } from "../storeMonitoring";
import {
  buildDiscordStorePresence,
  buildRichPresenceActivity,
  buildRichPresenceWebhookPayload,
  DEFAULT_RICH_PRESENCE_CONFIG,
  defaultPresencePhaseLayout,
  normalizeRichPresenceConfig,
  validateRichPresenceConfig,
} from "../richPresence";

test("Rich Presence is disabled by default and rejects unsafe or unknown configuration", () => {
  assert.equal(buildRichPresenceActivity(DEFAULT_RICH_PRESENCE_CONFIG, {}), null);
  const normalized = normalizeRichPresenceConfig({ enabled: true, status: "invalid" });
  assert.equal(normalized.enabled, true);
  assert.equal(normalized.status, DEFAULT_RICH_PRESENCE_CONFIG.status);

  const errors = validateRichPresenceConfig({
    ...DEFAULT_RICH_PRESENCE_CONFIG,
    enabled: true,
    activityName: "Watching {untrusted_token}",
    activityType: "streaming",
    streamUrl: "http://example.com/live",
    webhookButtonLabel: "Visit",
    webhookButtonUrl: "",
  });
  assert.match(errors.join(" "), /Twitch or YouTube HTTPS URL/);
  assert.match(errors.join(" "), /Unknown template variable/);
  assert.match(errors.join(" "), /Set both a webhook button label/);
});

test("phase activities honor saved priority, release timing, hidden states, and monitoring failures", () => {
  const now = Date.parse("2026-12-01T19:00:00Z");
  const config = normalizeRichPresenceConfig({
    ...DEFAULT_RICH_PRESENCE_CONFIG, enabled: true, activitySettingsLocked: true, releaseDisplayMinutes: 5,
    phaseOrder: ["history_pending", "release_announced", "sending_alerts", "alert_delivery_issue", "check_due"],
    phaseLayouts: {
      history_pending: { ...defaultPresencePhaseLayout("history_pending"), mode: "hidden", status: "dnd" },
      release_announced: {
        ...defaultPresencePhaseLayout("release_announced"), mode: "custom", activityType: "watching",
        activityName: "{release_name}", activityState: "{alerts_sent}/{alert_destinations} · {phase}",
      },
      verification_failed: {
        ...defaultPresencePhaseLayout("verification_failed"), mode: "custom", status: "invisible", activityState: "Waiting for verification",
      },
    },
  });
  assert.deepEqual(validateRichPresenceConfig(config), []);
  assert.equal(config.activitySettingsLocked, true);
  const snapshot = {
    now, lastCheckedAt: now - 60_000, scheduledIntervalMs: 30 * 60_000,
    storeMonitoringState: "verification_successful" as const, historyPending: true,
    release: { phase: "release_announced" as const, listingId: "123", listingName: "Fixture release", sent: 2, total: 2, updatedAt: now - 30_000 },
  };
  assert.deepEqual(buildDiscordStorePresence(config, snapshot), { phase: "history_pending", status: "dnd", activity: null });
  const announced = buildDiscordStorePresence(config, { ...snapshot, historyPending: false });
  assert.equal(announced.phase, "release_announced");
  assert.deepEqual(announced.activity, { name: "Fixture release", type: "watching", state: "2/2 · Release announced" });
  assert.equal(buildDiscordStorePresence(config, { ...snapshot, historyPending: false, now: now + 5 * 60_000 }).phase, "verified");
  const failed = buildDiscordStorePresence(config, { ...snapshot, storeMonitoringState: "verification_blocked" });
  assert.equal(failed.phase, "verification_failed");
  assert.equal(failed.status, "invisible");
  assert.equal(failed.activity?.state, "Waiting for verification");
  assert.equal(buildDiscordStorePresence(config, { ...snapshot, monitoringUnavailable: true }).phase, "unavailable");
  assert.equal(buildDiscordStorePresence(config, { ...snapshot, storeMonitoringState: "data_stale" }).phase, "check_overdue");
});

test("activity templates render current listing and check timing without allowing mentions", () => {
  const now = 1_800_000_000_000;
  const activity = buildRichPresenceActivity(
    {
      ...DEFAULT_RICH_PRESENCE_CONFIG,
      enabled: true,
      activityName: "Watching {latest_listing}",
      activityState: "{available_count} in stock; checked {time_since_check} ago",
    },
    {
      now,
      lastCheckedAt: now - 125_000,
      scheduledIntervalMs: 7 * 60_000,
      availableCount: 7,
      latestListing: { name: "@everyone Seraph GTS", isAvailable: true },
    },
  );

  assert.deepEqual(activity, {
    name: "Watching @\u200beveryone Seraph GTS",
    type: "watching",
    state: "7 in stock; checked 2m 5s ago",
  });
});

test("check clocks handle Eastern daylight saving, fixed EST, UTC, formats and missing checks", () => {
  const config = { ...DEFAULT_RICH_PRESENCE_CONFIG, enabled: true, activityName: "Last Checked: {last_checked_at}", activityState: "{last_checked_date} · {check_source} · {next_check_at}" };
  const winter = { lastCheckedAt: Date.parse("2026-11-29T17:04:05Z"), scheduledIntervalMs: 7 * 60_000, lastCheckSource: "scrapling" };
  assert.equal(buildRichPresenceActivity(config, winter)?.name, "Last Checked: 12:04 PM EST");
  assert.match(buildRichPresenceActivity(config, winter)!.state!, /Nov 29, 2026 · Scrapling · 12:11 PM EST/);
  const summer = { ...winter, lastCheckedAt: Date.parse("2026-07-29T17:04:05Z") };
  assert.equal(buildRichPresenceActivity(config, summer)?.name, "Last Checked: 1:04 PM EDT");
  assert.equal(buildRichPresenceActivity({ ...config, timeZone: "Etc/GMT+5" }, summer)?.name, "Last Checked: 12:04 PM EST");
  assert.equal(buildRichPresenceActivity({ ...config, timeZone: "UTC", timeFormat: "24h", showSeconds: true }, winter)?.name, "Last Checked: 17:04:05 UTC");
  assert.equal(buildRichPresenceActivity(config, {})?.name, "Last Checked: Not checked");
  assert.match(validateRichPresenceConfig({ ...config, timeZone: "Invalid/Zone", timeFormat: "bad" }).join(" "), /time zone/);
});

test("webhook cards include relative timing and an optional link button", () => {
  const lastCheckedAt = 1_800_000_000_000;
  const payload = buildRichPresenceWebhookPayload(
    {
      ...DEFAULT_RICH_PRESENCE_CONFIG,
      webhookCardEnabled: true,
      webhookTimestampMode: "next-check",
      webhookButtonLabel: "Open status",
      webhookButtonUrl: "https://example.com/status",
    },
    {
      now: lastCheckedAt,
      lastCheckedAt,
      scheduledIntervalMs: 7 * 60_000,
      latestListing: { name: "Seraph GTS" },
    },
  ) as {
    embeds: Array<{ fields: Array<{ value: string }> }>;
    components: Array<{ components: Array<{ label: string; url: string }> }>;
  };

  assert.equal(payload.embeds[0].fields[0].value, `<t:${lastCheckedAt / 1000 + 420}:R>`);
  assert.deepEqual(payload.components[0].components[0], {
    type: 2,
    style: 5,
    label: "Open status",
    url: "https://example.com/status",
  });
});

test("Durable Object stays disabled without opening a Gateway connection", async () => {
  const db = createLocalD1(":memory:");
  const values = new Map<string, unknown>();
  let alarmCount = 0;
  try {
    const gateway = new RichPresenceGateway(
      {
        storage: {
          async get<T>(key: string) {
            return values.get(key) as T | undefined;
          },
          async put<T>(key: string, value: T) {
            values.set(key, value);
          },
          async setAlarm() {
            alarmCount++;
          },
          async deleteAlarm() {
            alarmCount = 0;
          },
        },
      },
      { DB: db },
    );
    const response = await gateway.fetch(
      new Request("https://presence.internal/ensure", { method: "POST" }),
    );
    const status = (await response.json()) as {
      connected: boolean;
      lastHeartbeatAt: number | null;
      error: string | null;
    };
    assert.equal(response.status, 200);
    assert.equal(status.connected, false);
    assert.equal(status.lastHeartbeatAt, null);
    assert.equal(status.error, null);
    assert.equal(alarmCount, 0);
  } finally {
    db.close();
  }
});

test("an unavailable presence updater cannot discard a recorded store check", async () => {
  const db = createLocalD1(":memory:");
  const env = { DB: db, RICH_PRESENCE_GATEWAY: { idFromName: () => "fixture", get: () => ({ fetch: async () => { throw new Error("Unavailable"); } }) } };
  try {
    await setMonitorStatus(env, { checkedAt: 1_800_000_000_000, lastSource: "scrapling", listingCount: 0, authoritative: false });
    assert.equal((await getMonitorStatus(env))?.checkedAt, 1_800_000_000_000);
    assert.equal((await getMonitorStatus(env))?.authoritative, false);
  } finally { db.close(); }
});

test("store monitoring uses the configured cadence and preserves the last successful verification", () => {
  const now = 1_800_000_000_000;
  const interval = 30 * 60_000;
  const timing = getStoreCheckTiming({ checkedAt: now, authoritative: true }, interval);
  assert.equal(timing.lastSuccessAt, now);
  assert.equal(getStoreMonitoringHealth(timing, now + 44 * 60_000).state, "verification_successful");
  assert.equal(getStoreMonitoringHealth(timing, now + 46 * 60_000).state, "data_stale");
  const failed = getStoreCheckTiming({ checkedAt: now + interval, lastSuccessAt: now, authoritative: false }, interval);
  assert.notEqual(failed.lastCheckedAt, failed.lastSuccessAt);
  assert.equal(getStoreMonitoringHealth(failed, now + interval).state, "verification_blocked");
});

test("Durable Object updates Discord presence and waits for a fresh verification after storage fails", async () => {
  const db = createLocalD1(":memory:");
  const values = new Map<string, unknown>();
  const sockets: Array<{
    readyState: number;
    sent: Array<{ op: number; d: unknown }>;
    open(): void;
    receive(payload: unknown): void;
    close(code?: number, reason?: string): void;
  }> = [];
  const originalWebSocket = globalThis.WebSocket;
  const originalFetch = globalThis.fetch;
  const originalNow = Date.now;
  class MockGatewaySocket extends EventTarget {
    static CONNECTING = 0;
    static OPEN = 1;
    static CLOSING = 2;
    static CLOSED = 3;
    readyState = MockGatewaySocket.CONNECTING;
    sent: Array<{ op: number; d: unknown }> = [];

    constructor(_url: string) {
      super();
      sockets.push(this);
    }

    open() {
      this.readyState = MockGatewaySocket.OPEN;
      this.dispatchEvent(new Event("open"));
    }

    receive(payload: unknown) {
      const event = new Event("message");
      Object.defineProperty(event, "data", { value: JSON.stringify(payload) });
      this.dispatchEvent(event);
    }

    send(value: string) {
      this.sent.push(JSON.parse(value) as { op: number; d: unknown });
    }

    close(code = 1000, reason = "") {
      this.readyState = MockGatewaySocket.CLOSED;
      const event = new Event("close");
      Object.defineProperties(event, {
        code: { value: code },
        reason: { value: reason },
      });
      this.dispatchEvent(event);
    }
  }

  globalThis.WebSocket = MockGatewaySocket as unknown as typeof WebSocket;
  globalThis.fetch = (async () => { throw new Error("Presence must not fetch cached public endpoints"); }) as typeof fetch;
  let now = originalNow();
  Date.now = () => now;
  const prepare = db.prepare.bind(db);
  let dbUnavailable = false;
  db.prepare = (sql: string) => {
    if (dbUnavailable) throw new Error("D1_ERROR: daily row read limit");
    return prepare(sql);
  };

  try {
    await upsertListingRecord({ DB: db }, "7815819", { name: "Seraph GTS" }, true);
    await setMonitorStatus({ DB: db }, { checkedAt: Date.now() - 60_000, listingCount: 1, authoritative: true, lastSource: "scrapling", listingSummary: { total: 1, available: 1, soldOut: 0 } });
    await setMonitorStateValue(db, "bot_rich_presence_config", {
      ...DEFAULT_RICH_PRESENCE_CONFIG,
      enabled: true,
      automaticStoreStatus: false,
      activityName: "Watching {latest_listing}",
      activityState: "Checked {time_since_check} ago",
      activityType: "watching",
    });
    const state = {
      storage: {
        async get<T>(key: string) {
          return values.get(key) as T | undefined;
        },
        async put<T>(key: string, value: T) {
          values.set(key, value);
        },
        async setAlarm() {},
        async deleteAlarm() {},
      },
    };
    const gatewayEnv = {
      DISCORD_PROFILE_ACTIVITY_PAUSED: "false",
      DB: db,
      DISCORD_BOT_TOKEN: "test-bot-token",
      DISCORD_STATUS_WEBHOOK_URL: "invalid-optional-webhook",
      PUBLIC_ORIGIN: "https://portal.example",
    };
    const gateway = new RichPresenceGateway(state, gatewayEnv);
    await gateway.fetch(
      new Request("https://presence.internal/ensure", { method: "POST" }),
    );
    assert.equal(sockets.length, 1);
    const socket = sockets[0];
    socket.open();
    socket.receive({ op: 10, d: { heartbeat_interval: 60_000 } });
    await new Promise((resolve) => setTimeout(resolve, 0));
    assert.ok(socket.sent.some((payload) => payload.op === 2));
    socket.receive({
      op: 0,
      t: "READY",
      s: 7,
      d: { session_id: "test-session", resume_gateway_url: "wss://gateway.example" },
    });
    for (let attempt = 0; attempt < 20; attempt++) {
      if (socket.sent.some((payload) => payload.op === 3)) break;
      await new Promise((resolve) => setTimeout(resolve, 5));
    }
    const presence = socket.sent.find((payload) => payload.op === 3)?.d as {
      activities: Array<{ name: string; type: number }>;
    };
    assert.deepEqual(presence.activities, [
      { name: "Watching Seraph GTS", type: 3, state: "Checked 1m 0s ago" },
    ]);
    await setMonitorStateValue(db, "bot_rich_presence_config", {
      ...DEFAULT_RICH_PRESENCE_CONFIG, enabled: true,
      activityName: "Last Checked: {last_checked_at}", activityState: "{check_source} · {monitor_status}",
    });
    now += 6_000;
    const eventEnv = { DB: db, RICH_PRESENCE_GATEWAY: {
      idFromName: () => "singleton", get: () => ({ fetch: (request: RequestInfo) => gateway.fetch(new Request(request)) }),
    } };
    await setMonitorStatus(eventEnv, { checkedAt: now, lastSuccessAt: now, authoritative: true, listingCount: 1, lastSource: "scrapling" });
    const presences = () => socket.sent.filter(item => item.op === 3).map(item => item.d as {
      status: string; activities: Array<{ name: string; type: number; state: string }>;
    });
    const afterScrapling = presences();
    assert.equal(afterScrapling.at(-1)?.status, "online");
    assert.match(afterScrapling.at(-1)!.activities[0].state, /^Watching Everfall Store · Last check .+ E[DS]T$/);
    await setMonitorStatus(eventEnv, { checkedAt: now + 1, lastSuccessAt: now, authoritative: false, listingCount: 1, lastSource: "manual" });
    assert.equal(socket.sent.filter(item => item.op === 3).length, afterScrapling.length);
    now += 6_000;
    await gateway.alarm();
    assert.equal(presences().at(-1)?.status, "idle");
    assert.match(presences().at(-1)!.activities[0].state, /^Live updates unavailable · Last check /);

    now += 6_000;
    const lastCheckedAt = now;
    await setMonitorStatus(eventEnv, { checkedAt: now, lastSuccessAt: now, authoritative: true, listingCount: 1 });
    assert.equal(presences().at(-1)?.status, "online");
    await setMonitorStateValue(db, "bot_rich_presence_config", {
      ...DEFAULT_RICH_PRESENCE_CONFIG, enabled: true, activitySettingsLocked: true,
      phaseLayouts: { unavailable: {
        ...defaultPresencePhaseLayout("unavailable"), mode: "custom", activityState: "Stand by · {last_check_line}",
      } },
    });
    await gateway.fetch(new Request("https://presence.internal/sync", { method: "POST" }));
    now += 6_000;
    dbUnavailable = true;
    await gateway.alarm();
    assert.equal(presences().at(-1)?.status, "idle");
    assert.match(presences().at(-1)!.activities[0].state, /^Stand by · Last check /);
    const heartbeatUrl = new URL("https://portal.example/api/public/heartbeat");
    const getHeartbeat = () => handleApiRequest(new Request(heartbeatUrl), eventEnv, heartbeatUrl);
    const outage = await getHeartbeat();
    assert.equal(outage?.status, 503);
    assert.match(outage!.headers.get("Cache-Control")!, /no-store/);
    const fallback = await outage!.json() as any;
    assert.equal(fallback.monitorHealth.label, "Temporarily unavailable");
    assert.equal(fallback.lastCheckedAt, lastCheckedAt);
    assert.equal(fallback.lastSuccessAt, lastCheckedAt);
    assert.equal(fallback.availableCount, undefined);
    assert.doesNotMatch(JSON.stringify(fallback), /daily row read limit/);
    const restored = new RichPresenceGateway(state, gatewayEnv);
    const saved = await restored.fetch(new Request("https://presence.internal/monitoring"));
    assert.equal((await saved.json() as any).timing.lastCheckedAt, lastCheckedAt);
    await restored.fetch(new Request("https://presence.internal/ensure", { method: "POST" }));
    assert.equal(sockets.length, 2, "a restarted gateway can reconnect while the database is unavailable");
    sockets[1].open();
    sockets[1].receive({ op: 10, d: { heartbeat_interval: 60_000 } });
    sockets[1].receive({ op: 0, t: "RESUMED", s: 8, d: {} });
    for (let attempt = 0; attempt < 20 && !sockets[1].sent.some(item => item.op === 3); attempt++) {
      await new Promise(resolve => setTimeout(resolve, 5));
    }
    assert.match(JSON.stringify(sockets[1].sent.find(item => item.op === 3)?.d), /Stand by · Last check/);

    now += 6_000;
    dbUnavailable = false;
    await gateway.alarm();
    assert.equal(presences().at(-1)?.status, "idle");
    assert.equal((await (await getHeartbeat())!.json() as any).monitorHealth.label, "Temporarily unavailable");
    now += 6_000;
    await setMonitorStatus(eventEnv, { checkedAt: now, lastSuccessAt: now, authoritative: true, listingCount: 1 });
    assert.equal(presences().at(-1)?.status, "online");
    assert.equal((await (await getHeartbeat())!.json() as any).monitorHealth.label, "Online");
    socket.receive({ op: 1, d: null, s: 8 });
    await new Promise((resolve) => setTimeout(resolve, 0));
    assert.ok(socket.sent.some((payload) => payload.op === 1));

    await setMonitorStateValue(db, "bot_rich_presence_config", {
      ...DEFAULT_RICH_PRESENCE_CONFIG,
      enabled: false,
    });
    await gateway.fetch(
      new Request("https://presence.internal/sync", { method: "POST" }),
    );
    await restored.fetch(new Request("https://presence.internal/sync", { method: "POST" }));
  } finally {
    Date.now = originalNow;
    globalThis.WebSocket = originalWebSocket;
    globalThis.fetch = originalFetch;
    db.close();
  }
});

test("admin presence API delegates to the Durable Object and queues webhook actions in D1", async () => {
  const db = createLocalD1(":memory:");
  const gatewayCalls: string[] = [];
  const serviceStatus = {
    connected: true,
    lastHeartbeatAt: Date.now(),
    activity: "Watching listings",
    error: null,
    webhookConfigured: true,
  };
  const env = {
    DB: db,
    DISCORD_CLIENT_SECRET: "presence-admin-test-secret",
    DISCORD_PRIMARY_ADMINISTRATOR: "151037568484507648",
    RICH_PRESENCE_GATEWAY: {
      idFromName: () => "singleton",
      get: () => ({
        fetch: async (input: string) => {
          const action = new URL(input).pathname;
          gatewayCalls.push(action);
          return new Response(JSON.stringify(serviceStatus), {
            headers: { "Content-Type": "application/json" },
          });
        },
      }),
    },
  };
  try {
    const adminToken = await createSessionToken(
      "151037568484507648",
      "admin",
      "",
      env.DISCORD_CLIENT_SECRET,
    );
    const request = async (
      path: string,
      method: string,
      options: { token?: string; body?: unknown } = {},
    ) => {
      const url = new URL(path, "https://portal.example");
      const headers = new Headers();
      if (options.token) headers.set("Cookie", `everfall_session=${options.token}`);
      if (options.body !== undefined) {
        headers.set("Content-Type", "application/json");
        headers.set("Origin", url.origin);
      }
      return handleApiRequest(
        new Request(url, {
          method,
          headers,
          ...(options.body !== undefined ? { body: JSON.stringify(options.body) } : {}),
        }),
        env,
        url,
      );
    };

    assert.equal((await request("/api/internal/bot/presence", "GET"))?.status, 404);
    const savedConfig = {
      ...DEFAULT_RICH_PRESENCE_CONFIG,
      webhookCardEnabled: true,
    };
    const callsBeforeSave = gatewayCalls.length;
    const saveResponse = await request("/api/admin/bot/presence", "PUT", {
      token: adminToken,
      body: savedConfig,
    });
    assert.equal(saveResponse?.status, 200);
    assert.equal(gatewayCalls[callsBeforeSave], "/sync");
    const initial = await saveResponse!.json() as any;
    const lockedResponse = await request("/api/admin/bot/presence", "PUT", {
      token: adminToken,
      body: { ...initial.config, revision: initial.revision, activitySettingsLocked: true, phaseLayouts: {
        verified: { ...defaultPresencePhaseLayout("verified"), mode: "custom", activityState: "Locked text" },
      } },
    });
    assert.equal(lockedResponse?.status, 200);
    const locked = await lockedResponse!.json() as any;
    const fetched = await request("/api/admin/bot/presence", "GET", { token: adminToken });
    const reopened = await fetched!.json() as any;
    assert.equal(reopened.config.activitySettingsLocked, true);
    assert.equal(reopened.config.phaseLayouts.verified.activityState, "Locked text");
    assert.equal(reopened.revision, locked.revision);
    const submit = (body: unknown) => request("/api/admin/bot/presence", "PUT", { token: adminToken, body });
    assert.equal((await submit({ ...locked.config, revision: initial.revision }))?.status, 409);
    assert.equal((await submit({ ...locked.config, enabled: true, revision: locked.revision }))?.status, 409);
    assert.equal((await submit({ ...locked.config, activitySettingsLocked: false, revision: locked.revision }))?.status, 409);
    const cardSave = await submit({ ...locked.config, webhookTitle: "Separate card title", revision: locked.revision });
    assert.equal(cardSave?.status, 200);
    const unlocked = await request("/api/admin/bot/presence/unlock", "POST", { token: adminToken });
    assert.equal(unlocked?.status, 200);
    const editable = await unlocked!.json() as any;
    assert.equal(editable.config.activitySettingsLocked, false);
    assert.equal((await submit({ ...editable.config, enabled: true, revision: editable.revision }))?.status, 200);
    const queued = await request("/api/admin/bot/presence/webhook-card", "POST", {
      token: adminToken,
      body: { action: "sync" },
    });
    assert.equal(queued?.status, 202);
    const webhookState = await getMonitorStateValue<{
      action: string;
      requestId: string;
      processedRequestId: string | null;
    }>(db, "bot_rich_presence_webhook");
    assert.equal(webhookState?.action, "sync");
    assert.ok(webhookState?.requestId);
    assert.equal(webhookState?.processedRequestId, null);
    assert.ok(gatewayCalls.includes("/status"));
    assert.ok(gatewayCalls.includes("/sync"));
  } finally {
    db.close();
  }
});

test("bot mirrors verified queue stock and clears the drop activity after sellout", () => {
 const now = Date.UTC(2026, 11, 12);
 const timing = dropTiming({ checkedAt: now, lastSuccessAt: now, authoritative: true }, 120_000);
 const queue = { ready: true, timing, availableIds: ["7872442", "7872444", "7872444"], historyPending: false, deliveriesPending: false };
 const config = normalizeRichPresenceConfig({ ...DEFAULT_RICH_PRESENCE_CONFIG, enabled: true });
 const packet = (count: number | null, health = "verification_successful" as const) =>
   makePresencePacket(config, { now, lastCheckedAt: now, storeMonitoringState: health, verifiedDropCount: count }).presence;
 const two = verifiedQueueDropCount(queue, now, now);
 assert.deepEqual(packet(two), { status: "online", activities: [{ type: 3, name: "🔥 2 NEW LIMITEDS", state: "store.everfallcommunity.com" }], since: null, afk: false });
 assert.equal(packet(verifiedQueueDropCount({ ...queue, availableIds: ["7872444"] }, now, now)).activities[0].name, "🔥 1 NEW LIMITED");
 assert.doesNotMatch(packet(verifiedQueueDropCount({ ...queue, availableIds: [] }, now, now)).activities[0].name, /NEW LIMITED/);
 assert.equal(verifiedQueueDropCount(queue, now+1, now+1), null);
 assert.equal(verifiedQueueDropCount(queue, now, now+3_600_000), null);
 const noOverride = makePresencePacket({ ...config, automaticStoreStatus: false, activityName: "Manual" }, { now, storeMonitoringState: "verification_successful", verifiedDropCount: two });
 assert.equal(noOverride.presence.activities[0].name, "Manual");
});

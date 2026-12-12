import { createHmac, randomUUID } from "node:crypto";
import { setTimeout as sleep } from "node:timers/promises";
import { createConnection } from "node:net";

export const RELAY_URL = "https://everfall-limited-watcher.itschase.workers.dev/api/bot/discord-activity";
export const POLL_MS = 120_000;
const HIDDEN = { status: "invisible", activities: [], since: null, afk: false };

export class PairingRejected extends Error {}

async function fetchPresence(secret, method, v2, fetcher, now) {
  const path = "/api/bot/discord-activity";
  const scope = `ef-limited-presence:${v2 ? "v2" : "v1"}:${method}:${path}`;
  const timestamp = Math.floor(now / 1000);
  const proof = createHmac("sha256", secret).update(scope + ":" + timestamp).digest("hex");
  const response = await fetcher(RELAY_URL, {
    method, redirect: "error", signal: AbortSignal.timeout(8000),
    headers: { Accept: "application/json", Authorization: (v2 ? "PresenceRelayV2 " : "PresenceRelay ") + timestamp + "." + proof },
  });
  if (response.status === 401) throw new PairingRejected("Website rejected the presence proof. Verify the service key and Windows clock.");
  return response;
}

export async function checkWebsitePairing(key, fetcher = fetch, now = Date.now()) {
  if (!/^[0-9a-f]{64}$/.test(key)) throw new PairingRejected("Invalid service key format.");
  const response = await fetchPresence(key, "HEAD", true, fetcher, now);
  if (response.status !== 204) throw new Error("Website pairing is temporarily unavailable.");
}

export async function readWebsitePresence(secret, fetcher = fetch, now = Date.now(), onRead = () => {}, v2 = true) {
  const response = await fetchPresence(secret, "GET", v2, fetcher, now);
  if (!response.ok || !(response.headers.get("content-type") ?? "").includes("application/json")) throw new Error("Website activity temporarily unavailable.");
  const body = await response.json();
  const p = body?.presence;
  if (body?.ok !== true || !["online","idle","dnd","invisible"].includes(p?.status) ||
      p.since !== null || p.afk !== false || !Array.isArray(p.activities) || p.activities.length > 1 ||
      !p.activities.every(a => a && typeof a.name === "string" && a.name.length > 0 && a.name.length <= 128 &&
        Number.isInteger(a.type) && a.type >= 0 && a.type <= 5 &&
        (a.state === undefined || (typeof a.state === "string" && a.state.length <= 128)) &&
        (a.url === undefined || (typeof a.url === "string" && a.url.startsWith("https://"))) &&
        Object.keys(a).every(k => ["name","type","state","url"].includes(k)))) throw new Error("Website activity response was invalid.");
  onRead(Number.isSafeInteger(body.lastCheckedAt) ? body.lastCheckedAt : null);
  return { status: p.status, activities: p.activities, since: p.since, afk: p.afk };
}

export function createActivityFeed({ reader, notify = () => {} } = {}) {
  let payload = HIDDEN, key = JSON.stringify(payload), failures = 0;
  const listeners = new Set();
  return {
    snapshot: () => payload,
    subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); },
    async refresh() {
      let next;
      try {
        next = await reader();
        if (failures) notify("Website activity connection restored.");
        failures = 0;
      } catch (e) {
        failures += 1;
        if (failures === 1) notify("Website activity couldn't be read. Retrying.");
        if (failures === 2) notify("Website still unavailable; hiding activity rather than showing stale text.");
        next = failures < 2 ? payload : HIDDEN;
      }
      const nextKey = JSON.stringify(next);
      if (nextKey !== key) {
        key = nextKey; payload = next;
        if (!failures) notify("Website activity updated.");
        for (const listener of listeners) listener(next);
      }
      return failures ? Math.min(600_000, POLL_MS * 2 ** Math.min(failures, 3)) : POLL_MS;
    },
  };
}

export async function syncActivity(feed, signal) {
  while (!signal.aborted) {
    const delay = await feed.refresh();
    try { await sleep(delay, undefined, { signal }); }
    catch (e) { if (e?.name !== "AbortError") throw e; }
  }
}

const STOCK_URL = "https://everfall-limited-watcher.itschase.workers.dev/api/public/current-vehicle-ids";
const RPC_PAYLOAD_LIMIT = 64 * 1024;
const PERSONAL_STALE_MS = 15 * 60_000;
const PERSONAL_RECOVERY_DELAYS = [5_000, 15_000, 30_000];
export const SOLD_OUT_HOLD_MS = 5 * 60 * 60_000;
export const soldOutDurationMs = layout => Number.isFinite(layout?.soldOutHours) && layout.soldOutHours >= 0 && layout.soldOutHours <= 8760
  ? Math.round(layout.soldOutHours * 3600_000) : SOLD_OUT_HOLD_MS;

export async function readPersonalDropSnapshot(fetcher = fetch, signal) {
  const timeout = AbortSignal.timeout(8000);
  const response = await fetcher(STOCK_URL + "?dropTiming=1", { headers: { Accept: "application/json" },
    redirect: "error", cache: "no-store", signal: signal ? AbortSignal.any([signal, timeout]) : timeout });
  if (!response.ok || !(response.headers.get("content-type") ?? "").includes("application/json")) return null;
  const data = await response.json();
  if (data?.verified !== true || !Number.isSafeInteger(data.checkedAt) || data.checkedAt <= 0 ||
      !Array.isArray(data.ids) || data.ids.length > 1000 ||
      !data.ids.every(id => typeof id === "string" && /^[0-9]{1,20}$/.test(id))) return null;
  const count = new Set(data.ids).size;
  const firstDetectedAt = Number.isSafeInteger(data.firstDetectedAt) && data.firstDetectedAt > 0 &&
    data.firstDetectedAt <= data.checkedAt && count > 0 ? data.firstDetectedAt : null;
  const sale = data.soldOut;
  const soldOut = count === 0 && validUnixMs(sale?.at) && sale.at <= data.checkedAt &&
    Number.isSafeInteger(sale.count) && sale.count > 0 && sale.count <= 1000 ? sale : null;
  return { count, checkedAt: data.checkedAt, firstDetectedAt, ...(soldOut ? { soldOut } : {}) };
}

export async function readPersonalDropCount(fetcher = fetch, signal) {
  return (await readPersonalDropSnapshot(fetcher, signal))?.count ?? null;
}

const PERSONAL_LAYOUT = Object.freeze({
  type: 3, details: "{fire} {count} NEW {limited_word}", state: "{store}",
  watcherButton: true, watcherLabel: "EF Limited Watcher", watcherUrl: "https://everfall-limited-watcher.itschase.workers.dev/",
  storeButton: true, storeLabel: "Everfall Store", storeUrl: "https://store.everfallcommunity.com/category/limited-cars",
});

const PERSONAL_TOKENS = /\{(count|quantity|fire|store|website|watcher|limited_word|first_detected|first_detected_time|first_detected_utc|last_checked|last_checked_time|last_checked_utc|sold_out_word|sold_out_lower|release_verb)\}/g;
const validUnixMs = value => Number.isSafeInteger(value) && value > 0 && value <= 8_640_000_000_000_000;
function formatPersonalTime(timestamp, format) {
  if (!validUnixMs(timestamp)) return "Unavailable";
  const date = new Date(timestamp);
  const utc = format === "utc";
  const parts = new Intl.DateTimeFormat("en-US", {
    hour: "numeric", minute: "2-digit", hour12: true,
    ...(format !== "clock" ? { month: "short", day: "numeric" } : {}),
    ...(utc ? { timeZone: "UTC" } : {}),
  }).formatToParts(date);
  const p = Object.fromEntries(parts.map(part => [part.type, part.value]));
  const clock = p.hour + ":" + p.minute + " " + p.dayPeriod;
  return format === "clock" ? clock : p.month + " " + p.day + ", " + clock + (utc ? " UTC" : "");
}

function expandPersonalTemplate(template, count, timing = {}) {
  const variables = { count, quantity: count, limited_word: count === 1 ? "LIMITED" : "LIMITEDS",
    sold_out_word: count === 1 ? "Limited" : "Limiteds", sold_out_lower: count === 1 ? "limited" : "limiteds",
    release_verb: count === 1 ? "releases" : "release", fire: "\u{1F525}", store: "store.everfallcommunity.com",
    website: "everfall-limited-watcher.itschase.workers.dev", watcher: "EF Limited Watcher" };
  return template.replace(/(\{(?:count|quantity)\}[ \t]+NEW[ \t]+)LIMITEDS?\b/g, "$1{limited_word}").replace(PERSONAL_TOKENS, (_, key) => {
    if (key.startsWith("first_") || key.startsWith("last_")) {
      const source = key.startsWith("first_") ? timing.firstDetectedAt : timing.checkedAt;
      return formatPersonalTime(source, key.endsWith("_utc") ? "utc" : key.endsWith("_time") ? "clock" : "date");
    }
    return variables[key];
  }).trim();

}

function personalLayout(value, fallback = PERSONAL_LAYOUT) {
  function validText(text) {
    return typeof text === "string" && text.length <= 128 && !/[\x00-\x1f\x7f]/.test(text) &&
      !/[{}]/.test(text.replace(PERSONAL_TOKENS, "")) &&
      expandPersonalTemplate(text, 1000, { checkedAt: 1797263940000, firstDetectedAt: 1797263940000 }).length <= 128;
  }
  function validLink(use, name, url) {
    if (use === false) return true;
    if (use !== true || typeof name !== "string" || !name.trim() || name.length > 32 || /[\x00-\x1f\x7f]/.test(name) ||
        typeof url !== "string" || url.length > 512 || /[\s\\]/.test(url) || !/^https:\/\//i.test(url)) return false;
    try {
      const parsed = new URL(url);
      return parsed.protocol === "https:" && parsed.hostname.includes(".") && !parsed.username && !parsed.password;
    } catch { return false; }
  }
  return value && [0, 2, 3, 5].includes(value.type) && validText(value.details) && value.details.trim() &&
    validText(value.state) && validLink(value.watcherButton, value.watcherLabel, value.watcherUrl) &&
    validLink(value.storeButton, value.storeLabel, value.storeUrl) ? value : fallback;
}

export function personalDropActivity(count, layout, timing = {}) {
  if (!Number.isSafeInteger(count) || count <= 0 || count > 1000) return null;
  const value = personalLayout(layout);
  const details = expandPersonalTemplate(value.details, count, timing);
  const state = expandPersonalTemplate(value.state, count, timing);
  const buttons = [
    ...(value.watcherButton ? [{ label: value.watcherLabel, url: value.watcherUrl }] : []),
    ...(value.storeButton ? [{ label: value.storeLabel, url: value.storeUrl }] : []),
  ];
  const anchor = value.timer === "first" ? timing.firstDetectedAt : value.timer === "last" ? timing.checkedAt : null;
  return { type: value.type, details, ...(state ? { state } : {}), status_display_type: 2, ...(buttons.length ? { buttons } : {}),
    ...(validUnixMs(anchor) ? { timestamps: { start: Math.floor(anchor / 1000) } } : {}),
  };
}

export function personalSoldOutActivity(sale, layout, now = Date.now(), timing = {}) {
  if (!validUnixMs(sale?.at) || sale.at > now || now - sale.at >= soldOutDurationMs(layout) ||
      !Number.isSafeInteger(sale.count) || sale.count < 1 || sale.count > 1000) return null;
  const fallback = { ...personalLayout(layout), timer: "none", details: "{sold_out_word} Sold Out!",
    state: "Get notified when the next {sold_out_lower} {release_verb}!" };
  const value = personalLayout(layout?.soldOut, fallback);
  return personalDropActivity(sale.count, value, { firstDetectedAt: sale.at, checkedAt: timing.checkedAt ?? sale.at });
}

function frameRPC(op, data) {
  const value = Buffer.isBuffer(data) ? data : Buffer.from(JSON.stringify(data));
  const header = Buffer.alloc(8);
  header.writeUInt32LE(op, 0);
  header.writeUInt32LE(value.length, 4);
  return Buffer.concat([header, value]);
}

// Documented Discord desktop IPC. No user token, browser, Gateway or OAuth.
export function openPersonalDiscordPipe(path, clientId, signal, connect = createConnection) {
  return new Promise((resolve, reject) => {
    const socket = connect(path);
    let buffer = Buffer.alloc(0), ready = false, closed = false, pending = null;
    const timer = setTimeout(() => fail(), 900);
    function fail() {
      if (closed) return;
      closed = true;
      clearTimeout(timer);
      signal?.removeEventListener("abort", fail);
      if (!ready) reject(new Error("Discord Desktop IPC unavailable."));
      if (pending) {
        clearTimeout(pending.timer);
        pending.reject(new Error("Discord activity was not confirmed."));
        pending = null;
      }
      socket.destroy();
    }
    const api = {
      get closed() { return closed; },
      close: fail,
      setActivity(activity) {
        return new Promise((accept, decline) => {
          if (closed || pending) return decline(new Error("Discord desktop is not ready."));
          const nonce = randomUUID();
          pending = { nonce, resolve: accept, reject: decline, timer: setTimeout(fail, 1800) };
          socket.write(frameRPC(1, { cmd: "SET_ACTIVITY", args: { pid: process.pid, activity }, nonce }));
        });
      },
    };
    signal?.addEventListener("abort", fail, { once: true });
    socket.once("connect", () => socket.write(frameRPC(0, { v: 1, client_id: clientId })));
    socket.on("error", fail);
    socket.once("close", fail);
    socket.on("data", chunk => {
      if (closed) return;
      if (buffer.length + chunk.length > RPC_PAYLOAD_LIMIT * 2) return fail();
      buffer = Buffer.concat([buffer, chunk]);
      while (buffer.length >= 8) {
        const op = buffer.readUInt32LE(0), length = buffer.readUInt32LE(4);
        if (length > RPC_PAYLOAD_LIMIT) return fail();
        if (buffer.length < length + 8) return;
        const payload = buffer.subarray(8, length + 8);
        buffer = buffer.subarray(length + 8);
        if (op === 2) return fail();
        if (op === 3) { socket.write(frameRPC(4, payload)); continue; }
        if (op !== 1) continue;
        let data;
        try { data = JSON.parse(payload.toString("utf8")); } catch { return fail(); }
        if (!ready && data?.cmd === "DISPATCH" && data.evt === "READY") {
          ready = true;
          clearTimeout(timer);
          resolve(api);
        } else if (!ready && data?.evt === "ERROR") return fail();
        else if (pending && data?.nonce === pending.nonce && (data.cmd === "SET_ACTIVITY" || data.evt === "ERROR")) {
          const current = pending;
          pending = null;
          clearTimeout(current.timer);
          if (data.evt === "ERROR") current.reject(new Error("Discord did not accept the activity."));
          else current.resolve();
        }
      }
    });
    if (signal?.aborted) fail();
  });
}

async function connectPersonalDiscord(clientId, signal) {
  for (let i = 0; i < 10 && !signal.aborted; i++) {
    try { return await openPersonalDiscordPipe("\\\\?\\pipe\\discord-ipc-" + i, clientId, signal); }
    catch {}
  }
  return null;
}

export function createPersonalCheckQueue(signal) {
  let request = null, wake = null;
  return {
    submit(id) {
      if (signal.aborted || !/^[0-9a-f]{32}$/.test(id) || request !== null) return false;
      request = id;
      wake?.();
      return true;
    },
    take() { const id = request; request = null; return id; },
    wait(ms) {
      return new Promise(resolve => {
        if (request !== null || signal.aborted) return resolve();
        const done = () => { clearTimeout(timer); signal.removeEventListener("abort", done); wake = null; resolve(); };
        const timer = setTimeout(done, ms);
        signal.addEventListener("abort", done, { once: true });
        wake = done;
      });
    },
  };
}

// Keep personal IPC independent from the longer-running bot relay. Closing a
// generation before starting the next prevents an old Discord pipe from
// clearing a new activity during a quick off/on toggle.
export function createPersonalPresenceControl({
  signal, clientId, run = runPersonalDropPresence, onError = () => {},
}) {
  let wanted = false, active = null, deferredCheck = null, stopping = null;
  function start() {
    if (!wanted || signal.aborted || active || stopping) return;
    const controller = new AbortController();
    const local = AbortSignal.any([signal, controller.signal]);
    const checks = createPersonalCheckQueue(local);
    const job = { controller, checks, completion: null };
    active = job;
    if (deferredCheck !== null) { checks.submit(deferredCheck); deferredCheck = null; }
    job.completion = Promise.resolve().then(() => run(local, clientId, { checks })).catch(() => {
      if (!local.aborted) onError();
    }).finally(() => {
      if (active === job) active = null;
    });
  }
  function stop() {
    if (!active) return stopping;
    const job = active;
    active = null;
    job.controller.abort();
    stopping = job.completion.finally(() => { stopping = null; start(); });
    return stopping;
  }
  return {
    setEnabled(enabled) {
      if (signal.aborted || wanted === enabled) return;
      wanted = enabled;
      if (enabled) start();
      else { deferredCheck = null; stop(); }
    },
    check(id) {
      if (!wanted || signal.aborted || !/^[0-9a-f]{32}$/.test(id)) return false;
      if (active) return active.checks.submit(id);
      if (stopping && deferredCheck === null) { deferredCheck = id; return true; }
      return false;
    },
    async close() { wanted = false; deferredCheck = null; await stop(); },
  };
}

export async function runPersonalDropPresence(signal, clientId, {
  reader = () => readPersonalDropSnapshot(fetch, signal),
  layout = async () => null,
  connector = () => connectPersonalDiscord(clientId, signal),
  checks = null,
  pause = ms => checks ? checks.wait(ms) : sleep(ms, undefined, { signal }),
  report = () => {},
  now = Date.now,
  initialSellout = null,
  saveSellout = async () => {},
} = {}) {
  let session = null, shown = null, count = 0, lastVerified = null, sale = initialSellout;
  let stockFailures = 0, discordFailures = 0;
  try {
    while (!signal.aborted) {
      const request = checks?.take() ?? null;
      let next = null;
      try { next = await reader(); } catch {}
      if (signal.aborted) break;
      const timing = next && typeof next === "object" ? next : {};
      const currentCount = typeof next === "number" ? next : timing.count;
      const verified = Number.isSafeInteger(currentCount) && currentCount >= 0 && currentCount <= 1000;
      if (verified) {
        count = currentCount;
        const confirmed = count === 0 ? timing.soldOut ?? null : null;
        if (sale?.at !== confirmed?.at || sale?.count !== confirmed?.count) {
          try { await saveSellout(confirmed); } catch {}
        }
        sale = confirmed;
        lastVerified = now();
      } else if (lastVerified !== null && now() - lastVerified >= PERSONAL_STALE_MS) {
        count = 0;
      }
      if (session?.closed) { session = null; shown = null; }
      let draft = null;
      if ((count > 0 && verified) || sale) {
        try { draft = await layout(); } catch {}
      }
      const soldOutActivity = count === 0 ? personalSoldOutActivity(sale, draft, now(), timing) : null;
      const holding = soldOutActivity !== null;
      if ((count > 0 || holding) && !session) {
        try { session = await connector(); } catch {}
      }
      let unavailable = (count > 0 || holding) && !session;
      const activity = holding ? soldOutActivity : count === 0 ? null : verified ? personalDropActivity(count, draft, timing) : undefined;
      const signature = activity ? JSON.stringify(activity) : null;
      if (session && !signal.aborted && activity !== undefined && (signature !== shown || (verified && request && (count > 0 || holding)))) {
        try {
          await session.setActivity(activity);
          shown = signature;
        } catch {
          unavailable = true;
          session.close();
          session = null;
          shown = null;
        }
      }
      if (session && count === 0 && !activity) { session.close(); session = null; shown = null; }
      if (!signal.aborted) {
        report({ request, state: !verified ? "unverified" : unavailable ? "discord-unavailable" : count > 0 ? "active" : activity ? "sold-out" : "clear", count, ...(verified && validUnixMs(timing.checkedAt) ? { checkedAt: timing.checkedAt, firstDetectedAt: timing.firstDetectedAt } : {}) });
      }
      const nextFailure = streak => Math.min(streak + 1, PERSONAL_RECOVERY_DELAYS.length + 1);
      stockFailures = verified ? 0 : nextFailure(stockFailures);
      // Don't increment or reset the Discord streak while stock itself is unknown.
      if (verified) discordFailures = unavailable ? nextFailure(discordFailures) : 0;
      const pollingDelay = PERSONAL_RECOVERY_DELAYS[(verified ? discordFailures : stockFailures) - 1] ?? POLL_MS;
      const untilExpiry = holding ? sale.at + soldOutDurationMs(draft) - now() : Infinity;
      try { await pause(Math.max(1, Math.min(pollingDelay, untilExpiry))); }
      catch (error) { if (error?.name !== "AbortError") throw error; }
    }
  } finally {
    // Discord clears this process's activity when its IPC connection closes.
    session?.close();
  }
}

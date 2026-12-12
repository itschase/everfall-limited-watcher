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

export async function readPersonalDropCount(fetcher = fetch, signal) {
  const timeout = AbortSignal.timeout(8000);
  const response = await fetcher(STOCK_URL, { headers: { Accept: "application/json" },
    redirect: "error", cache: "no-store", signal: signal ? AbortSignal.any([signal, timeout]) : timeout });
  if (!response.ok || !(response.headers.get("content-type") ?? "").includes("application/json")) return null;
  const data = await response.json();
  if (data?.verified !== true || !Number.isSafeInteger(data.checkedAt) || data.checkedAt <= 0 ||
      !Array.isArray(data.ids) || data.ids.length > 1000 ||
      !data.ids.every(id => typeof id === "string" && /^[0-9]{1,20}$/.test(id))) return null;
  return new Set(data.ids).size;
}

const PERSONAL_LAYOUT = Object.freeze({
  type: 3, details: "{fire} {count} NEW LIMITED", state: "{store}",
  watcherButton: true, watcherLabel: "EF Limited Watcher", watcherUrl: "https://everfall-limited-watcher.itschase.workers.dev/",
  storeButton: true, storeLabel: "Everfall Store", storeUrl: "https://store.everfallcommunity.com/category/limited-cars",
});

function expandPersonalTemplate(template, count) {
  const variables = { count, quantity: count, fire: "\u{1F525}", store: "store.everfallcommunity.com",
    website: "everfall-limited-watcher.itschase.workers.dev", watcher: "EF Limited Watcher" };
  return template.replace(/\{(count|quantity|fire|store|website|watcher)\}/g, (_, key) => variables[key]).trim();
}

function personalLayout(value) {
  function validText(text) {
    return typeof text === "string" && text.length <= 128 && !/[\x00-\x1f\x7f]/.test(text) &&
      !/[{}]/.test(text.replace(/\{(count|quantity|fire|store|website|watcher)\}/g, "")) &&
      expandPersonalTemplate(text, 1000).length <= 128;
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
    validLink(value.storeButton, value.storeLabel, value.storeUrl) ? value : PERSONAL_LAYOUT;
}

export function personalDropActivity(count, layout) {
  if (!Number.isSafeInteger(count) || count <= 0 || count > 1000) return null;
  const value = personalLayout(layout);
  const details = expandPersonalTemplate(value.details, count);
  const state = expandPersonalTemplate(value.state, count);
  const buttons = [
    ...(value.watcherButton ? [{ label: value.watcherLabel, url: value.watcherUrl }] : []),
    ...(value.storeButton ? [{ label: value.storeLabel, url: value.storeUrl }] : []),
  ];
  return { type: value.type, details, ...(state ? { state } : {}), status_display_type: 2, ...(buttons.length ? { buttons } : {}) };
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

export async function runPersonalDropPresence(signal, clientId, {
  reader = () => readPersonalDropCount(fetch, signal),
  layout = async () => null,
  connector = () => connectPersonalDiscord(clientId, signal),
  checks = null,
  pause = ms => checks ? checks.wait(ms) : sleep(ms, undefined, { signal }),
  report = () => {},
  now = Date.now,
} = {}) {
  let session = null, shown = null, count = 0, lastVerified = null;
  try {
    while (!signal.aborted) {
      const request = checks?.take() ?? null;
      let next = null;
      try { next = await reader(); } catch {}
      if (signal.aborted) break;
      const verified = Number.isSafeInteger(next) && next >= 0 && next <= 1000;
      if (verified) {
        count = next;
        lastVerified = now();
      } else if (lastVerified !== null && now() - lastVerified >= PERSONAL_STALE_MS) {
        count = 0;
      }
      if (session?.closed) { session = null; shown = null; }
      if (count > 0 && !session) {
        try { session = await connector(); } catch {}
      }
      let unavailable = count > 0 && !session;
      let draft = null;
      if (count > 0 && session && verified) {
        try { draft = await layout(); } catch {}
      }
      const activity = count === 0 ? null : verified ? personalDropActivity(count, draft) : undefined;
      const signature = activity ? JSON.stringify(activity) : null;
      if (session && !signal.aborted && activity !== undefined && (signature !== shown || (verified && request && count > 0))) {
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
      if (session && count === 0) { session.close(); session = null; }
      if (!signal.aborted) {
        report({ request, state: !verified ? "unverified" : unavailable ? "discord-unavailable" : count > 0 ? "active" : "clear", count });
      }
      try { await pause(POLL_MS); }
      catch (error) { if (error?.name !== "AbortError") throw error; }
    }
  } finally {
    // Discord clears this process's activity when its IPC connection closes.
    session?.close();
  }
}

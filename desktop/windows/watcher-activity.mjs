import { createHmac } from "node:crypto";
import { setTimeout as sleep } from "node:timers/promises";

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

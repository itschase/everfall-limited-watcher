import { join as joinPath } from 'node:path';
import { setTimeout as sleep } from "node:timers/promises";
import { pathToFileURL } from "node:url";
import { writeFileSync } from "node:fs";
import { open } from "node:fs/promises";
import { createInterface } from "node:readline";
import { createActivityFeed, readWebsitePresence, syncActivity, checkWebsitePairing, PairingRejected, POLL_MS, runPersonalDropPresence, createPersonalPresenceControl } from "./watcher-activity.mjs";

async function readPersonalLayout() {
  const folder = process.env.EF_PRESENCE_STATE_DIR;
  if (!folder) return null;
  const handle = await open(joinPath(folder, "personal-drop-layout.json"), "r");
  try {
    const { size } = await handle.stat();
    if (size <= 0 || size > 8192) return null;
    const buffer = Buffer.alloc(8193);
    const { bytesRead } = await handle.read(buffer, 0, buffer.length, 0);
    return bytesRead <= 8192 ? JSON.parse(buffer.toString("utf8", 0, bytesRead)) : null;
  } finally { await handle.close(); }
}

async function readPersonalSellout() {
  const folder = process.env.EF_PRESENCE_STATE_DIR;
  if (!folder) return null;
  const handle = await open(joinPath(folder, "personal-sellout.json"), "r");
  try {
    const bytes = Buffer.alloc(257);
    const { bytesRead } = await handle.read(bytes, 0, bytes.length, 0);
    return bytesRead <= 256 ? JSON.parse(bytes.toString("utf8", 0, bytesRead)) : null;
  } finally { await handle.close(); }
}

function savePersonalSellout(sellout) {
  const folder = process.env.EF_PRESENCE_STATE_DIR;
  if (folder) writeFileSync(joinPath(folder, "personal-sellout.json"), JSON.stringify(sellout));
}

export const BOT_ID = "1571958001928245378";
const GATEWAY = "wss://gateway.discord.gg/?v=10&encoding=json";
const activity = { since: null, activities: [{ name: "Everfall Limiteds", type: 3 }], status: "online", afk: false };
const stopCodes = new Set([4004, 4010, 4011, 4012, 4013, 4014]);

export function resumeAddress(value) {
  try {
    const u = new URL(value);
    if (u.protocol !== "wss:" || u.port || u.username || u.password ||
        !/^gateway(?:-[a-z0-9-]+)?\.discord\.gg$/i.test(u.hostname)) return GATEWAY;
    return new URL("/?v=10&encoding=json", u).href;
  } catch { return GATEWAY; }
}

export function runSession(token, previous, opts = {}) {
  const connect = opts.connect ?? (url => new WebSocket(url));
  const schedule = opts.schedule ?? setTimeout;
  const cancel = opts.cancel ?? clearTimeout;
  const rand = opts.random ?? Math.random;
  const notify = opts.notify ?? console.log;
  let resume = previous, sentActivity = null;
  const feed = opts.activityFeed;
  const currentActivity = () => feed?.snapshot() ?? activity;
  let unsubscribe = () => {};
  let ws, heartbeatTimer, deadline, hello = false, awaiting = false, ready = false, finished = false;
  let resolve;
  const result = new Promise(r => { resolve = r; });
  const finish = (reason, code = 0) => {
    if (finished) return;
    finished = true;
    cancel(deadline);
    cancel(heartbeatTimer);
    unsubscribe();
    opts.signal?.removeEventListener("abort", stop);
    // 1000 ends the session. A restart leaves it eligible for Resume.
    try {
      if (ws && ws.readyState < 2) ws.close(reason === "stop" || reason === "identity" ? 1000 : 4000);
    } catch {}
    resolve({ reason, code, resume, ready });
  };
  const stop = () => finish("stop");
  const send = (op, d) => {
    if (finished || ws.readyState !== 1) return false;
    try { ws.send(JSON.stringify({ op, d })); return true; }
    catch { finish("disconnect"); return false; }
  };
  const publish = (value) => {
    if (!ready || !feed) return;
    const key = JSON.stringify(value);
    if (key !== sentActivity && send(3, value)) {
      sentActivity = key;
      opts.onPresence?.(value);
    }
  };
  if (feed) unsubscribe = feed.subscribe(publish);
  const alarm = (why, ms) => {
    cancel(deadline);
    deadline = schedule(() => finish(why), ms);
  };
  const ping = () => {
    awaiting = true;
    send(1, resume?.seq ?? null);
  };
  if (opts.signal?.aborted) { stop(); return result; }
  try { ws = connect(resume ? resumeAddress(resume.url) : GATEWAY); }
  catch { finish("disconnect"); return result; }
  opts.signal?.addEventListener("abort", stop, { once: true });
  alarm("timeout", 15_000);
  ws.addEventListener("close", event => {
    if (event.code === 4007 || event.code === 4009) resume = null;
    finish(stopCodes.has(event.code) ? "fatal" : "disconnect", event.code);
  });
  ws.addEventListener("error", () => finish("disconnect"));
  ws.addEventListener("message", event => {
    if (finished) return;
    let frame;
    try { frame = JSON.parse(event.data); } catch { return; }
    if (!frame || typeof frame !== "object") return;
    if (Number.isSafeInteger(frame.s) && resume) resume.seq = frame.s;
    if (frame.op === 10 && !hello) {
      const every = frame.d?.heartbeat_interval;
      if (!Number.isInteger(every) || every < 1000 || every > 120_000) return finish("timeout");
      hello = true;
      const tick = () => {
        if (finished) return;
        if (awaiting) return finish("heartbeat");
        ping();
        if (!finished) heartbeatTimer = schedule(tick, every);
      };
      heartbeatTimer = schedule(tick, Math.floor(every * rand()));
      if (resume) send(6, { token, session_id: resume.id, seq: resume.seq });
      else {
        const presence = currentActivity();
        if (send(2, { token, intents: 0, properties: { os: "windows", browser: "EF Limited Presence", device: "EF Limited Presence" }, presence })) sentActivity = JSON.stringify(presence);
      }
      if (!finished) alarm("timeout", 30_000);
    } else if (frame.op === 11) awaiting = false;
    else if (frame.op === 1) ping();
    else if (frame.op === 7) finish("reconnect");
    else if (frame.op === 9) {
      if (frame.d !== true) resume = null;
      finish("invalid-session");
    } else if (frame.op === 0 && frame.t === "READY") {
      if (frame.d?.user?.id !== BOT_ID || frame.d.user.bot !== true) { resume = null; return finish("identity"); }
      if (typeof frame.d.session_id === "string" && Number.isSafeInteger(frame.s)) {
        resume = { id: frame.d.session_id, seq: frame.s, url: resumeAddress(frame.d.resume_gateway_url) };
      }
      ready = true;
      cancel(deadline);
      publish(currentActivity());
      if (feed) opts.onPresence?.(currentActivity());
      notify("EF Limited connected. Leave this window open or minimize it.");
    } else if (frame.op === 0 && frame.t === "RESUMED" && resume) {
      ready = true;
      cancel(deadline);
      publish(currentActivity());
      notify("EF Limited reconnected.");
    }
  });
  return result;
}

async function check(token) {
  let response;
  try {
    response = await fetch("https://discord.com/api/v10/users/@me", {
      headers: { Authorization: "Bot " + token }, redirect: "error", signal: AbortSignal.timeout(12_000)
    });
  } catch { console.error("Could not reach Discord. Check your connection and try again."); return 1; }
  if (response.status === 401) { console.error("Discord rejected that token."); return 2; }
  if (!response.ok) { console.error("Discord could not verify the token (HTTP " + response.status + ")."); return 1; }
  const bot = await response.json();
  if (bot.id !== BOT_ID || bot.bot !== true) { console.error("That token does not belong to EF Limited."); return 2; }
  return 0;
}

async function main() {
  let input = "", commands = null, terminal = null;
  if (process.argv.includes("--tray-stream") && process.env.EF_PRESENCE_TRAY === "1") {
    terminal = createInterface({ input: process.stdin, crlfDelay: Infinity, terminal: false });
    commands = terminal[Symbol.asyncIterator]();
    const fields = [];
    while (fields.length <= 2) {
      const next = await commands.next();
      if (next.done || next.value.length > 200) { terminal.close(); return 2; }
      if (next.value === "END_CREDENTIALS") break;
      fields.push(next.value);
    }
    if (fields.length > 2) { terminal.close(); return 2; }
    input = fields.join("\n");
  } else {
    for await (const chunk of process.stdin.setEncoding("utf8")) {
      input += chunk;
      if (input.length > 512) return 2;
    }
  }
  const [token, key, ...extra] = input.trim().split(/\r?\n/);
  if (extra.length || (key !== undefined && !/^[0-9a-f]{64}$/.test(key))) { terminal?.close(); return 2; }
  if (!/^[A-Za-z0-9._-]{30,200}$/.test(token)) { console.error("Enter the EF Limited bot token, without a Bot prefix."); terminal?.close(); return 2; }
  if (process.argv.includes("--check-token")) return check(token);
  if (process.argv.includes("--check-pairing")) {
    try { await checkWebsitePairing(key ?? ""); }
    catch (e) { return e instanceof PairingRejected ? 3 : 4; }
    return check(token);
  }
  if (process.argv.includes("--check-activity-feed")) {
    try {
      const p = await readWebsitePresence(key ?? token, fetch, Date.now(), undefined, key !== undefined);
      console.log(JSON.stringify({ ok: true, status: p.status, activity: p.activities[0] ?? null }));
      return 0;
    } catch (e) { console.error(e.message); return 1; }
  }
  const controller = new AbortController();
  process.once("SIGINT", () => controller.abort());
  process.once("SIGTERM", () => controller.abort());
  const report = (kind, data = {}) => {
    if (process.env.EF_PRESENCE_TRAY === "1") console.log(JSON.stringify({ kind, at: Date.now(), ...data }));
  };
  const personal = createPersonalPresenceControl({
    signal: controller.signal, clientId: BOT_ID,
    run: async (signal, clientId, options) => {
      const initialSellout = await readPersonalSellout().catch(() => null);
      return runPersonalDropPresence(signal, clientId, { ...options, layout: readPersonalLayout, initialSellout,
        saveSellout: savePersonalSellout, report: data => report("personal-drop", data) });
    },
    onError: () => report("personal-drop", { request: null, state: "unverified", count: 0 }),
  });
  personal.setEnabled(process.env.EF_PRESENCE_PERSONAL === "1");
  if (commands) {
    (async () => {
      try { for await (const line of { [Symbol.asyncIterator]: () => commands }) {
        const id = /^CHECK_PERSONAL ([0-9a-f]{32})$/.exec(line)?.[1];
        if (id) personal.check(id);
        if (line === "PERSONAL_ACTIVITY on") personal.setEnabled(true);
        if (line === "PERSONAL_ACTIVITY off") personal.setEnabled(false);
      } } finally { controller.abort(); }
    })().catch(() => {});
  }
  let syncing;
  try {
    // An upgraded installation never falls back to signing with the bot token.
    if (key) {
      for (let attempts = 0; !controller.signal.aborted; attempts++) {
        try { await checkWebsitePairing(key); report("paired"); break; }
        catch (error) {
          if (error instanceof PairingRejected) { report("pairing-rejected"); terminal?.close(); return 3; }
          report("website-error");
          try { await sleep(Math.min(600_000, POLL_MS * (2 ** Math.min(attempts, 3))), undefined, { signal: controller.signal }); }
          catch { terminal?.close(); return 0; }
        }
      }
    }
    const onPresence = (payload) => {
      report("sent", { status: payload.status, activity: payload.activities[0] ?? null });
      try { writeFileSync(process.env.EF_PRESENCE_STATE_DIR ? joinPath(process.env.EF_PRESENCE_STATE_DIR, "last-presence-send.json") : new URL("./last-presence-send.json", import.meta.url), JSON.stringify({
        at: Date.now(), status: payload.status, activity: payload.activities[0] ?? null,
      })); } catch {}
    };
    const activityFeed = createActivityFeed({ reader: async () => {
      try { return await readWebsitePresence(key ?? token, fetch, Date.now(), lastCheck => report("website", { lastCheck }), key !== undefined); }
      catch (error) { report(error instanceof PairingRejected ? "pairing-rejected" : "website-error"); throw error; }
    }, notify: console.log });
    syncing = syncActivity(activityFeed, controller.signal).catch(() => console.error("Website activity updates stopped."));
    let resume = null, attempts = 0;
    while (!controller.signal.aborted) {
      report("connecting");
      const outcome = await runSession(token, resume, { signal: controller.signal, activityFeed, onPresence,
        notify: message => { report("connected"); console.log(message); },
      });
      if (outcome.reason === "stop") break;
      if (outcome.reason === "identity" || outcome.reason === "fatal") {
        console.error(outcome.reason === "identity" ? "Wrong bot. Use Update EF Limited Token." :
          outcome.code === 4004 ? "Discord rejected the saved token. Use Update EF Limited Token." :
          "Discord refused this Gateway session (code " + outcome.code + "). Stopped rather than repeatedly reconnecting.");
        return 2;
      }
      report("retrying");
      resume = outcome.resume;
      attempts = outcome.ready ? 0 : Math.min(attempts + 1, 6);
      const delay = Math.min(60_000, (outcome.code === 4008 ? 30_000 : 1000) * 2 ** attempts + Math.random() * 1500);
      console.log("Discord connection dropped. Retrying in " + Math.ceil(delay / 1000) + "s.");
      try { await sleep(delay, undefined, { signal: controller.signal }); }
      catch (err) { if (err?.name !== "AbortError") throw err; }
    }
    return 0;
  } finally {
    controller.abort();
    terminal?.close();
    await Promise.all([syncing, personal.close()]);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try { process.exitCode = await main(); }
  catch { console.error("The launcher stopped unexpectedly. Close it and try again."); process.exitCode = 1; }
}
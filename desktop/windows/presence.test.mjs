import { EventEmitter } from "node:events";
import { personalDropActivity, personalSoldOutActivity, SOLD_OUT_HOLD_MS, readPersonalDropSnapshot, readPersonalDropCount, openPersonalDiscordPipe, runPersonalDropPresence, createPersonalCheckQueue, createPersonalPresenceControl } from "./watcher-activity.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { BOT_ID, resumeAddress, runSession } from "./presence.mjs";
function setup(previous, activityFeed) {
  const frames = [], jobs = [], messages = [];
  const socket = new EventTarget();
  socket.readyState = 1;
  socket.send = data => frames.push(JSON.parse(data));
  socket.close = code => { socket.readyState = 3; socket.closedWith = code; };
  const abort = new AbortController();
  let address;
  const result = runSession("test-token", previous, { connect: url => { address = url; return socket; },
    signal: abort.signal, activityFeed,
    schedule: (fn, ms) => { const j = { fn, ms }; jobs.push(j); return j; },
    cancel: j => { if (j) j.cancelled = true; },
    random: () => 0.5,
    notify: message => messages.push(message) });
  const event = frame => socket.dispatchEvent(new MessageEvent("message", { data: JSON.stringify(frame) }));
  const hello = () => event({ op: 10, d: { heartbeat_interval: 40000 } });
  const ready = (id = BOT_ID) => event({ op: 0, t: "READY", s: 2, d: { user: { id, bot: true }, session_id: "a", resume_gateway_url: "wss://gateway-us-east1-b.discord.gg" } });
  const job = ms => { const j = jobs.find(x => !x.cancelled && !x.ran && x.ms === ms); assert.ok(j); j.ran = true; j.fn(); };
  return { frames, jobs, messages, socket, abort, result, address, event, hello, ready, job };
}
test("identifies only for online activity, with no Discord intents", async () => {
  const t = setup();
  t.hello(); t.ready(); t.job(20_000);
  assert.deepEqual(t.frames.map(x => x.op), [2, 1]);
  assert.equal(t.frames[0].d.intents, 0);
  assert.equal(t.frames[0].d.presence.activities[0].name, "Everfall Limiteds");
  assert.equal(t.frames[1].d, 2);
  t.event({ op: 11 }); t.job(40_000);
  assert.equal(t.frames.at(-1).op, 1);
  t.abort.abort();
  assert.equal((await t.result).reason, "stop");
  assert.equal(t.socket.closedWith, 1000);
});
test("missing heartbeat ACK requests reconnect without losing the session", async () => {
  const t = setup(); t.hello(); t.ready();
  t.job(20_000); t.job(40_000);
  const r = await t.result;
  assert.equal(r.reason, "heartbeat");
  assert.equal(r.resume.id, "a");
  assert.equal(t.socket.closedWith, 4000);
});
test("resumes then discards a non-resumable session", async () => {
  const t = setup({ id: "a", seq: 12, url: "wss://gateway-us-east1-b.discord.gg" });
  assert.match(t.address, /^wss:\/\/gateway-us-east1-b\.discord\.gg\//);
  t.hello(); assert.deepEqual(t.frames[0], {op: 6, d: { token:"test-token", session_id:"a", seq:12 }});
  t.event({ op: 0, t: "RESUMED", s: 15 }); t.event({ op: 9, d: false });
  const r = await t.result; assert.equal(r.resume, null); assert.equal(r.ready, true);
});
test("refuses a different bot without announcing successful connection", async () => {
  const t = setup(); t.hello(); t.ready("other");
  assert.equal((await t.result).reason, "identity");
  assert.deepEqual(t.messages, []);
});
test("handshake has a timeout", async () => {
  const t = setup(); t.job(15_000);
  assert.equal((await t.result).reason, "timeout");
});
test("never uses non-Discord resume URLs", () => {
  for (const url of ["https://gateway.discord.gg", "wss://gateway.discord.gg.evil.example", "wss://gateway.discord.gg:99", "wss://user@gateway.discord.gg"]) {
    assert.equal(resumeAddress(url), "wss://gateway.discord.gg/?v=10&encoding=json");
  }
});

import { createHmac } from "node:crypto";
import { createActivityFeed, readWebsitePresence, POLL_MS, checkWebsitePairing } from "./watcher-activity.mjs";
const original = {status:"dnd",activities:[{name:"Store scan: Scrapling", type:3,state:"Last check Dec 7, 01:31:22 AM EST"}],since:null,afk:false};
test("uses scoped proof and preserves exact website text without sending bot token", async () => {
  const stamp=1796620000000;
  const token="secret-fixture-token";
  const returned=await readWebsitePresence(token, async (url,options)=>{
    assert.equal(new URL(url).pathname,"/api/bot/discord-activity");
    const scoped="ef-limited-presence:v2:GET:/api/bot/discord-activity:1796620000";
    assert.equal(options.headers.Authorization,"PresenceRelayV2 1796620000."+createHmac("sha256",token).update(scoped).digest("hex"));
    assert.doesNotMatch(JSON.stringify(options),/secret-fixture-token/);
    assert.equal(options.redirect,"error");
    return Response.json({ok:true,presence:original});
  },stamp);
  assert.deepEqual(returned,original);
});
test("new payload is relayed unchanged; identical reads don't trigger Discord sends", async () => {
  let site=original;
  const feed=createActivityFeed({reader:async()=>site});
  await feed.refresh();
  const t=setup(undefined,feed); t.hello(); t.ready();
  assert.deepEqual(t.frames[0].d.presence,original);
  await feed.refresh();
  site={...site,activities:[{...site.activities[0],state:"Last check Dec 7, 01:32:03 AM EST"}]};
  assert.equal(await feed.refresh(),POLL_MS);
  await feed.refresh();
  assert.deepEqual(t.frames.map(x=>x.op),[2,3]);
  assert.deepEqual(t.frames[1].d,site);
  t.abort.abort(); await t.result;
});
test("rejects unauthorized and invalid packets; clears stale activity on persistent outage", async () => {
  await assert.rejects(readWebsitePresence("fixture",async()=>new Response(null,{status:401})),/proof/);
  await assert.rejects(readWebsitePresence("fixture",async()=>Response.json({ok:true,presence:{...original,activities:[{name:"x",type:12}]}})));
  let fail=false;
  const feed=createActivityFeed({reader:async()=>{if(fail)throw new Error();return original;}});
  await feed.refresh(); fail=true; await feed.refresh();
  assert.deepEqual(feed.snapshot(),original);
  assert.equal(await feed.refresh(),480000);
  assert.deepEqual(feed.snapshot().activities,[]);
  fail=false; await feed.refresh(); assert.deepEqual(feed.snapshot(),original);
});

test("checks a separate website key with a signed HEAD without reading activity", async () => {
  const key = "a".repeat(64);
  const stamp = 1796620000000;
  await checkWebsitePairing(key, async (url, options) => {
    assert.equal(new URL(url).hostname, "everfall-limited-watcher.itschase.workers.dev");
    assert.equal(options.method, "HEAD");
    assert.equal(options.redirect, "error");
    assert.equal(options.headers.Authorization, "PresenceRelayV2 1796620000." +
      createHmac("sha256", key).update("ef-limited-presence:v2:HEAD:/api/bot/discord-activity:1796620000").digest("hex"));
    assert.ok(!JSON.stringify(options).includes(key));
    return new Response(null, { status: 204 });
  }, stamp);
  await assert.rejects(checkWebsitePairing("wrong", async () => assert.fail("invalid key made a request")));
  await assert.rejects(checkWebsitePairing(key, async () => new Response(null, { status: 401 })), /Website rejected/);
});

test("personal counts use only verified stock, and ignore duplicate package IDs", async () => {
  const response = data => async (u, options) => {
    assert.match(u, /\/api\/public\/current-vehicle-ids\?dropTiming=1$/);
    assert.equal(options.redirect, "error");
    assert.equal(options.headers.Authorization, undefined);
    return Response.json(data);
  };
  assert.equal(await readPersonalDropCount(response({ verified: true, checkedAt: 50, ids: ["23", "23", "60"] })), 2);
  assert.equal(await readPersonalDropCount(response({ verified: true, checkedAt: 60, ids: [] })), 0);
  assert.equal(await readPersonalDropCount(response({ verified: false, checkedAt: 61, ids: [] })), null);
  assert.equal(await readPersonalDropCount(response({ verified: true, ids: [] })), null);
  assert.equal(await readPersonalDropCount(response({ verified: true, checkedAt: 62, ids: ["bad"] })), null);
});

test("verified drops count down and clear only this app's activity, without reacting to a failed check", async () => {
  const control = new AbortController();
  const samples = [2, 2, null, 1, 0, 0];
  const sent = [];
  let opened = 0, closed = 0;
  await runPersonalDropPresence(control.signal, BOT_ID, {
    reader: async () => samples.shift(),
    connector: async () => { opened++; return { setActivity: async a => sent.push(a), close: () => { closed++; } }; },
    pause: async () => { if (!samples.length) control.abort(); },
  });
  assert.equal(opened, 1);
  assert.equal(closed, 1);
  assert.deepEqual(sent, [
    { type: 3, details: "\u{1F525} 2 NEW LIMITEDS", state: "store.everfallcommunity.com", status_display_type: 2,
      buttons: [
        { label: "EF Limited Watcher", url: "https://everfall-limited-watcher.itschase.workers.dev/" },
        { label: "Everfall Store", url: "https://store.everfallcommunity.com/category/limited-cars" },
      ] },
    { type: 3, details: "\u{1F525} 1 NEW LIMITED", state: "store.everfallcommunity.com", status_display_type: 2,
      buttons: [
        { label: "EF Limited Watcher", url: "https://everfall-limited-watcher.itschase.workers.dev/" },
        { label: "Everfall Store", url: "https://store.everfallcommunity.com/category/limited-cars" },
      ] },
    null,
  ]);
});

test("local RPC waits for READY and matches the activity acknowledgement", async () => {
  const sock = new EventEmitter();
  sock.destroy = () => {};
  const frame = (op, data) => {
    const header = Buffer.alloc(8), content = Buffer.from(JSON.stringify(data));
    header.writeUInt32LE(op, 0);
    header.writeUInt32LE(content.length, 4);
    return Buffer.concat([header, content]);
  };
  const out = [];
  sock.write = bytes => out.push([bytes.readUInt32LE(0), JSON.parse(bytes.subarray(8))]);
  const abort = new AbortController();
  const connecting = openPersonalDiscordPipe("fixture", BOT_ID, abort.signal, () => sock);
  sock.emit("connect");
  const ready = frame(1, { cmd: "DISPATCH", evt: "READY", data: {} });
  sock.emit("data", ready.subarray(0, 3));
  sock.emit("data", ready.subarray(3));
  const session = await connecting;
  const sending = session.setActivity(null);
  assert.deepEqual(out[0], [0, { v: 1, client_id: BOT_ID }]);
  assert.equal(out[1][1].cmd, "SET_ACTIVITY");
  assert.equal(out[1][1].args.activity, null);
  assert.equal(out[1][1].args.pid, process.pid);
  sock.emit("data", frame(1, { cmd: "SET_ACTIVITY", nonce: "unrelated" }));
  sock.emit("data", frame(1, { cmd: "SET_ACTIVITY", nonce: out[1][1].nonce }));
  await sending;
  abort.abort();
  assert.equal(session.closed, true);
});

test("Check now wakes the sleeping poll and reports confirmation for its request only", async () => {
  const stop = new AbortController();
  const queue = createPersonalCheckQueue(stop.signal);
  const request = "a".repeat(32), sent = [], reports = [];
  await runPersonalDropPresence(stop.signal, BOT_ID, {
    checks: queue, reader: async () => 2,
    connector: async () => ({ setActivity: async a => sent.push(a), close() {} }),
    report(result) {
      reports.push(result);
      if (result.request) stop.abort();
      else setImmediate(() => {
        assert.equal(queue.submit("invalid"), false);
        assert.equal(queue.submit(request), true);
        assert.equal(queue.submit(request), false);
      });
    },
  });
  assert.deepEqual(reports, [{ request: null, state: "active", count: 2 }, { request, state: "active", count: 2 }]);
  assert.equal(sent.length, 2);
});

test("Check now distinguishes a failed Discord transport from unverified store stock", async () => {
  for (const [stock, expected] of [[2, "discord-unavailable"], [null, "unverified"]]) {
    const stop = new AbortController(), reports = [];
    const queue = createPersonalCheckQueue(stop.signal);
    const request = "b".repeat(32);
    queue.submit(request);
    await runPersonalDropPresence(stop.signal, BOT_ID, {
      checks: queue, reader: async () => stock, connector: async () => null,
      report(result) { reports.push(result); stop.abort(); },
    });
    assert.equal(reports[0].state, expected);
    assert.equal(reports[0].request, request);
  }
});


test("personal layout renders live quantity, bare domains and only validated HTTPS buttons", () => {
  const layout = { type: 2, details: "{quantity} in stock at {store}", state: "{website}",
    watcherButton: false, storeButton: true, storeLabel: "Browse active drops", storeUrl: "https://store.everfallcommunity.com/category/limited-cars" };
  assert.deepEqual(personalDropActivity(2, layout), {
    type: 2, details: "2 in stock at store.everfallcommunity.com", state: "everfall-limited-watcher.itschase.workers.dev",
    status_display_type: 2, buttons: [{ label: layout.storeLabel, url: layout.storeUrl }],
  });
  assert.equal(personalDropActivity(0, layout), null);
  assert.equal(personalDropActivity(1, { ...layout, storeButton:false }).buttons, undefined);
  for (const invalid of [{ storeUrl: "http://example.com/" }, { storeUrl: "https://user:pw@example.com/" },
    { storeUrl: "https://example.com\\@test.com" }, { details: "{unknown}" }, { type: 4 }]) {
    assert.deepEqual(personalDropActivity(1, { ...layout, ...invalid }), personalDropActivity(1));
  }
});

test("saving another layout refreshes the same positive count and sellout clears it", async () => {
  const abort = new AbortController();
  const counts = [2, 2, null, 0];
  const sends = [];
  const edits = [null, { type: 3, details: "{quantity} available", state: "{store}", watcherButton: false, storeButton: false }];
  await runPersonalDropPresence(abort.signal, BOT_ID, {
    reader: async () => counts.shift(),
    layout: async () => edits.shift(),
    connector: async () => ({ setActivity: async a => sends.push(a), close: () => {} }),
    pause: async () => { if (!counts.length) abort.abort(); },
  });
  assert.deepEqual(sends.map(a => a?.details ?? null), ["\u{1F525} 2 NEW LIMITEDS", "2 available", null]);
});


test("first detected and last checked are independent Discord timers and date variables", async () => {
  const timing = { firstDetectedAt: Date.UTC(2026,11,12,1,3), checkedAt: Date.UTC(2026,11,12,1,21) };
  const layout = { type: 3, timer: "first", details: "{first_detected_utc}", state: "{last_checked_utc}", watcherButton: false, storeButton: false };
  const first = personalDropActivity(2, layout, timing);
  assert.equal(first.details, "Dec 12, 1:03 AM UTC");
  assert.equal(first.state, "Dec 12, 1:21 AM UTC");
  assert.deepEqual(first.timestamps, { start: timing.firstDetectedAt / 1000 });
  assert.deepEqual(personalDropActivity(2, { ...layout, timer:"last" }, timing).timestamps, { start: timing.checkedAt / 1000 });
  assert.equal(personalDropActivity(2, layout, { checkedAt:timing.checkedAt }).timestamps, undefined);
  assert.equal(personalDropActivity(2, { ...layout, timer:"none" }, timing).timestamps, undefined);
  assert.equal(personalDropActivity(0, layout, timing), null);
  const decoded = await readPersonalDropSnapshot(async () => Response.json({ verified:true, checkedAt:timing.checkedAt,
    firstDetectedAt:timing.checkedAt + 1000, ids:["101"] }));
  assert.deepEqual(decoded, { count:1, checkedAt:timing.checkedAt, firstDetectedAt:null });
});


test("saved stock labels switch between singular and plural without rewriting other wording", () => {
  const layout = { type: 0, details: "🔥 {quantity} NEW LIMITED", state: "Limited stock", watcherButton: false, storeButton: false };
  assert.equal(personalDropActivity(1, layout).details, "🔥 1 NEW LIMITED");
  assert.equal(personalDropActivity(2, layout).details, "🔥 2 NEW LIMITEDS");
  assert.equal(personalDropActivity(3, layout).state, "Limited stock");
  assert.equal(personalDropActivity(1, { ...layout, details:"{quantity} NEW LIMITEDS" }).details, "1 NEW LIMITED");
  assert.equal(personalDropActivity(3, { ...layout, details:"Stock: {quantity} {limited_word}" }).details, "Stock: 3 LIMITEDS");
});


test("the sold-out card lasts five hours, using the last confirmed batch count", async () => {
  const at = 1797040000000;
  const soldOut = { at, count: 2 };
  const snapshot = await readPersonalDropSnapshot(async () => Response.json({ verified:true, checkedAt:at, ids:[], soldOut }));
  assert.deepEqual(snapshot?.soldOut, soldOut);
  const activity = personalSoldOutActivity(soldOut, null, at + SOLD_OUT_HOLD_MS - 1);
  assert.equal(activity.details, "Limiteds Sold Out!");
  assert.equal(activity.state, "Get notified when the next limiteds release!");
  assert.equal(personalSoldOutActivity({ at, count:1 }, null, at).details, "Limited Sold Out!");
  assert.equal(personalSoldOutActivity(soldOut, null, at + SOLD_OUT_HOLD_MS), null);
  const old = await readPersonalDropSnapshot(async () => Response.json({ verified:true, checkedAt:at, ids:["1"], soldOut }));
  assert.equal(old.soldOut, undefined);
});

test("a confirmed sellout survives startup and failed checks, then expires or yields to a new drop", async () => {
  const at = 1797040000000;
  for (const newDrop of [true, false]) {
    const abort = new AbortController();
    const samples = [{ count:0, checkedAt:at, soldOut:{ at, count:2 } }, null,
      ...(newDrop ? [{ count:1, checkedAt:at+120000 }] : [null])];
    const calls = [], sleeps = [];
    let now = at + SOLD_OUT_HOLD_MS - 120001;
    await runPersonalDropPresence(abort.signal, BOT_ID, {
      reader:async()=>samples.shift(),
      connector:async()=>({ setActivity:async value=>calls.push(value?.details ?? null), close:()=>{} }),
      now:()=>now,
      pause:async ms=>{sleeps.push(ms);now+=ms;if(!samples.length)abort.abort();},
    });
    assert.deepEqual(calls,newDrop?["Limiteds Sold Out!","\u{1F525} 1 NEW LIMITED"]:["Limiteds Sold Out!",null]);
    assert.equal(sleeps[1],1);
  }
});


test("configured hours and a saved sellout survive startup without restarting the clock", async () => {
  const at = 1797040000000;
  const saved = { at, count: 2 };
  const layout = { soldOutHours: 7.5 };
  assert.equal(personalSoldOutActivity(saved, layout, at + 7.5 * 3600_000 - 1)?.details, "Limiteds Sold Out!");
  assert.equal(personalSoldOutActivity(saved, layout, at + 7.5 * 3600_000), null);
  assert.equal(personalSoldOutActivity(saved, { soldOutHours: 0 }, at), null);
  const abort = new AbortController();
  const samples = [null, { count:1, checkedAt:at + 6 * 3600_000 }];
  const actions = [], journal = [];
  await runPersonalDropPresence(abort.signal, BOT_ID, {
    initialSellout:saved, saveSellout:async sale=>journal.push(sale),
    reader:async()=>samples.shift(), layout:async()=>layout,
    connector:async()=>({ setActivity:async value=>actions.push(value?.details), close:()=>{} }),
    now:()=>at + 6 * 3600_000,
    pause:async()=>{if(!samples.length)abort.abort();},
  });
  assert.deepEqual(actions,["Limiteds Sold Out!","\u{1F525} 1 NEW LIMITED"]);
  assert.deepEqual(journal,[null]);
});

test("the sold-out layout has independent text, type and HTTPS buttons", () => {
  const now = 1797263940000;
  const layout = {
    type:3, details:"{count} NEW {limited_word}", state:"{store}",
    watcherButton:false, storeButton:true, storeLabel:"Store", storeUrl:"https://store.example.com/",
    soldOutHours:7,
    soldOut:{ type:5, details:"{sold_out_word} gone: {count}", state:"Watch for the next {sold_out_lower}", timer:"first",
      watcherButton:true, watcherLabel:"Get alerts", watcherUrl:"https://alerts.example.com/", storeButton:false }
  };
  const active = personalDropActivity(2, layout);
  assert.equal(active.type,3);
  assert.deepEqual(active.buttons,[{label:"Store",url:"https://store.example.com/"}]);
  const sold = personalSoldOutActivity({ at:now-60_000,count:2 },layout,now);
  assert.equal(sold.type,5);
  assert.equal(sold.details,"Limiteds gone: 2");
  assert.deepEqual(sold.buttons,[{label:"Get alerts",url:"https://alerts.example.com/"}]);
  assert.equal(sold.timestamps.start,Math.floor((now-60_000)/1000));
  assert.equal(personalSoldOutActivity({at:now-1,count:1},{...layout,soldOut:{...layout.soldOut,watcherButton:false}},now).buttons,undefined);
  assert.equal(personalSoldOutActivity({at:now-1,count:1},{...layout,soldOut:{...layout.soldOut,watcherUrl:"http://alerts.example.com/"}},now).details,"Limited Sold Out!");
});

test("rapid personal off/on drains old IPC before enabling, and preserves an immediate check", async () => {
  const parent = new AbortController();
  const generations = [];
  const control = createPersonalPresenceControl({
    signal: parent.signal, clientId: BOT_ID,
    run(signal, clientId, { checks }) {
      assert.equal(clientId, BOT_ID);
      return new Promise(resolve => generations.push({ signal, checks, resolve }));
    },
  });
  const settle = () => new Promise(resolve => setImmediate(resolve));
  const firstRequest = "c".repeat(32), nextRequest = "d".repeat(32);
  control.setEnabled(true);
  assert.equal(control.check(firstRequest), true);
  await settle();
  assert.equal(generations[0].checks.take(), firstRequest);
  control.setEnabled(false);
  assert.equal(generations[0].signal.aborted, true);
  assert.equal(control.check(nextRequest), false);
  control.setEnabled(true);
  assert.equal(control.check(nextRequest), true);
  assert.equal(control.check(firstRequest), false);
  await settle();
  assert.equal(generations.length, 1, "never overlap old and new IPC generations");
  generations[0].resolve();
  await settle();
  assert.equal(generations.length, 2);
  assert.equal(generations[1].checks.take(), nextRequest);
  assert.equal(parent.signal.aborted, false, "the bot relay lifetime is separate");
  control.setEnabled(true);
  await settle();
  assert.equal(generations.length, 2, "duplicate enable is idempotent");
  const closing = control.close();
  assert.equal(generations[1].signal.aborted, true);
  generations[1].resolve();
  await closing;
  assert.equal(control.check(nextRequest), false);
});

test("unverified startup never publishes a guess; bounded retries recover stock and Discord", async () => {
  const stop = new AbortController();
  const samples = [null, null, null, null, 1, 1, 1];
  const attempts = [], reports = [], delays = [];
  let connections = 0;
  await runPersonalDropPresence(stop.signal, BOT_ID, {
    reader: async () => samples.shift(),
    connector: async () => {
      const attempt = ++connections;
      return {
        setActivity: async activity => {
          attempts.push(activity?.details);
          if (attempt === 1) throw new Error("temporary Discord rejection");
        },
        close() {},
      };
    },
    report: result => reports.push(result.state),
    pause: async ms => { delays.push(ms); if (!samples.length) stop.abort(); },
  });
  assert.deepEqual(reports, ["unverified", "unverified", "unverified", "unverified", "discord-unavailable", "active", "active"]);
  assert.deepEqual(attempts, ["\u{1F525} 1 NEW LIMITED", "\u{1F525} 1 NEW LIMITED"]);
  assert.deepEqual(delays, [5000, 15000, 30000, POLL_MS, 5000, POLL_MS, POLL_MS]);
});

test("a one-off Discord failure retries quickly and returns to ordinary polling", async () => {
  const stop = new AbortController();
  const samples = [1, 1, 1];
  const report = [], delays = [];
  let connect = 0;
  await runPersonalDropPresence(stop.signal, BOT_ID, {
    reader: async () => samples.shift(),
    connector: async () => ({ setActivity: ++connect === 1
      ? async () => { throw new Error("IPC unavailable"); } : async () => {}, close() {} }),
    report: result => report.push(result.state),
    pause: async ms => { delays.push(ms); if (!samples.length) stop.abort(); },
  });
  assert.deepEqual(report, ["discord-unavailable", "active", "active"]);
  assert.deepEqual(delays, [5000, POLL_MS, POLL_MS]);
});

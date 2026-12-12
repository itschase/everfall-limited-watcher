import assert from "node:assert/strict";
import test from "node:test";
import { composeEventImage, decodeListingImage } from "../../eventImage";
import { initialBotBannerJob, publishBotBanner, selectBotBannerListings } from "../../botBanner";
import { ReleaseQueue } from "../../releaseQueue";

const id = "1571958001928245378";
const image = "https://dunb17ur4ymx4.cloudfront.net/example.png";
const fixture = (listingId: string) => ({ id: listingId, images: [image] });
const enabled = { EF_BOT_BANNER_ENABLED:"true", DISCORD_BOT_TOKEN:"fixture-bot", DISCORD_APPLICATION_ID:id };

test("the banner uses at most three unique cars and the manual seed includes recent sold-out cars", () => {
  assert.deepEqual(selectBotBannerListings([fixture("1"), fixture("1"), fixture("2"), fixture("3"), fixture("4")]).map(row=>row.id), ["1","2","3"]);
  const item = { ...fixture("1"), name:"Monalisa",description:"", detectedAt:900,verifiedAt:950,soldOutAt:980 };
  assert.deepEqual(initialBotBannerJob("1", [item], 1000)?.listings.map(row=>row.id), ["1"]);
  assert.equal(initialBotBannerJob("1,2",[item],1000),null);
});

test("global banner write verifies the bot identity and changes only the banner at profile aspect ratio", async () => {
  const data = await composeEventImage([{ width:1,height:1,data:new Uint8Array([255,64,0,255]) }],1,1);
  const calls: string[] = [];
  const result = await publishBotBanner({
    ...enabled, MEDIA_BUCKET:{ get:async()=>({ arrayBuffer:async()=>data.slice().buffer }) },
  } as typeof enabled, [fixture("1"),fixture("2")], {
    fetcher: async (url, init) => {
      assert.equal(String(url),"https://discord.com/api/v10/users/@me");
      assert.equal(new Headers(init?.headers).get("Authorization"),"Bot fixture-bot");
      calls.push(init?.method ?? "GET");
      if (init?.method !== "PATCH") return Response.json({id,bot:true});
      const body = JSON.parse(String(init.body));
      assert.deepEqual(Object.keys(body),["banner"]);
      const png = Uint8Array.from(atob(body.banner.split(",")[1]),c=>c.charCodeAt(0));
      const rendered = await decodeListingImage(png.buffer);
      assert.equal(rendered.width,750);
      assert.equal(rendered.height,300);
      return Response.json({id,banner:"a".repeat(32)});
    },
    now:() => 1234,
  });
  assert.deepEqual(calls,["GET","PATCH"]);
  assert.equal(result.imageUrl, "https://cdn.discordapp.com/banners/" + id + "/" + "a".repeat(32) + ".png");
  assert.deepEqual(result.listingIds, ["1","2"]);
  await assert.rejects(publishBotBanner(enabled,[fixture("1")],{fetcher: async (_url, init) => {
    assert.notEqual(init?.method,"PATCH");
    return Response.json({id:"wrong",bot:true});
  }}),/Unexpected Discord bot identity/);
});

test("the queue publishes a new batch once and does not republish on verification or sellout", async t => {
  const values = new Map<string, unknown>([["ready",true], ["known",[]], ["presentation",{intervalMs:60000}]]);
  const background: Promise<unknown>[] = [];
  let alarm: number | null = null;
  let patches = 0;
  const pixel = await composeEventImage([{width:1,height:1,data:new Uint8Array([255,0,0,255])}],1,1);
  const state = {
    waitUntil(task: Promise<unknown>) { background.push(task); },
    storage: {
      async get<T>(key: string) { return structuredClone(values.get(key)) as T | undefined; },
      async put(key: string | Record<string, unknown>, value?: unknown) {
        for (const [k,v] of Object.entries(typeof key === "string" ? {[key]:value}:key)) values.set(k,structuredClone(v));
      },
      async list<T>({prefix, limit}: {prefix:string;limit?:number}) {
        return new Map([...values.keys()].filter(k=>k.startsWith(prefix)).sort().slice(0,limit).map(k=>[k,structuredClone(values.get(k)) as T]));
      },
      async delete(key: string|string[]) { for (const k of [key].flat()) values.delete(k); },
      async getAlarm(){ return alarm; },
      async setAlarm(value: number){alarm=value;},
    },
  };
  t.mock.method(globalThis,"fetch",async (url: RequestInfo|URL, init?:RequestInit) => {
    if (String(url) === "https://discord.com/api/v10/users/@me") {
      if (init?.method === "PATCH") {
        patches++;
        return Response.json({id,banner:(patches===1?"a":"b").repeat(32)});
      }
      return Response.json({id,bot:true});
    }
    return Response.json([]);
  });
  const queue = new ReleaseQueue(state, { ...enabled, MEDIA_BUCKET: { get: async ()=>({arrayBuffer:async()=>pixel.slice().buffer}) } });
  const observedAt=Date.now();
  async function scan(ids: string[], step: number, sold: string[] = []) {
    await queue.fetch(new Request("https://release.internal/scan", { method:"POST",body:JSON.stringify({
      id:String(step),observedAt:observedAt+step,
      result:{authoritative:true,listings:ids.map(listingId=>({...fixture(listingId),name:"Test",description:"Fixture"})),confirmedSoldOutIds:sold},
    }) }));
    while(background.length) await Promise.all(background.splice(0));
    await queue.fetch(new Request("https://release.internal/bot-banner/tick", { method:"POST" }));
    while(background.length) await Promise.all(background.splice(0));
  }
  const batch = async () => (await queue.fetch(new Request("https://release.internal/artwork-batch"))).json() as Promise<{listings:{id:string}[]}>;
  const published = async () => (await queue.fetch(new Request("https://release.internal/bot-banner"))).json() as Promise<{listingIds:string[]}>;
  await scan(["1","2"],1);
  assert.equal(patches,1);
  assert.deepEqual((await published()).listingIds,["1","2"]);
  assert.deepEqual((await batch()).listings.map(listing=>listing.id),["1","2"]);
  await scan(["1","2"],2);
  await scan(["2"],3,["1"]);
  assert.equal(patches,1);
  assert.deepEqual((await published()).listingIds,["1","2"]);
  assert.deepEqual((await batch()).listings.map(listing=>listing.id),["1","2"]);
  await scan(["2","3"],4);
  assert.equal(patches,2);
  assert.deepEqual((await published()).listingIds,["3"]);
  assert.deepEqual((await batch()).listings.map(listing=>listing.id),["3"]);
});

test("Discord identity redirects never forward the bot token", async () => {
  let calls = 0;
  await assert.rejects(publishBotBanner(enabled, [fixture("1")], {
    fetcher: async (_url, init) => {
      calls++;
      assert.equal(init?.redirect,"manual");
      assert.equal(init?.method,undefined);
      return new Response(null,{status:302,headers:{Location:"https://example.com/redirect"}});
    },
  }), /Discord identity check returned HTTP 302/);
  assert.equal(calls,1);
});

import assert from "node:assert/strict";
import test from "node:test";
import { composeEventImage, decodeListingImage, renderWidgetPhoto } from "../../eventImage";
import { openVersionedWidgetArtwork, readAutomaticWidgetSlot, saveWidgetArtworkChoice, saveWidgetArtworkDefault, rememberDropWidgetSlots } from "../../widgetArtworkSource";
import { announcementGalleryImage, generatedBannerUrl, widgetCompositeUrl } from "../../widgetArtwork";
import { buildCarDropPayload, buildWidgetPayload, computeWidgetContentHash, DEFAULT_IN_STOCK_TEMPLATE, DEFAULT_SOLD_OUT_TEMPLATE, DEFAULT_WIDGET_TEMPLATE, pickExactAnnouncementSlot } from "../presentation";

function memoryMedia() {
  type Row = { bytes: Uint8Array; etag: string; customMetadata?: Record<string,string> };
  const rows = new Map<string, Row>();
  const lookup = (key: string) => {
    const row = rows.get(key);
    return row ? { ...row, size: row.bytes.length, arrayBuffer: async () => Uint8Array.from(row.bytes).buffer } : null;
  };
  const media = {
    head: async (key: string) => lookup(key),
    get: async (key: string) => lookup(key),
    put: async (key: string, value: ArrayBuffer | Uint8Array | string, options?: R2PutOptions) => {
      if (rows.has(key) && (options?.onlyIf as { etagDoesNotMatch?: string })?.etagDoesNotMatch === "*") return null;
      rows.set(key, { bytes: typeof value === "string" ? new TextEncoder().encode(value) : new Uint8Array(value), etag: key, customMetadata: options?.customMetadata });
      return lookup(key);
    },
  };
  return { rows, media, env: { MEDIA_BUCKET: media as unknown as R2Bucket } };
}

test("Set Widget snapshots the chosen photo without touching slots or primary", async () => {
  const { rows, media, env } = memoryMedia();
  const pixel = (red: number, green: number) => composeEventImage([{ width: 1, height: 1, data: new Uint8Array([red, green, 0, 255]) }],1,1);
  await media.put("media:11:0", await pixel(255,0));
  await media.put("media:11:1", await pixel(0,255));
  const original0 = rows.get("media:11:0");
  const original1 = rows.get("media:11:1");
  const template = { ...DEFAULT_WIDGET_TEMPLATE, showFeaturedImage: true };
  const records = [{ id:"11", firstSeenAt:1, isAvailable:true, payload:{images:["https://example.com/main.png","https://example.com/widget.png"]} }];
  const portalOrigin = "https://everfall-limited-watcher.itschase.workers.dev";
  const before = await widgetCompositeUrl(env, records, template, portalOrigin);
  await saveWidgetArtworkChoice(env, "11", 1, decodeListingImage);
  assert.equal(rows.get("media:11:0"), original0);
  assert.equal(rows.get("media:11:1"), original1);
  const after = await widgetCompositeUrl(env, records, template, portalOrigin);
  assert.ok(after?.startsWith(portalOrigin + "/media/widget-photo-v2/11/"));
  assert.notEqual(before, after);
  const banner = await generatedBannerUrl(env, portalOrigin, { observedAt: 1, listings: [{id:"11",images:records[0].payload.images}] });
  assert.ok(banner?.startsWith(portalOrigin + "/media/widget-artwork/"));
  const key = "widget-artwork:render:" + banner!.split("/").at(-1)!.split(".")[0];
  const rendered = await decodeListingImage(Uint8Array.from(rows.get(key)!.bytes).buffer);
  assert.equal(rendered.width, 960);
  assert.deepEqual([...rendered.data.slice(0,3)],[0,255,0]);
  const params = { records, template, portalOrigin, safeOrigin: portalOrigin, catalogVersion: 1 };
  assert.notEqual(computeWidgetContentHash({ ...params, featuredArtworkUrl: before }), computeWidgetContentHash({ ...params, featuredArtworkUrl: after }));
  const payload = buildWidgetPayload({ ...params, featuredArtworkUrl: after });
  assert.ok(JSON.stringify(payload).includes(after!));
});

test("future default does not change earlier listings or a recorded slot", async () => {
  const { env } = memoryMedia();
  await saveWidgetArtworkDefault(env, 1, 100);
  await rememberDropWidgetSlots(env, ["11"], 90);
  await rememberDropWidgetSlots(env, ["12"], 110);
  await saveWidgetArtworkDefault(env, 2, 200);
  await rememberDropWidgetSlots(env, ["12","13"], 210);
  assert.equal(await readAutomaticWidgetSlot(env,"11"),undefined);
  assert.equal(await readAutomaticWidgetSlot(env,"12"),1);
  assert.equal(await readAutomaticWidgetSlot(env,"13"),2);
});

test("primary, custom and widget gallery modes select different photos on sold-out edits", () => {
  const site = "https://watcher.example.test";
  const zero = site+"/media/listings/11/0";
  const three = site+"/media/listings/11/3";
  const widget = site+"/media/widget-artwork/"+ "a".repeat(64) +".png";
  const car = {id:"11",name:"Test",description:"Test",url:"https://store.everfallcommunity.com/package/11",images:[three,zero],isAvailable:false};
  function image(mode: typeof DEFAULT_SOLD_OUT_TEMPLATE.galleryMode, soldOut = true) {
    const payload = buildCarDropPayload({car:{...car,isAvailable:!soldOut},portalOrigin:site,
      template:{...(soldOut?DEFAULT_SOLD_OUT_TEMPLATE:DEFAULT_IN_STOCK_TEMPLATE),galleryMode:mode,primaryImageSlot:3},
      soldOutFeaturedArtworkUrl:widget});
    return payload.components.find(node=>node.type===17)?.components.find((node:{type:number})=>node.type===12)?.items[0].media.url;
  }
  assert.equal(image("primary_only"),zero);
  assert.equal(image("custom_slot"),three);
  assert.equal(image("widget_slot"),widget);
  assert.equal(image("widget_slot",false),widget);
  assert.equal(image("none"),undefined);
  assert.equal(pickExactAnnouncementSlot([three],"11",0),undefined);
});

test("a cold or unavailable composite never falls back to slot 3 for a saved widget choice", async () => {
  const { env, media } = memoryMedia();
  const selected = await composeEventImage([{width:1,height:1,data:new Uint8Array([0,255,0,255])}],1,1);
  const other = await composeEventImage([{width:1,height:1,data:new Uint8Array([255,0,0,255])}],1,1);
  await media.put("media:11:2", selected);
  await media.put("media:11:3", other);
  // Simulate an existing choice saved before the versioned original was introduced.
  const choice = await saveWidgetArtworkChoice(env,"11",2,decodeListingImage);
  const car = {id:"11",images:["","","https://example.com/chosen.png","https://example.com/wrong.png"],isAvailable:false};
  const tpl = {...DEFAULT_SOLD_OUT_TEMPLATE,galleryMode:"widget_slot" as const};
  const origin = "https://watcher.example.test";
  const url = await announcementGalleryImage(env,car,tpl,3,origin);
  assert.equal(url,origin+"/media/widget-photo-v2/11/"+choice.revision+".png");
  const archive = await openVersionedWidgetArtwork(env,"11",choice.revision);
  assert.deepEqual(new Uint8Array(await archive!.arrayBuffer()),selected);
  await saveWidgetArtworkChoice(env,"11",3,decodeListingImage);
  assert.deepEqual(new Uint8Array(await (await openVersionedWidgetArtwork(env,"11",choice.revision))!.arrayBuffer()),selected);
  assert.equal(await openVersionedWidgetArtwork(env,"12",choice.revision),null);
});

test("live status and sold-out messages can both show the full gallery without changing legacy defaults", () => {
  const base = "https://watcher.example.test";
  const url = (slot:number) => base+"/media/listings/11/"+slot;
  const photos = Array.from({length:10},(_,slot)=>url(slot));
  const car = {id:"11",name:"Test",description:"",url:"https://store.everfallcommunity.com/package/11",images:photos,lastVerifiedAt:1,isAvailable:false};
  function announced(mode: typeof DEFAULT_SOLD_OUT_TEMPLATE.galleryMode) {
    const payload=buildCarDropPayload({car,portalOrigin:base,template:{...DEFAULT_SOLD_OUT_TEMPLATE,galleryMode:mode}});
    return payload.components.find(c=>c.type===17)?.components.find((c:{type:number})=>c.type===12)?.items.map((item:{media:{url:string}})=>item.media.url);
  }
  assert.deepEqual(announced("full_gallery"),photos);
  assert.deepEqual(announced("all_gallery"),[url(3)]);
  const records = [{id:"11",firstSeenAt:1,isAvailable:true,payload:{name:"Test",images:photos}}];
  function widget(mode: NonNullable<typeof DEFAULT_WIDGET_TEMPLATE.galleryMode>) {
    return buildWidgetPayload({records,portalOrigin:base,template:{...DEFAULT_WIDGET_TEMPLATE,galleryMode:mode,featuredImageSlot:6}, featuredArtworkUrl:base+"/render.png"});
  }
  assert.deepEqual(widget("all_gallery").embeds.map(embed=>embed.image.url),photos);
  assert.equal(widget("primary_only").embeds[0].image.url,url(0));
  assert.equal(widget("custom_slot").embeds[0].image.url,url(6));
  assert.equal(widget("widget_slot").embeds[0].image.url,base+"/render.png");
  assert.equal(widget("none").embeds[0].image,undefined);
  assert.equal(widget("none").embeds.length,1);
});

test("widget artwork is a separate 960x540 center crop at exactly 140% scale", async () => {
  const width=96,height=54;
  const rgba = Uint8Array.from({length:width*height*4},(_,i)=>i%4===0 ? Math.floor(i/4)%width : i%4===3 ? 255 : 0);
  const original = await composeEventImage([{width,height,data:rgba}],width,height,1);
  const crop = await decodeListingImage(Uint8Array.from(await renderWidgetPhoto(Uint8Array.from(original).buffer)).buffer);
  assert.equal(crop.width,960);assert.equal(crop.height,540);
  assert.equal(crop.data[0],13);
  assert.equal(crop.data[(960-1)*4],82);
  const legacy = await decodeListingImage(Uint8Array.from(await renderWidgetPhoto(Uint8Array.from(original).buffer,1.2)).buffer);
  assert.equal(legacy.data[0],8);
  assert.equal(legacy.data[(960-1)*4],87);
});

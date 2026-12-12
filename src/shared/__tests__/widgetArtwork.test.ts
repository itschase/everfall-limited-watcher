import assert from "node:assert/strict";
import test from "node:test";
import { composeEventImage, decodeListingImage } from "../../eventImage";
import { readAutomaticWidgetSlot, saveWidgetArtworkChoice, saveWidgetArtworkDefault, rememberDropWidgetSlots } from "../../widgetArtworkSource";
import { widgetCompositeUrl } from "../../widgetArtwork";
import { buildWidgetPayload, computeWidgetContentHash, DEFAULT_WIDGET_TEMPLATE } from "../presentation";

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
  assert.ok(after?.startsWith(portalOrigin + "/media/widget-artwork/"));
  assert.notEqual(before, after);
  const key = "widget-artwork:render:" + after!.split("/").at(-1)!.split(".")[0];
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

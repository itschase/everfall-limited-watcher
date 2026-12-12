import { readReleaseArtworkBatch, type ReleaseArtworkBatch } from "./releaseQueueClient";
import { generateEventPreview, type EventArtworkListing } from "./eventImage";
import { readAutomaticWidgetSlot, readWidgetArtworkChoice, widgetArtworkDigest, widgetHeroKey, widgetPhotoUrl } from "./widgetArtworkSource";
import { getWidgetGalleryMode, pickExactAnnouncementSlot, pickValidListingImage, selectOrderedWidgetRecords, usesAnnouncementWidgetArtwork, type AnnouncementTemplate, type BuildWidgetPayloadParams, type WidgetTemplateConfig } from "./shared/presentation";

type MediaEnv = { MEDIA_BUCKET?: R2Bucket } & Parameters<typeof readReleaseArtworkBatch>[0];

export async function generatedBannerUrl(env: MediaEnv, origin: string, existing?: ReleaseArtworkBatch | null) {
  const batch = existing === undefined ? await readReleaseArtworkBatch(env) : existing;
  if (!batch?.listings.length) return undefined;
  return renderedWidgetImage(env, batch.listings.slice(0,3), origin);
}

async function renderedWidgetImage(env: MediaEnv, listings: EventArtworkListing[], origin: string, generate = true) {
  const bucket = env.MEDIA_BUCKET;
  if (!bucket?.head || !bucket?.put || !/^https:\/\//.test(origin) || !listings.length) return undefined;
  try {
    const versions = await Promise.all(listings.map(async listing => {
      const manual = await readWidgetArtworkChoice(env,listing.id);
      if (manual) return [listing.id,manual.revision];
      const slot = await readAutomaticWidgetSlot(env,listing.id) ?? listing.widgetFallbackSlot ?? 3;
      const [selected, fallback] = await Promise.all([bucket.head("media:"+listing.id+":"+slot),bucket.head("media:"+listing.id+":0")]);
      return [listing.id,slot,selected?.etag ?? "",fallback?.etag ?? "",listing.images];
    }));
    const digest = await widgetArtworkDigest(new TextEncoder().encode(JSON.stringify(["widget-composite-v2",versions])));
    const key = widgetHeroKey(digest);
    if (!(await bucket.head(key))) {
      if (!generate) return undefined;
      const rendered = await generateEventPreview(env,listings);
      if (!rendered) return undefined;
      const png = Uint8Array.from(atob(rendered.slice("data:image/png;base64,".length)), value=>value.charCodeAt(0));
      await bucket.put(key,png,{httpMetadata:{contentType:"image/png"},onlyIf:{etagDoesNotMatch:"*"}});
    }
    return origin.replace(/\/$/, "")+"/media/widget-artwork/"+digest+".png";
  } catch {
    return undefined;
  }
}

export function widgetArtworkRecords(records: BuildWidgetPayloadParams["records"], template: WidgetTemplateConfig) {
  if (getWidgetGalleryMode(template) !== "widget_slot") return [];
  const { activeRecords, selectedRecords } = selectOrderedWidgetRecords(records,template);
  return (activeRecords.length ? activeRecords : selectedRecords).slice(0,1);
}

export async function widgetCompositeUrl(env: MediaEnv, records: BuildWidgetPayloadParams["records"], template: WidgetTemplateConfig, origin: string) {
  const mode = getWidgetGalleryMode(template);
  if (mode === "generated_banner") return generatedBannerUrl(env, origin);
  if (mode !== "widget_slot" || !env.MEDIA_BUCKET) return undefined;
  const listings = widgetArtworkRecords(records, template).map(record=>({
    id:record.id,images:record.payload?.images ?? [],widgetFallbackSlot:template.featuredImageSlot ?? 3,
  }));
  const first = listings[0];
  return first ? singleSoldOutArtworkUrl(env, first.id, first.images, first.widgetFallbackSlot, origin) : undefined;
}

export async function announcementGalleryImage(env: MediaEnv, car: { id: string; images: string[]; isAvailable?: boolean }, template: AnnouncementTemplate | undefined, fallbackSlot: number, origin: string) {
  if (template?.galleryMode === "none") return null;
  if (template?.galleryMode === "generated_banner") return await generatedBannerUrl(env, origin) ?? null;
  if (template?.galleryMode === "full_gallery") return undefined;
  const usesWidget = usesAnnouncementWidgetArtwork(template, car.isAvailable === false);
  if (!usesWidget && car.isAvailable !== false) return undefined;
  const slot = usesWidget ? fallbackSlot : template?.galleryMode === "custom_slot" ? template.primaryImageSlot || 0 : 0;
  if (!usesWidget) return pickExactAnnouncementSlot(car.images, car.id, slot) ?? null;
  return (await singleSoldOutArtworkUrl(env, car.id, car.images, slot, origin)) ??
    pickValidListingImage(car.images, slot, { listingId: car.id });
}

export async function singleSoldOutArtworkUrl(env: MediaEnv, id: string, images: string[], slot: number, origin: string) {
  const choice = await readWidgetArtworkChoice(env,id);
  if (choice) {
    if (!/^https:\/\//.test(origin)) throw new Error("A public origin is required for selected widget artwork.");
    return widgetPhotoUrl(origin, id, choice.revision);
  }
  const automaticSlot = await readAutomaticWidgetSlot(env,id);
  const url = pickValidListingImage(images, automaticSlot ?? slot, { listingId:id });
  const archived = url?.match(new RegExp("/media/listings/" + id + "/([0-9])(?:[?#]|$)"));
  if (archived && /^\d{1,20}$/.test(id) && origin.startsWith("https://")) {
    const index = Number(archived[1]);
    const etag = (await env.MEDIA_BUCKET?.head?.("media:" + id + ":" + index).catch(() => null))?.etag;
    if (etag && /^[a-f0-9]{32,64}$/.test(etag)) return widgetPhotoUrl(origin,id,etag,index);
  }
  return url;
}

import { generateEventPreview, type EventArtworkListing } from "./eventImage";
import { readAutomaticWidgetSlot, readWidgetArtworkChoice, widgetArtworkDigest, widgetHeroKey } from "./widgetArtworkSource";
import { pickExactAnnouncementSlot, pickValidListingImage, selectOrderedWidgetRecords, usesAnnouncementWidgetArtwork, type AnnouncementTemplate, type BuildWidgetPayloadParams, type WidgetTemplateConfig } from "./shared/presentation";

type MediaEnv = { MEDIA_BUCKET?: R2Bucket };

async function renderedWidgetImage(env: MediaEnv, listings: EventArtworkListing[], origin: string) {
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
    const digest = await widgetArtworkDigest(new TextEncoder().encode(JSON.stringify(["widget-composite-v1",versions])));
    const key = widgetHeroKey(digest);
    if (!(await bucket.head(key))) {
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
  if (!template.showFeaturedImage) return [];
  const { activeRecords, selectedRecords } = selectOrderedWidgetRecords(records,template);
  return (activeRecords.length ? activeRecords : selectedRecords.slice(0,1)).slice(0,3);
}

export async function widgetCompositeUrl(env: MediaEnv, records: BuildWidgetPayloadParams["records"], template: WidgetTemplateConfig, origin: string) {
  if (!template.showFeaturedImage || !env.MEDIA_BUCKET) return undefined;
  return renderedWidgetImage(env, widgetArtworkRecords(records, template).map(record=>({
    id:record.id,images:record.payload?.images ?? [],widgetFallbackSlot:template.featuredImageSlot ?? 3,
  })), origin);
}

export async function announcementGalleryImage(env: MediaEnv, car: { id: string; images: string[]; isAvailable?: boolean }, template: AnnouncementTemplate | undefined, fallbackSlot: number, origin: string) {
  if (template?.galleryMode === "none") return null;
  const usesWidget = usesAnnouncementWidgetArtwork(template, car.isAvailable === false);
  if (!usesWidget && car.isAvailable !== false) return undefined;
  const slot = usesWidget ? fallbackSlot : template?.galleryMode === "custom_slot" ? template.primaryImageSlot || 0 : 0;
  if (!usesWidget) return pickExactAnnouncementSlot(car.images, car.id, slot) ?? null;
  return (await singleSoldOutArtworkUrl(env, car.id, car.images, slot, origin)) ??
    pickValidListingImage(car.images, slot, { listingId: car.id });
}

export async function singleSoldOutArtworkUrl(env: MediaEnv, id: string, images: string[], slot: number, origin: string) {
  return renderedWidgetImage(env,[{id,images,widgetFallbackSlot:slot}],origin);
}

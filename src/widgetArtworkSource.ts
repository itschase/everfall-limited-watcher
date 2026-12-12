const DEFAULTS = "widget-artwork:defaults:v1";
export const WIDGET_SOURCE_CAP = 8_000_000;
export interface ArtworkChoice {
  slot: number;
  sourceETag: string | null;
  revision: string;
}
interface SlotRule { slot: number; effectiveAt: number }
type MediaEnv = { MEDIA_BUCKET?: R2Bucket };
const slotValid = (slot: number) => Number.isInteger(slot) && slot >= 0 && slot <= 9;
const validId = (id: string) => /^\d{1,20}$/.test(id);
export const widgetHeroKey = (digest: string) => "widget-artwork:render:" + digest;
const sourceKey = (id: string) => "widget-artwork:source:" + id;
const versionKey = (id: string, revision: string) => "widget-artwork:original:" + id + ":" + revision;
export const widgetPhotoRenderKey = (id: string, revision: string, slot?: number, version: 1 | 2 = 2) => "widget-photo:v" + version + ":" + id + ":" + (slot === undefined ? "saved" : slot) + ":" + revision;
export function widgetPhotoUrl(origin: string, id:string, revision:string, slot?: number) {
  return origin.replace(/\/$/, "") + "/media/widget-photo-v2/" + id + "/" + (slot === undefined ? "" : "slot/" + slot + "/") + revision + ".png";
}
const validRevision = (value: string) => /^[a-f0-9]{64}$/.test(value);

export async function openVersionedWidgetArtwork(env: MediaEnv, id: string, revision: string) {
  if (!validId(id) || !validRevision(revision) || !env.MEDIA_BUCKET) return null;
  const stored = await env.MEDIA_BUCKET.get(versionKey(id, revision));
  if (stored) return stored;
  // Existing selections already have an archived copy. Only serve the requested revision.
  const current = await env.MEDIA_BUCKET.get(sourceKey(id));
  if (current?.customMetadata?.revision === revision) return current;
  return null;
}
const autoKey = (id: string) => "widget-artwork:auto:" + id;

export async function widgetArtworkDigest(bytes: ArrayBuffer | Uint8Array): Promise<string> {
  const data = bytes instanceof Uint8Array ? Uint8Array.from(bytes).buffer : bytes;
  return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", data)),
    b => b.toString(16).padStart(2, "0")).join("");
}

export async function readWidgetArtworkRules(env: MediaEnv): Promise<SlotRule[]> {
  const object = await env.MEDIA_BUCKET?.get(DEFAULTS);
  if (!object || object.size > 32_000) return [];
  const history = await object.arrayBuffer().then(bytes => JSON.parse(new TextDecoder().decode(bytes)) as SlotRule[]).catch(() => []);
  return Array.isArray(history) ? history.filter(rule => slotValid(rule?.slot) && rule.effectiveAt > 0)
    .sort((a,b)=>a.effectiveAt-b.effectiveAt) : [];
}

export function widgetDefaultAt(history: SlotRule[], detectedAt: number): number | undefined {
  return [...history].reverse().find(rule=>rule.effectiveAt <= detectedAt)?.slot;
}

export async function saveWidgetArtworkDefault(env: MediaEnv, slot: number, now = Date.now()) {
  if (!env.MEDIA_BUCKET || !slotValid(slot)) throw new Error("Choose a source slot between 0 and 9.");
  const history=await readWidgetArtworkRules(env);
  if (history.at(-1)?.slot === slot) return history;
  const next=[...history,{slot,effectiveAt:now}];
  if (next.length > 400) throw new Error("The source-slot history is full.");
  await env.MEDIA_BUCKET.put(DEFAULTS,JSON.stringify(next),{httpMetadata:{contentType:"application/json"}});
  return next;
}

export async function rememberDropWidgetSlots(env: MediaEnv, ids: string[], detectedAt: number) {
  if (!env.MEDIA_BUCKET) return;
  const selected=widgetDefaultAt(await readWidgetArtworkRules(env),detectedAt);
  if (selected===undefined) return;
  await Promise.all(ids.filter(validId).map(id=>env.MEDIA_BUCKET!.put(autoKey(id),String(selected),{
    onlyIf:{etagDoesNotMatch:"*"},httpMetadata:{contentType:"text/plain"},customMetadata:{slot:String(selected)},
  })));
}

export async function readWidgetArtworkChoice(env: MediaEnv,id: string): Promise<ArtworkChoice | null> {
  if (!validId(id)) return null;
  const m=(await env.MEDIA_BUCKET?.head?.(sourceKey(id)))?.customMetadata;
  const slot=Number(m?.slot);
  return m&&slotValid(slot)&&/^[a-f0-9]{64}$/.test(m.revision||"") ?
    {slot,revision:m.revision,sourceETag:m.sourceETag||null} : null;
}

export async function openWidgetArtworkSource(env: MediaEnv,id:string) {
  return validId(id)?env.MEDIA_BUCKET?.get(sourceKey(id)):undefined;
}

export async function readAutomaticWidgetSlot(env: MediaEnv,id:string) {
  if (!validId(id)) return undefined;
  const value=(await env.MEDIA_BUCKET?.head?.(autoKey(id)))?.customMetadata?.slot;
  return value && /^\d$/.test(value) ? Number(value) : undefined;
}

export async function saveWidgetArtworkChoice(env: MediaEnv,id:string,slot:number, validate:(bytes:ArrayBuffer)=>Promise<unknown>) {
  if (!env.MEDIA_BUCKET || !validId(id) || !slotValid(slot)) throw new Error("Select a vehicle and an archived image.");
  const object=await env.MEDIA_BUCKET.get("media:"+id+":"+slot);
  if (!object || object.size>WIDGET_SOURCE_CAP) throw new Error("Choose an archived image no larger than 8 MB.");
  const bytes=await object.arrayBuffer();
  await validate(bytes);
  const choice={slot,sourceETag:object.etag,revision:await widgetArtworkDigest(bytes)};
  const previous = await env.MEDIA_BUCKET.get(sourceKey(id));
  const previousRevision = previous?.customMetadata?.revision;
  if (previous && previousRevision && validRevision(previousRevision) && previousRevision !== choice.revision &&
    !await env.MEDIA_BUCKET.head(versionKey(id, previousRevision))) {
    await env.MEDIA_BUCKET.put(versionKey(id, previousRevision), await previous.arrayBuffer(), { httpMetadata: previous.httpMetadata, onlyIf: { etagDoesNotMatch: "*" } });
  }
  const metadata = { httpMetadata: object.httpMetadata, customMetadata:{slot:String(slot),sourceETag:object.etag,revision:choice.revision} };
  await env.MEDIA_BUCKET.put(versionKey(id, choice.revision), bytes, { ...metadata, onlyIf: { etagDoesNotMatch: "*" } });
  await env.MEDIA_BUCKET.put(sourceKey(id), bytes, metadata);
  return choice;
}

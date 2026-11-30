// Only the sold-out records already listed on the public homepage are saved here.
const KEY = "snapshots:public-vehicle-archive:v1";
const MAX_BYTES = 512 * 1024;

export interface PublicArchiveSnapshot<T> {
  listings: T[];
  catalogVersion: number;
  savedAt: number;
}

export async function readPublicArchiveSnapshot<T extends { isAvailable: boolean; soldOutAt: number | null }>(bucket?: R2Bucket) {
  const object = await bucket?.get(KEY);
  if (!object) return null;
  if (object.size > MAX_BYTES) {
    await object.body.cancel();
    return null;
  }
  const data = JSON.parse(new TextDecoder().decode(await object.arrayBuffer())) as PublicArchiveSnapshot<T>;
  if (!Number.isSafeInteger(data.catalogVersion) || !Number.isSafeInteger(data.savedAt) || !Array.isArray(data.listings)) return null;
  const listings = data.listings.slice(0, 10).filter(item => item?.isAvailable === false && item.soldOutAt);
  return listings.length ? { ...data, listings } : null;
}

export async function savePublicArchiveSnapshot<T>(bucket: R2Bucket, listings: T[], catalogVersion: number) {
  if (!listings.length) return;
  const hash = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify(listings)))))
    .map(byte => byte.toString(16).padStart(2, "0")).join("");
  const previous = await bucket.head(KEY);
  if (previous?.customMetadata?.hash === hash || Number(previous?.customMetadata?.catalogVersion) > catalogVersion) return;
  const content = JSON.stringify({ listings, catalogVersion, savedAt: Date.now() });
  if (new TextEncoder().encode(content).byteLength > MAX_BYTES) return;
  await bucket.put(KEY, content, {
    httpMetadata: { contentType: "application/json" },
    customMetadata: { hash, catalogVersion: String(catalogVersion) },
  });
}

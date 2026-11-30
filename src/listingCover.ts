import createWebpEncoder from "@jsquash/webp/codec/enc/webp_enc.js";
import { defaultOptions } from "@jsquash/webp/meta.js";
import { initEmscriptenModule } from "@jsquash/webp/utils.js";
import { decodeListingImage } from "./eventImage";

const COVER_WIDTH = 640;
const COVER_HEIGHT = 460;
const MAX_SOURCE_BYTES = 4 * 1024 * 1024;
const MAX_SOURCE_PIXELS = 8_000_000;
let encoder: Awaited<ReturnType<typeof createWebpEncoder>> | undefined;

export async function initListingCoverEncoder(module: WebAssembly.Module) {
  encoder = await initEmscriptenModule(createWebpEncoder, module);
}

export function listingCoverKey(listingId: string, index: number) {
  return `media-cover:v2:${listingId}:${index}`;
}

function canDecodeCover(source: ArrayBuffer): boolean {
  if (source.byteLength < 30 || source.byteLength > MAX_SOURCE_BYTES) return false;
  const header = new DataView(source);
  // JPEG decoding already enforces its own resolution and memory limits.
  if (header.getUint16(0) === 0xffd8) return true;
  let width: number;
  let height: number;
  if (header.getUint32(0) === 0x89504e47 && header.getUint32(12) === 0x49484452) {
    width = header.getUint32(16);
    height = header.getUint32(20);
  } else if (header.getUint32(0) === 0x52494646 && header.getUint32(8) === 0x57454250) {
    const format = header.getUint32(12);
    if (format === 0x56503858) { // VP8X
      width = 1 + (header.getUint32(24, true) & 0xffffff);
      height = 1 + (header.getUint32(26, true) >>> 8);
    } else if (format === 0x56503820) { // VP8
      width = header.getUint16(26, true) & 0x3fff;
      height = header.getUint16(28, true) & 0x3fff;
    } else if (format === 0x5650384c) { // VP8L
      const dimensions = header.getUint32(21, true);
      width = 1 + (dimensions & 0x3fff);
      height = 1 + ((dimensions >>> 14) & 0x3fff);
    } else return false;
  } else return false;
  return width > 0 && height > 0 && width * height <= MAX_SOURCE_PIXELS;
}

export async function encodeListingCover(source: ArrayBuffer): Promise<Uint8Array | null> {
  if (!encoder || !canDecodeCover(source)) return null;
  const image = await decodeListingImage(source);
  if (image.width * image.height > MAX_SOURCE_PIXELS) return null;
  const scale = Math.min(1, COVER_WIDTH / image.width, COVER_HEIGHT / image.height);
  const width = Math.max(1, Math.round(image.width * scale));
  const height = Math.max(1, Math.round(image.height * scale));
  const data = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const left = Math.floor((x * image.width) / width);
      const top = Math.floor((y * image.height) / height);
      const right = Math.min(image.width - 1, left + Math.floor(image.width / width / 2));
      const bottom = Math.min(image.height - 1, top + Math.floor(image.height / height / 2));
      const dest = (y * width + x) * 4;
      for (let channel = 0; channel < 3; channel++) {
        const a = image.data[(top * image.width + left) * 4 + channel];
        const b = image.data[(top * image.width + right) * 4 + channel];
        const c = image.data[(bottom * image.width + left) * 4 + channel];
        const d = image.data[(bottom * image.width + right) * 4 + channel];
        data[dest + channel] = Math.round((a + b + c + d) / 4);
      }
      data[dest + 3] = 255;
    }
  }
  const encoded = encoder.encode(data, width, height, { ...defaultOptions, quality: 76, method: 2 });
  return encoded && encoded.byteLength < source.byteLength ? encoded.slice() : null;
}

export async function getListingCover(bucket: R2Bucket | undefined, id: string, index: number, request: Request): Promise<Response> {
  const original = `/media/listings/${id}/${index}`;
  const fallback = () => new Response(null, { status: 302, headers: { Location: original, "Cache-Control": "no-store" } });
  if (!bucket) return fallback();
  const sourceKey = `media:${id}:${index}`;
  const coverKey = listingCoverKey(id, index);
  const source = await bucket.head(sourceKey);
  if (!source || source.size > MAX_SOURCE_BYTES) return fallback();
  const etag = `"cover-v2-${source.etag}"`;
  const headers = { "Content-Type": "image/webp", "Cache-Control": "public, max-age=600", ETag: etag };
  const cached = await bucket.get(coverKey);
  if (cached?.customMetadata?.sourceEtag === source.etag) {
    if (request.headers.get("If-None-Match") === etag) {
      await cached.body.cancel();
      return new Response(null, { status: 304, headers });
    }
    return new Response(cached.body, { headers });
  }
  await cached?.body.cancel();
  const file = await bucket.get(sourceKey);
  if (!file) return fallback();
  if (file.size > MAX_SOURCE_BYTES || file.etag !== source.etag) {
    await file.body.cancel();
    return fallback();
  }
  let bytes: Uint8Array | null;
  try { bytes = await encodeListingCover(await file.arrayBuffer()); }
  catch { return fallback(); }
  if (!bytes) return fallback();
  // If the original changed while the cover was built, use the current original.
  if ((await bucket.head(sourceKey))?.etag !== source.etag) return fallback();
  await bucket.put(coverKey, bytes, { httpMetadata: { contentType: "image/webp" }, customMetadata: { sourceEtag: source.etag } });
  if ((await bucket.head(sourceKey))?.etag !== source.etag) return fallback();
  return new Response(bytes as Uint8Array<ArrayBuffer>, { headers });
}

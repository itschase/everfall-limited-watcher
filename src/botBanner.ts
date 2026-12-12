import { fetchDiscordWithRetry } from "./discord";
import { generateEventPreview } from "./eventImage";
import type { QueuedPublicListing } from "./releaseQueueClient";

export interface BotBannerListing {
  id: string;
  images: string[];
}

export interface PublishedBotBanner {
  imageUrl: string;
  listingIds: string[];
  updatedAt: number;
}

export interface BotBannerJob {
  observedAt: number;
  listings: BotBannerListing[];
  attempts: number;
  nextAttemptAt: number;
  done?: boolean;
  revision?: number;
  artworkRefresh?: boolean;
  failure?: string;
}

export function botBannerEnabled(env: { EF_BOT_BANNER_ENABLED?: string }) {
  return env.EF_BOT_BANNER_ENABLED === "true";
}

export function selectBotBannerListings(listings: readonly BotBannerListing[]): BotBannerListing[] {
  const result = new Map<string, BotBannerListing>();
  for (const listing of listings) {
    if (!listing || !/^\d{1,20}$/.test(listing.id) || result.has(listing.id)) continue;
    // Preserve order and source slots for the event image renderer.
    if (!Array.isArray(listing.images) || !listing.images.some(url => typeof url === "string" && url.length > 0)) continue;
    result.set(listing.id, { id: listing.id, images: listing.images.slice(0, 10).map(url => typeof url === "string" && url.length <= 2048 ? url : "") });
    if (result.size >= 3) break;
  }
  return [...result.values()];
}

export function initialBotBannerJob(ids: unknown, stock: Pick<QueuedPublicListing, "id" | "images" | "detectedAt">[], now: number): BotBannerJob | null {
  if (typeof ids !== "string" || !/^\d{1,20}(,\d{1,20}){0,2}$/.test(ids)) return null;
  const requested = ids.split(",");
  if (new Set(requested).size !== requested.length) return null;
  const rows = requested.flatMap(id => stock.filter(row => row.id === id).slice(0, 1));
  const listings = selectBotBannerListings(rows);
  if (listings.length !== requested.length || rows.some(row => !Number.isSafeInteger(row.detectedAt) ||
      now - row.detectedAt < 0 || now - row.detectedAt > 3 * 86_400_000)) return null;
  return { listings, observedAt: Math.max(...rows.map(row => row.detectedAt)), attempts: 0, nextAttemptAt: 0 };
}

function transportFailure(error: unknown) {
  if (!(error instanceof Error)) return "";
  if (/subrequest/i.test(error.message)) return " (subrequest limit)";
  if (/timeout|abort/i.test(error.name)) return " (timed out)";
  if (/redirect/i.test(error.message)) return " (redirect refused)";
  return "";
}

export async function publishBotBanner(
  env: { EF_BOT_BANNER_ENABLED?: string; DISCORD_BOT_TOKEN?: string; DISCORD_APPLICATION_ID?: string },
  listings: BotBannerListing[],
  { fetcher = fetchDiscordWithRetry, render = generateEventPreview, now = Date.now, existingHash }: {
    fetcher?: (url: string, init?: RequestInit) => Promise<Response>; render?: typeof generateEventPreview; now?: () => number; existingHash?: string;
  } = {},
): Promise<PublishedBotBanner> {
  const id = env.DISCORD_APPLICATION_ID;
  const selected = selectBotBannerListings(listings);
  if (!botBannerEnabled(env) || !id || !/^\d{17,20}$/.test(id) || !env.DISCORD_BOT_TOKEN || !selected.length)
    throw new Error("Invalid bot banner configuration.");
  const url = "https://discord.com/api/v10/users/@me";
  const headers = { Authorization: "Bot " + env.DISCORD_BOT_TOKEN };
  const read = await fetcher(url, { headers, redirect: "manual", signal: AbortSignal.timeout(7000) }).catch(error => { throw new Error("Discord identity request failed" + transportFailure(error) + "."); });
  if (!read.ok) throw new Error("Discord identity check returned HTTP " + read.status + ".");
  const current = await read.json() as { id?: string; bot?: boolean; banner?: string };
  if (current.id !== id || current.bot !== true) throw new Error("Unexpected Discord bot identity.");
  const result = (hash: string) => ({ imageUrl: "https://cdn.discordapp.com/banners/" + id + "/" + hash + ".png", listingIds: selected.map(item => item.id), updatedAt: now() });
  if (existingHash && /^[0-9a-f]{32}$/.test(existingHash) && current.banner === existingHash) return result(existingHash);
  const banner = await render(env, selected, "bot-banner").catch(() => { throw new Error("Bot banner renderer failed."); });
  if (!banner || banner.length > 2_000_000 || !banner.startsWith("data:image/png;base64,iVBOR"))
    throw new Error("Could not generate a bot banner.");
  const write = await fetcher(url, {
    method: "PATCH", headers: { ...headers, "Content-Type": "application/json" }, body: JSON.stringify({ banner }),
    redirect: "manual", signal: AbortSignal.timeout(9000),
  }).catch(error => { throw new Error("Discord banner upload request failed" + transportFailure(error) + "."); });
  if (!write.ok) {
    const rejected = await write.json().catch(() => null) as { code?: number } | null;
    throw new Error("Discord banner upload returned HTTP " + write.status + (Number.isSafeInteger(rejected?.code) ? " (code " + rejected?.code + ")" : "") + ".");
  }
  const updated = await write.json() as { id?: string; banner?: string };
  if (updated.id !== id || !updated.banner || !/^[0-9a-f]{32}$/.test(updated.banner))
    throw new Error("Discord did not confirm the bot banner.");
  return result(updated.banner);
}

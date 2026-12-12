import { announcementGalleryImage, widgetCompositeUrl } from "./widgetArtwork";

import { getAllGuildIds, getAllWidgetDeployments, getCatalogSnapshot, getGuildConfig, getGuildSentMessages, getListingOverridesMap, getPresentationConfig, type ListingRecord } from "./kv";
import { editDiscordChannelMessage, resolvePublicOrigin, type CarListing } from "./scraper";
import { fetchDiscordChannelMessage, fetchDiscordWithRetry } from "./discord";
import { matchesPublishedListing, patchPublishedListingCheck, patchPublishedListingSoldOut, patchPublishedWidgetStock } from "./discordStockPreservation";
import { DEFAULT_WIDGET_TEMPLATE, buildListingLinkButtons, buildWidgetPayload, pickValidListingImage, resolveEffectiveWidgetTemplate, type AnnouncementTemplate, type BuildWidgetPayloadParams, type WidgetTemplateConfig } from "./shared/presentation";
import type { QueuedPublicListing, ReleaseReceipt } from "./releaseQueueClient";
import type { VehicleMetadataOverride } from "./shared/features";

export type EmbedTarget = Pick<ReleaseReceipt, "guildId" | "channelId" | "listingId" | "messageId" | "timestamp">;
export interface WidgetTarget {
  id: string;
  guildId: string;
  channelId: string;
  messageId: string;
  template: WidgetTemplateConfig;
}
export interface DiscordContinuity {
  widgets: WidgetTarget[];
  embeds: EmbedTarget[];
  records: BuildWidgetPayloadParams["records"];
  overrides: Record<string, VehicleMetadataOverride>;
  soldOutTemplate: AnnouncementTemplate;
}

export async function loadDiscordContinuity(env: any): Promise<DiscordContinuity> {
  const [snapshot, bundle, widgets, guildIds, overrides] = await Promise.all([
    getCatalogSnapshot(env), getPresentationConfig(env), getAllWidgetDeployments(env),
    getAllGuildIds(env), getListingOverridesMap(env),
  ]);
  const recentlyAvailable = new Set(snapshot.records.filter(record => record.isAvailable).map(record => record.id));
  const records = [...snapshot.records].sort((a, b) => b.firstSeenAt - a.firstSeenAt)
    .filter((record, index) => index < 12 || recentlyAvailable.has(record.id))
    .slice(0, 30)
    .map(record => ({
      id: record.id, firstSeenAt: record.firstSeenAt, isAvailable: record.isAvailable,
      lastVerifiedAt: record.lastVerifiedAt, soldOutAt: record.soldOutAt,
      payload: continuityPayload(record),
      override: overrides[record.id] || null,
    }));
  const trackedGuilds = [...new Set([...guildIds, ...widgets.map(widget => widget.guildId)])];
  const maps = new Map(await Promise.all(trackedGuilds.map(async guildId => [guildId, await getGuildConfig(env, guildId)] as const)));
  const tracked = await Promise.all(guildIds.map(async guildId => {
    if (!recentlyAvailable.size) return [];
    const sent = await getGuildSentMessages(env, guildId);
    return Object.values(sent).filter(ref => recentlyAvailable.has(ref.listingId) && !ref.isSoldOutRendered && ref.messageId && ref.channelId)
      .map(ref => ({
        guildId, channelId: ref.channelId, listingId: ref.listingId, messageId: ref.messageId,
        timestamp: Math.max(ref.sentAt, ref.updatedAt ?? 0),
      }));
  }));
  return {
    records, embeds: tracked.flat(),
    overrides: Object.fromEntries(records.flatMap(record => overrides[record.id] ? [[record.id, overrides[record.id]]] : [])),
    soldOutTemplate: bundle.announcements.soldOut,
    widgets: widgets.filter(widget => widget.channelId && widget.messageId).map(widget => ({
      id: widget.id, guildId: widget.guildId, channelId: widget.channelId, messageId: widget.messageId,
      template: widget.customTemplate || resolveEffectiveWidgetTemplate(bundle, widget.templateId, maps.get(widget.guildId)?.widgetTemplateId),
    })),
  };
}

function continuityPayload(record: ListingRecord) {
  const source = record.payload || {};
  return {
    name: String(source.name || "").slice(0, 140), description: String(source.description || "").slice(0, 2500),
    url: String(source.url || "").slice(0, 2048), images: Array.isArray(source.images) ? source.images.slice(0, 10) : [],
  };
}

type Stamp = NonNullable<BuildWidgetPayloadParams["monitorStatus"]>;
type EditResult = "edited" | "skip" | "retry";

function completed(result: { ok: boolean; httpStatus?: number }): EditResult {
  return result.ok ? "edited" : result.httpStatus === 404 ? "skip" : "retry";
}

const suppressMentions = { parse: [], roles: [], users: [], replied_user: false };

export async function refreshContinuityEmbed(env: any, target: EmbedTarget, car: CarListing, monitorStatus: Stamp, template?: AnnouncementTemplate, soldOutFeaturedImageSlot = 3): Promise<EditResult> {
  if (!target.messageId || !env.DISCORD_BOT_TOKEN) return "skip";
  const actual = await fetchDiscordChannelMessage(env.DISCORD_BOT_TOKEN, target.channelId, target.messageId);
  if (!actual.ok) return completed(actual);
  if (!actual.message || Array.isArray(actual.message)) return "retry";
  const botId = env.DISCORD_APPLICATION_ID || env.DISCORD_CLIENT_ID;
  if (botId && actual.message.author?.id !== botId) return "skip";
  const origin = resolvePublicOrigin(env);
  const verified = (car.isAvailable === false ? car.soldOutAt : undefined) || car.lastVerifiedAt || monitorStatus.checkedAt;
  const payload = car.isAvailable === false ? patchPublishedListingSoldOut(actual.message, car.id, origin, template, verified,
    await announcementGalleryImage(env, car, template, soldOutFeaturedImageSlot, origin),
    template ? buildListingLinkButtons({ car, template, portalOrigin: origin, monitorStatus }) : undefined,
    template?.galleryMode === "full_gallery" ? (car.images || []).filter(url => /^https?:\/\//i.test(url)).slice(0,10) : undefined)
    : verified ? patchPublishedListingCheck(actual.message, car.id, origin, verified, template) : null;
  if (!payload) return "retry";
  return completed(await editDiscordChannelMessage(env.DISCORD_BOT_TOKEN, target.channelId, target.messageId, payload));
}

export async function findPublishedListingEmbeds(env: any, guildId: string, channelId: string,
  listings: QueuedPublicListing[]): Promise<EmbedTarget[]> {
  const botId = env.DISCORD_APPLICATION_ID || env.DISCORD_CLIENT_ID;
  if (!botId || !env.DISCORD_BOT_TOKEN || !/^\d{17,22}$/.test(channelId) || !listings.length) return [];
  const response = await fetchDiscordWithRetry("https://discord.com/api/v10/channels/" + channelId + "/messages?limit=30",
    { headers: { Authorization: "Bot " + env.DISCORD_BOT_TOKEN } });
  if (!response.ok) {
    await response.body?.cancel();
    if (response.status === 429 || response.status >= 500) throw new Error("Discord listing recovery will retry.");
    return [];
  }
  const messages = await response.json() as any[];
  if (!Array.isArray(messages)) return [];
  const owned = messages.filter(message => message.author?.id === botId && /^\d{17,22}$/.test(message.id));
  return listings.flatMap(listing => {
    const matches = owned.filter(message => matchesPublishedListing(message, listing.id, listing.name, resolvePublicOrigin(env), listing.images));
    if (matches.length !== 1) return [];
    const timestamp = Date.parse(matches[0].timestamp);
    // The listing must already have been published at the point in time
    // being repaired. Never adopt a newer or ambiguously matched post.
    const verifiedAt = listing.soldOutAt ?? listing.verifiedAt;
    if (!Number.isFinite(timestamp) || timestamp >= verifiedAt) return [];
    return [{ guildId, channelId, listingId: listing.id, messageId: matches[0].id, timestamp }];
  });
}

type LegacyWidget = Omit<WidgetTarget, "template"> & { template?: WidgetTemplateConfig };
export async function readLegacyWidgetTargets(env: any): Promise<LegacyWidget[]> {
  const registry = await env.DISCORD_BOT?.get("widgets:registry", "json");
  if (!registry || typeof registry !== "object") return [];
  return Object.entries(registry).flatMap(([id, value]: [string, any]) =>
    value && [value.guildId, value.channelId, value.messageId].every(v => typeof v === "string" && /^\d{17,22}$/.test(v))
      ? [{ id, guildId: value.guildId, channelId: value.channelId, messageId: value.messageId,
        template: value.customTemplate }] : []);
}

export async function refreshLegacyWidgetStock(env: any, target: LegacyWidget, listings: QueuedPublicListing[],
  count: number, checkedAt: number, fallback?: WidgetTemplateConfig, soldOutFallback?: AnnouncementTemplate): Promise<EditResult> {
  const botId = env.DISCORD_APPLICATION_ID || env.DISCORD_CLIENT_ID;
  if (!botId || !env.DISCORD_BOT_TOKEN) return "skip";
  const actual = await fetchDiscordChannelMessage(env.DISCORD_BOT_TOKEN, target.channelId, target.messageId);
  if (!actual.ok) return completed(actual);
  if (actual.message?.author?.id !== botId) return "skip";
  const origin = resolvePublicOrigin(env);
  const template = target.template || fallback;
  const artwork = await widgetCompositeUrl(env, listings.map(listing => ({ id: listing.id, firstSeenAt: listing.detectedAt,
    isAvailable: !listing.soldOutAt, soldOutAt: listing.soldOutAt, payload: { images: listing.images } })), template ?? DEFAULT_WIDGET_TEMPLATE, origin);
  const payload = patchPublishedWidgetStock(actual.message, listings, origin, count, checkedAt,
    template, Date.now(), soldOutFallback, artwork);
  if (!payload) return "skip";
  const result = completed(await editDiscordChannelMessage(env.DISCORD_BOT_TOKEN, target.channelId, target.messageId, payload));
  if (result === "edited") console.info("Discord legacy widget stock applied", {
    checkedAt, activeCount: count,
    customSoldOutDot: payload.embeds[0].fields.some((field: { value: string }) => /^<a?:[a-z0-9_]+:\d+> (?:sold out|out of stock)/i.test(field.value)),
    inStockArtwork: count > 0 && Boolean(payload.embeds[0].image?.url),
    color: payload.embeds[0].color,
  });
  return result;
}

export async function refreshContinuityWidget(env: any, target: WidgetTarget, records: DiscordContinuity["records"],
  monitorStatus: Stamp, intervalMs: number): Promise<EditResult> {
  if (!env.DISCORD_BOT_TOKEN) return "skip";
  const portalOrigin = resolvePublicOrigin(env);
  const payload = buildWidgetPayload({
    records, featuredArtworkUrl: await widgetCompositeUrl(env, records, target.template, portalOrigin),
    monitorStatus, template: target.template, scheduledIntervalMs: intervalMs,
    portalOrigin, safeOrigin: portalOrigin.startsWith("https://") ? portalOrigin : undefined,
    catalogVersion: monitorStatus.checkedAt || 1, widgetUpdatedAt: Date.now(),
  });
  return completed(await editDiscordChannelMessage(env.DISCORD_BOT_TOKEN, target.channelId, target.messageId, {
    ...payload, allowed_mentions: suppressMentions,
  }));
}



import { getAllGuildIds, getAllWidgetDeployments, getCatalogSnapshot, getGuildConfig, getGuildSentMessages, getListingOverridesMap, getPresentationConfig, type ListingRecord } from "./kv";
import { editDiscordChannelMessage, resolvePublicOrigin, type CarListing } from "./scraper";
import { fetchDiscordChannelMessage } from "./discord";
import { NOTIFICATION_TOGGLE_ID } from "./notificationRoleClient";
import { buildCarDropPayload, buildWidgetPayload, resolveEffectiveWidgetTemplate, type AnnouncementTemplate, type BuildWidgetPayloadParams, type WidgetTemplateConfig } from "./shared/presentation";
import type { ReleaseReceipt } from "./releaseQueueClient";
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

export async function refreshContinuityEmbed(env: any, target: EmbedTarget, car: CarListing, template: AnnouncementTemplate,
  monitorStatus: Stamp, intervalMs: number, roleIds: string[], override?: VehicleMetadataOverride): Promise<EditResult> {
  if (!target.messageId || !env.DISCORD_BOT_TOKEN) return "skip";
  // Read the current bot message to keep its existing personal toggle, even
  // while the database and Discord role settings are temporarily unreadable.
  const actual = await fetchDiscordChannelMessage(env.DISCORD_BOT_TOKEN, target.channelId, target.messageId);
  if (!actual.ok) return completed(actual);
  if (!actual.message) return "retry";
  const botId = env.DISCORD_APPLICATION_ID || env.DISCORD_CLIENT_ID;
  if (botId && actual.message?.author?.id !== botId) return "skip";
  const notificationToggle = actual.message?.components?.some((row: any) =>
    row.components?.some((button: any) => button.custom_id === NOTIFICATION_TOGGLE_ID)) === true;
  const payload = buildCarDropPayload({
    car, template, monitorStatus, scheduledIntervalMs: intervalMs, roleIds, override,
    notificationToggle, isTest: false, isUpdate: true, portalOrigin: resolvePublicOrigin(env),
    fallbackStoreEmojiId: env.DISCORD_STORE_EMOJI_ID || "1571981507973746868",
  });
  return completed(await editDiscordChannelMessage(env.DISCORD_BOT_TOKEN, target.channelId, target.messageId, {
    ...payload, allowed_mentions: suppressMentions,
  }));
}

export async function refreshContinuityWidget(env: any, target: WidgetTarget, records: DiscordContinuity["records"],
  monitorStatus: Stamp, intervalMs: number): Promise<EditResult> {
  if (!env.DISCORD_BOT_TOKEN) return "skip";
  const portalOrigin = resolvePublicOrigin(env);
  const payload = buildWidgetPayload({
    records, monitorStatus, template: target.template, scheduledIntervalMs: intervalMs,
    portalOrigin, safeOrigin: portalOrigin.startsWith("https://") ? portalOrigin : undefined,
    catalogVersion: monitorStatus.checkedAt || 1, widgetUpdatedAt: Date.now(),
  });
  return completed(await editDiscordChannelMessage(env.DISCORD_BOT_TOKEN, target.channelId, target.messageId, {
    ...payload, allowed_mentions: suppressMentions,
  }));
}


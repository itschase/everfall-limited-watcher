import {
  ensureD1Schema,
  getD1Database,
  getMonitorStateValue,
  setMonitorStateValue,
} from "./d1";
import { fetchDiscordWithRetry } from "./discord";
import { readReleaseArtworkBatch } from "./releaseQueueClient";
import { readAutomaticWidgetSlot, readWidgetArtworkChoice } from "./widgetArtworkSource";
import { generateEventPreview } from "./eventImage";
import {
  getAllGuildIds,
  getAllWidgetDeployments,
  getGuildConfig,
  setWidgetDeployment,
  CatalogSnapshot,
} from "./kv";
import { normalizeCustomizations } from "./shared/customizations";
import { computeStableHash } from "./shared/presentation";
import { DEFAULT_PUBLIC_ORIGIN } from "./shared/appConfig";

export const STICKY_COOLDOWN_MS = 15 * 60_000;
type AutomationState = {
  eventId?: string;
  eventHash?: string;
  eventCoverHash?: string;
  eventEndsAt?: number;
  error?: string;
  checkedAt?: number;
  lastSuccessAt?: number;
  failures?: Record<string, string>;
  nextStickyAt?: number;
  pendingMoves?: Record<
    string,
    { messageId: string; payload: any; startedAt: number }
  >;
};

async function discord(
  env: any,
  path: string,
  method = "GET",
  body?: unknown,
): Promise<any> {
  const response = await fetchDiscordWithRetry(
    `https://discord.com/api/v10${path}`,
    {
      method,
      headers: {
        Authorization: `Bot ${env.DISCORD_BOT_TOKEN}`,
        "Content-Type": "application/json",
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    },
  );
  if (response.status === 404 && (method === "GET" || method === "DELETE"))
    return null;
  if (!response.ok)
    throw new Error(
      response.status === 403
        ? "Bot needs channel access, Pin Messages, or Create/Manage Events permission for the enabled customization."
        : `Discord automation returned HTTP ${response.status}.`,
    );
  return response.status === 204 ? {} : response.json();
}

export async function pinListingMessage(
  env: any,
  channelId: string,
  messageId: string,
): Promise<void> {
  await discord(
    env,
    `/channels/${channelId}/messages/pins/${messageId}`,
    "PUT",
  );
}

// A D1 lease serializes overlapping monitoring requests across Worker isolates.
export async function runServerAutomations(
  env: any,
  snapshot: CatalogSnapshot,
  target?: { guildId: string; task: "event" | "widget"; widgetId?: string },
  artworkListingId?: string,
): Promise<{ updated: number; failed: number } | undefined> {
  const artworkResult = { updated: 0, failed: 0 };
  const db = getD1Database(env);
  if (!db || !env.DISCORD_BOT_TOKEN) return;
  await ensureD1Schema(db);
  const leaseKey = "server-automation:lease";
  const owner = crypto.randomUUID();
  const now = Date.now();
  const lease = await db
    .prepare(
      `INSERT INTO monitor_state (key, updated_at, value_json) VALUES (?, ?, ?)
    ON CONFLICT(key) DO UPDATE SET updated_at = excluded.updated_at, value_json = excluded.value_json
    WHERE monitor_state.updated_at < ?`,
    )
    .bind(leaseKey, now, JSON.stringify(owner), now - 300_000)
    .run();
  if (!lease.meta.changes) {
    if (target || artworkListingId)
      throw new Error("Automation is already running. Wait briefly and retry.");
    return;
  }
  try {
    const guildIds = await getAllGuildIds(env);
    const widgets = artworkListingId ? [] : await getAllWidgetDeployments(env);
    const active = snapshot.records
      .filter((record) => record.isAvailable)
      .sort((a, b) => a.id.localeCompare(b.id));
    const batch = await readReleaseArtworkBatch(env);
    const covers = batch?.listings?.length ? batch.listings.slice(0,3) : active.slice(0,3).map(record => ({ id:record.id, images:record.payload?.images || [] }));
    if (artworkListingId && !covers.some(record => record.id === artworkListingId)) return artworkResult;
    const revisions = await Promise.all(covers.map(async ({ id }) => {
      const choice = await readWidgetArtworkChoice(env, id);
      return [id, choice?.revision ?? await readAutomaticWidgetSlot(env, id) ?? null];
    }));
    const coverHash = computeStableHash([covers, revisions]);
    const hash = computeStableHash(active.map(record => ({ id: record.id, name: record.payload?.name, url: record.payload?.url })));
    let preview: Promise<string | undefined> | undefined;
    for (const guildId of guildIds) {
      if (target && target.guildId !== guildId) continue;
      const renewed = await db
        .prepare(
          "UPDATE monitor_state SET updated_at = ? WHERE key = ? AND value_json = ?",
        )
        .bind(Date.now(), leaseKey, JSON.stringify(owner))
        .run();
      if (!renewed.meta.changes) return;
      const cfg = await getGuildConfig(env, guildId);
      const options = normalizeCustomizations(cfg?.customizations);
      if (!cfg?.customizations) continue;
      const key = `server-automation:${guildId}`;
      const state =
        (await getMonitorStateValue<AutomationState>(db, key)) || {};
      if (artworkListingId) {
        if (!state.eventId) continue;
        try {
          const path = `/guilds/${guildId}/scheduled-events/${state.eventId}`;
          const event = await discord(env, path);
          if (!event || ![1, 2].includes(event.status)) continue;
          preview ||= generateEventPreview(env, covers);
          const image = await preview;
          if (!image) throw new Error("Event artwork could not be rendered.");
          await discord(env, path, "PATCH", { image });
          await setMonitorStateValue(db, key, { ...state, eventCoverHash: coverHash });
          artworkResult.updated++;
        } catch { artworkResult.failed++; }
        continue;
      }
      const before = JSON.stringify(state);
      state.failures ||= {};
      try {
        if (
          target?.task !== "widget" &&
          (options.autoCreateEvent || (state.eventId && options.autoEndEvent))
        ) {
          const base = `/guilds/${guildId}/scheduled-events`;
          let event = state.eventId
            ? await discord(env, `${base}/${state.eventId}`)
            : null;
          if (event && (event.status === 3 || event.status === 4)) event = null;
          if (!event && state.eventId) {
            delete state.eventId;
            delete state.eventHash;
          }
          if (!active.length && event && options.autoEndEvent) {
            await discord(env, `${base}/${event.id}`, "PATCH", {
              status: event.status === 1 ? 4 : 3,
            });
            delete state.eventId;
            delete state.eventHash;
            delete state.eventEndsAt;
          } else if (active.length && options.autoCreateEvent) {
            const refreshEnd =
              !state.eventEndsAt || state.eventEndsAt - now < 12 * 3600_000;
            if (!event || state.eventHash !== hash || state.eventCoverHash !== coverHash || refreshEnd) {
              const endsAt = now + 7 * 86400_000;
              const description =
                active
                  .map(
                    (record) =>
                      `${record.payload?.name || record.id}: ${record.payload?.url || DEFAULT_PUBLIC_ORIGIN}`,
                  )
                  .join("\n")
                  .slice(0, 900) + "\nManaged by Everfall Limited Watcher.";
              const payload: Record<string, unknown> = {
                name: "Everfall Limited Watcher — Active Listings",
                description,
                scheduled_end_time: new Date(endsAt).toISOString(),
              };
              if (!event || state.eventCoverHash !== coverHash) {
                preview ||= generateEventPreview(env, covers);
                const image = await preview;
                if (image) payload.image = image;
              }
              if (!event) {
                // Recover an event after a lost create response before issuing another POST.
                const existing = await discord(env, base);
                event = existing?.find(
                  (candidate: any) =>
                    candidate.name === payload.name &&
                    candidate.description?.endsWith(
                      "Managed by Everfall Limited Watcher.",
                    ) &&
                    candidate.creator_id ===
                      (env.DISCORD_APPLICATION_ID || env.DISCORD_CLIENT_ID) &&
                    [1, 2].includes(candidate.status),
                );
                if (!event)
                  event = await discord(env, base, "POST", {
                    ...payload,
                    privacy_level: 2,
                    entity_type: 3,
                    channel_id: null,
                    entity_metadata: {
                      location:
                        "https://store.everfallcommunity.com/category/limited-cars",
                    },
                    scheduled_start_time: new Date(now + 60_000).toISOString(),
                  });
                if (!event?.id)
                  throw new Error("Discord did not return an event ID.");
                state.eventId = event.id;
                // Persist the ID before starting/updating it so retries reuse the event.
                await setMonitorStateValue(db, key, state);
              }
              await discord(env, `${base}/${event.id}`, "PATCH", {
                ...payload,
                ...(event.status === 1 ? { status: 2 } : {}),
              });
              state.eventHash = hash;
              if (payload.image || !batch) state.eventCoverHash = coverHash;
              state.eventEndsAt = endsAt;
            } else if (event.status === 1)
              await discord(env, `${base}/${event.id}`, "PATCH", { status: 2 });
          }
        }
        if (target?.task !== "widget") delete state.failures.event;
      } catch (error) {
        state.failures.event =
          error instanceof Error
            ? error.message
            : "Event synchronization failed.";
      }
      for (const widget of widgets.filter(
        (item) =>
          item.guildId === guildId &&
          target?.task !== "event" &&
          (!target?.widgetId || target.widgetId === item.id),
      )) {
        delete state.failures[`widget:${widget.id}`];
        try {
          const pending = state.pendingMoves?.[widget.id];
          if (options.pinWidget && !widget.automationPinned && !pending) {
            await pinListingMessage(env, widget.channelId, widget.messageId);
            widget.automationPinned = true;
            await setWidgetDeployment(env, widget);
          } else if (
            !options.pinWidget &&
            widget.automationPinned &&
            !pending
          ) {
            await discord(
              env,
              `/channels/${widget.channelId}/messages/pins/${widget.messageId}`,
              "DELETE",
            );
            widget.automationPinned = false;
            await setWidgetDeployment(env, widget);
          }
          if (
            !pending &&
            (!options.stickyWidget ||
              now - (widget.lastStickyAt || widget.deployedAt) <
                STICKY_COOLDOWN_MS)
          )
            continue;
          const recent = await discord(
            env,
            `/channels/${widget.channelId}/messages?limit=5`,
          );
          if (!Array.isArray(recent)) continue;
          // Pin-system messages do not cause sticky loops. Another tracked widget
          // in this channel is also ignored.
          const tracked = new Set(
            widgets
              .filter((item) => item.channelId === widget.channelId)
              .map((item) => item.messageId),
          );
          const newer = recent.some(
            (message) =>
              message.type !== 6 &&
              !tracked.has(message.id) &&
              BigInt(message.id) > BigInt(widget.messageId),
          );
          if (!newer && !pending) continue;
          const message =
            pending?.payload ||
            (await discord(
              env,
              `/channels/${widget.channelId}/messages/${widget.messageId}`,
            ));
          if (!message)
            throw new Error(
              "Sticky widget was deleted. Redeploy it from Widgets.",
            );
          const oldId = pending?.messageId || widget.messageId;
          if (!pending) {
            state.pendingMoves ||= {};
            state.pendingMoves[widget.id] = {
              messageId: oldId,
              startedAt: now,
              payload: {
                ...(message.flags & 32768
                  ? {}
                  : { content: message.content || "", embeds: message.embeds }),
                components: message.components,
                flags: (message.flags & 32768) | 4096,
              },
            };
            await setMonitorStateValue(db, key, state);
          }
          // Delete first: a failed deletion must never cause duplicate widgets.
          await discord(
            env,
            `/channels/${widget.channelId}/messages/${oldId}`,
            "DELETE",
          );
          const recovered = recent.find(
            (item) =>
              String(item.nonce) === oldId &&
              item.author?.id ===
                (env.DISCORD_APPLICATION_ID || env.DISCORD_CLIENT_ID),
          );
          const replacement =
            recovered ||
            (await discord(
              env,
              `/channels/${widget.channelId}/messages`,
              "POST",
              {
                ...(message.flags & 32768
                  ? {}
                  : { content: message.content || "", embeds: message.embeds }),
                components: message.components,
                flags: (message.flags & 32768) | 4096,
                allowed_mentions: { parse: [] },
                nonce: oldId,
                enforce_nonce: true,
              },
            ));
          if (!replacement?.id)
            throw new Error("Discord did not return a replacement widget ID.");
          await setWidgetDeployment(env, {
            ...widget,
            messageId: replacement.id,
            automationPinned: false,
            lastStickyAt: now,
          });
          widget.messageId = replacement.id;
          widget.lastStickyAt = now;
          widget.automationPinned = false;
          delete state.pendingMoves![widget.id];
          if (!Object.keys(state.pendingMoves!).length)
            delete state.pendingMoves;
          await setMonitorStateValue(db, key, state);
          if (options.pinWidget) {
            await pinListingMessage(env, widget.channelId, replacement.id);
            await setWidgetDeployment(env, {
              ...widget,
              messageId: replacement.id,
              automationPinned: true,
              lastStickyAt: now,
            });
          }
        } catch (error) {
          state.failures[`widget:${widget.id}`] =
            error instanceof Error
              ? error.message
              : "Widget customization failed.";
        }
      }
      // Removed widgets must not leave permanent errors or pending operations.
      for (const failure of Object.keys(state.failures)) {
        if (
          failure.startsWith("widget:") &&
          !widgets.some((w) => w.id === failure.slice(7))
        )
          delete state.failures[failure];
      }
      for (const id of Object.keys(state.pendingMoves || {})) {
        if (!widgets.some((w) => w.guildId === guildId && w.id === id))
          delete state.pendingMoves![id];
      }
      if (state.pendingMoves && !Object.keys(state.pendingMoves).length)
        delete state.pendingMoves;
      const errors = Object.values(state.failures);
      state.checkedAt = now;
      state.nextStickyAt = options.stickyWidget
        ? Math.min(
            ...widgets
              .filter((w) => w.guildId === guildId)
              .map((w) =>
                Math.max(
                  now,
                  (w.lastStickyAt || w.deployedAt) + STICKY_COOLDOWN_MS,
                ),
              ),
          )
        : undefined;
      if (!Number.isFinite(state.nextStickyAt)) delete state.nextStickyAt;
      if (errors.length) {
        state.error = errors.join(" ");
      } else {
        delete state.error;
        state.lastSuccessAt = now;
      }
      if (JSON.stringify(state) !== before)
        await setMonitorStateValue(db, key, state);
    }
    if (artworkListingId) return artworkResult;
  } finally {
    await db
      .prepare("DELETE FROM monitor_state WHERE key = ? AND value_json = ?")
      .bind(leaseKey, JSON.stringify(owner))
      .run();
  }
}

import { handleInteraction } from "./commands";
import {
  runCron,
  ingestVerifiedStoreScan,
  normalizeExternalStoreScan,
  fetchStoreScanForQueue,
  getArchivedListingImage,
  ensureHistoricalKnownListingsPreserved,
} from "./scraper";
import { renderLandingPage } from "./landing";
import { registerCommands } from "./register";
import {
  handleAuthUrl,
  handleAuthHandoff,
  handleLoginRedirect,
  handleOAuthCallback,
  handleSaveConfig,
  handleSaveGuildSettings,
  handleTestAlert,
  handleManualPull,
  verifySessionCookie,
  getSessionSecret,
  getCreatorProfile,
  getRequestOrigin,
  buildLogoutCookies,
} from "./admin";
import { handleApiRequest } from "./api";
import { EF_LOGO_BASE64 } from "./assets";
import { getListingHistory, getMonitorStatus } from "./kv";
import { getD1Database } from "./d1";
import { isSameOriginMutation } from "./shared/requestSecurity";
import { renderWidgetPhoto } from "./eventImage";
import { openVersionedWidgetArtwork, widgetHeroKey, widgetPhotoRenderKey } from "./widgetArtworkSource";
import { getListingCover } from "./listingCover";
import { databaseUnavailableReason } from "./databaseAvailability";
import { readReleaseQueueStatus, releaseQueueRequest, type StoreScan } from "./releaseQueueClient";
import { notificationRoleRequest } from "./notificationRoleClient";

async function acceptStoreScan(env: any, scan: StoreScan): Promise<Response> {
  try {
    const queued = await releaseQueueRequest<Record<string, unknown>>(env, "/scan", scan);
    return Response.json({ ok: true, mode: "release-queue", ...queued }, {
      status: 202, headers: { "Cache-Control": "no-store" },
    });
  } catch {
    return Response.json({ ok: false, error: "The store check could not be saved. Retry shortly." }, {
      status: 503, headers: { "Cache-Control": "no-store" },
    });
  }
}

function getLogoBinaryResponse(): Response {
  const b64Data = EF_LOGO_BASE64.replace(/^data:image\/webp;base64,/, "");
  const binaryString = atob(b64Data);
  const len = binaryString.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return new Response(bytes, {
    status: 200,
    headers: {
      "Content-Type": "image/webp",
      "Cache-Control": "public, max-age=86400",
    },
  });
}

function databaseUnavailableResponse(error: unknown, route: string): Response {
  const reason = databaseUnavailableReason(error);
  if (!reason) throw error;
  console.warn(reason === "quota" ? "Database daily limit reached" : "A dependency request ended before completion", { route });
  return Response.json({ error: "The archive database is temporarily unavailable." }, {
    status: 503,
    headers: { "Cache-Control": "private, no-store", Vary: "Cookie" },
  });
}

async function isAuthorizedMaintenanceRequest(request: Request, env: any): Promise<boolean> {
  const authHeader = request.headers.get("Authorization") || "";
  const headerSecret = request.headers.get("X-Cron-Secret") || "";
  const cronSecret = env.CRON_SECRET || env.MAINTENANCE_SECRET || "";
  if (cronSecret && (authHeader === `Bearer ${cronSecret}` || headerSecret === cronSecret)) {
    return true;
  }
  if (request.method !== "POST" || !isSameOriginMutation(request)) return false;
  const user = await verifySessionCookie(
    request.headers.get("Cookie"),
    getSessionSecret(env),
    env.DISCORD_PRIMARY_ADMINISTRATOR
  );
  return Boolean(user?.isAdmin);
}

export default {
  async fetch(request: Request, env: any, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    const origin = getRequestOrigin(request, env);

    const photo = url.pathname.match(/^\/media\/widget-photo(-v2)?\/(\d{1,20})\/(?:(slot)\/([0-9])\/)?([a-f0-9]{32,64})\.png$/);
    if (photo && (request.method === "GET" || request.method === "HEAD")) {
      const [,photoV2,id,slotMode,slotValue,revision] = photo;
      if (!slotMode && revision.length !== 64) return new Response("Not found", {status:404});
      const slot = slotMode ? Number(slotValue) : undefined;
      const bucket = env.MEDIA_BUCKET as R2Bucket | undefined;
      if (!bucket) return new Response("Not found", {status:404});
      const key = widgetPhotoRenderKey(id,revision,slot,photoV2 ? 2 : 1);
      const headers = {"Content-Type":"image/png","Cache-Control":"public, max-age=31536000, immutable","X-Content-Type-Options":"nosniff"};
      const hit = await bucket.get(key);
      if (hit) return new Response(request.method === "HEAD" ? null : hit.body,{headers});
      const original = slot === undefined ? await openVersionedWidgetArtwork(env,id,revision) : await bucket.get("media:" + id + ":" + slot);
      if (!original || original.size > 8_000_000 || (slot !== undefined && original.etag !== revision)) return new Response("Not found",{status:404});
      try {
        const cropped = Uint8Array.from(await renderWidgetPhoto(await original.arrayBuffer(), photoV2 ? 1.4 : 1.2)).buffer;
        // Delivery doesn’t depend on a successful cache write.
        ctx.waitUntil(bucket.put(key,cropped,{httpMetadata:{contentType:"image/png"},onlyIf:{etagDoesNotMatch:"*"}}).catch(() => null));
        return new Response(request.method === "HEAD" ? null : cropped,{headers});
      } catch { return new Response("Could not render widget artwork",{status:503,headers:{"Cache-Control":"no-store"}}); }
    }

    const widgetSelectionMatch = url.pathname.match(/^\/media\/widget-selection\/(\d{1,20})\/([a-f0-9]{64})$/);
    if (widgetSelectionMatch && (request.method === "GET" || request.method === "HEAD")) {
      const image = await openVersionedWidgetArtwork(env, widgetSelectionMatch[1], widgetSelectionMatch[2]);
      const type = image?.httpMetadata?.contentType?.toLowerCase();
      if (!image || !type || !["image/jpeg","image/jpg","image/png","image/webp"].includes(type)) return new Response("Not found", { status: 404 });
      return new Response(request.method === "HEAD" ? null : image.body, {headers:{
        "Content-Type": type, "Cache-Control": "public, max-age=31536000, immutable", "X-Content-Type-Options": "nosniff",
      }});
    }

    const widgetArtworkMatch = url.pathname.match(/^\/media\/widget-artwork\/([a-f0-9]{64})\.png$/);
    if (widgetArtworkMatch && (request.method === "GET" || request.method === "HEAD")) {
      const image = await env.MEDIA_BUCKET?.get(widgetHeroKey(widgetArtworkMatch[1]));
      if (!image) return new Response("Not found", { status: 404 });
      return new Response(request.method === "HEAD" ? null : image.body, { headers: {
        "Content-Type":"image/png","Cache-Control":"public, max-age=31536000, immutable","X-Content-Type-Options":"nosniff",
      } });
    }

    if (url.pathname === "/.well-known/discord") {
      return new Response("dh=d0600a94d4fa65192fc95f7b86f65fb91373ef4c", {
        status: 200,
        headers: {
          "Content-Type": "text/plain; charset=utf-8",
          "Cache-Control": "public, max-age=300",
        },
      });
    }

    if (
      url.pathname === "/favicon.ico" ||
      url.pathname === "/icon.webp" ||
      url.pathname === "/icon.png"
    ) {
      return getLogoBinaryResponse();
    }

    const coverMatch = url.pathname.match(/^\/media\/listings\/(\d{1,64})\/([0-9])\/cover\/\d{1,16}$/);
    if (coverMatch && request.method === "GET") {
      const cache = typeof caches !== "undefined" ? (caches as CacheStorage & { default?: Cache }).default : undefined;
      const cacheKey = new Request(url.origin + url.pathname);
      const cached = await cache?.match(cacheKey).catch(() => undefined);
      if (cached) {
        if (request.headers.get("If-None-Match") === cached.headers.get("ETag")) {
          await cached.body?.cancel();
          return new Response(null, { status: 304, headers: cached.headers });
        }
        return cached;
      }
      const cover = await getListingCover(env.MEDIA_BUCKET, coverMatch[1], Number(coverMatch[2]), request).catch(() =>
        new Response(null, { status: 302, headers: { Location: `/media/listings/${coverMatch[1]}/${coverMatch[2]}`, "Cache-Control": "no-store" } }),
      );
      if (cache && cover.status === 200) ctx.waitUntil(cache.put(cacheKey, cover.clone()).catch(() => undefined));
      return cover;
    }

    const mediaMatch = url.pathname.match(/^\/media\/listings\/(\d+)\/(\d+)$/);
    if (mediaMatch) {
      return getArchivedListingImage(env, mediaMatch[1], Number(mediaMatch[2]), request);
    }

    // 1. Discord Interactions Webhook Endpoint
    if (request.method === "POST" && url.pathname === "/interactions") {
      return handleInteraction(request, env, ctx, origin);
    }

    // 2. Protected Cron & Diagnostics Health Endpoints
    if (url.pathname === "/cron") {
      if (request.method !== "POST" && request.method !== "GET") {
        return new Response(JSON.stringify({ ok: false, error: "Method not allowed" }), {
          status: 405,
          headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
        });
      }
      if (!(await isAuthorizedMaintenanceRequest(request, env))) {
        return new Response(
          JSON.stringify({
            ok: false,
            error: "Unauthorized /cron trigger.",
            hint: "Send POST /cron with header X-Cron-Secret: <CRON_SECRET> or Authorization: Bearer <CRON_SECRET>.",
          }),
          {
            status: 401,
            headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
          }
        );
      }
      if (request.method === "POST") {
        const contentType = request.headers.get("Content-Type") || "";
        if (contentType.includes("application/json")) {
          let body;
          try {
            body = await request.json() as Parameters<typeof ingestVerifiedStoreScan>[2] & { verifiedStoreSync?: boolean };
          } catch {
            return new Response(JSON.stringify({ ok: false, error: "Invalid JSON sync payload." }), {
              status: 400,
              headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
            });
          }
          if (body?.verifiedStoreSync === true) {
            if (env.RELEASE_QUEUE) {
              const { observedAt, scanId } = body;
              const now = Date.now();
              if (observedAt !== undefined && (!Number.isSafeInteger(observedAt) || observedAt <= 0 || observedAt > now + 60_000)) {
                return Response.json({ ok: false, error: "Invalid store check time." }, { status: 400 });
              }
              return acceptStoreScan(env, {
                ...normalizeExternalStoreScan(body),
                observedAt: observedAt ?? now,
                id: typeof scanId === "string" && /^[a-f0-9-]{36}$/.test(scanId) ? scanId : crypto.randomUUID(),
              });
            }
            try {
              const syncResult = await ingestVerifiedStoreScan(env, origin, body);
              return Response.json({ ok: true, mode: "external-sync", ...syncResult }, { headers: { "Cache-Control": "no-store" } });
            } catch (error) {
              return databaseUnavailableResponse(error, url.pathname);
            }
          }
        }
      }
      if (env.RELEASE_QUEUE) {
        const queue = await readReleaseQueueStatus(env);
        if (!queue) return Response.json({ ok: false, error: "Store monitoring is temporarily unavailable." }, { status: 503 });
        if (queue.timing?.lastCheckedAt && Date.now() - queue.timing.lastCheckedAt < 60_000) {
          return Response.json({ ok: true, checked: 0, newDrops: 0, authoritative: queue.timing.authoritative });
        }
        return acceptStoreScan(env, {
          source: "cron-fetch",
          id: crypto.randomUUID(),
          result: await fetchStoreScanForQueue(queue.availableIds),
          observedAt: Date.now(),
        });
      }
      try {
        const result = await runCron(env, origin, "cron-fetch");
        return Response.json({ ok: true, ...result }, { headers: { "Cache-Control": "no-store" } });
      } catch (error) {
        return databaseUnavailableResponse(error, url.pathname);
      }
    }

    if (url.pathname === "/health") {
      const kvAvailable = Boolean(env.DISCORD_BOT);
      const d1Available = Boolean(getD1Database(env));
      const monitorStatus = d1Available ? await getMonitorStatus(env) : null;
      return new Response(
        JSON.stringify({
          ok: true,
          service: "Everfall Limited Watcher",
          kvAvailable,
          d1Available,
          botConfigured: Boolean(env.DISCORD_BOT_TOKEN),
          lastCheckedAt: monitorStatus?.checkedAt ?? null,
          lastSuccessAt: monitorStatus?.lastSuccessAt ?? null,
          authoritative: monitorStatus?.authoritative ?? null,
        }),
        {
          status: d1Available ? 200 : 503,
          headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
        }
      );
    }

    // 3. Protected Command Registration Endpoint
    if (url.pathname === "/register-commands") {
      if (!(await isAuthorizedMaintenanceRequest(request, env))) {
        return new Response("Unauthorized", { status: 401 });
      }
      return registerCommands(env);
    }

    // 4. OAuth2 Endpoints
    if (request.method === "GET" && url.pathname === "/api/auth/url") {
      return handleAuthUrl(request, env);
    }

    if (request.method === "POST" && url.pathname === "/api/auth/handoff") {
      return handleAuthHandoff(request, env);
    }

    // 5. Typed JSON REST APIs (must run before static asset / SPA fallback)
    if (url.pathname.startsWith("/api/")) {
      try {
        const apiRes = await handleApiRequest(request, env, url, ctx);
        if (apiRes) return apiRes;
      } catch (error) {
        return databaseUnavailableResponse(error, url.pathname);
      }
    }

    if (url.pathname === "/login") {
      return handleLoginRedirect(request, env);
    }

    if (url.pathname === "/auth/callback" || url.pathname === "/auth/callback/") {
      return handleOAuthCallback(request, env);
    }

    if (request.method === "POST" && url.pathname === "/admin/save-config") {
      return handleSaveConfig(request, env);
    }

    if (request.method === "POST" && url.pathname === "/dashboard/save-guild") {
      return handleSaveGuildSettings(request, env);
    }

    if (request.method === "POST" && url.pathname === "/admin/test-alert") {
      return handleTestAlert(request, env);
    }

    if (request.method === "POST" && url.pathname === "/admin/pull-current") {
      return handleManualPull(request, env);
    }

    if (url.pathname === "/logout") {
      const headers = new Headers({
        "Cache-Control": "no-store, no-cache, must-revalidate, private",
        Vary: "Cookie",
      });
      for (const cookie of buildLogoutCookies(request, env)) {
        headers.append("Set-Cookie", cookie);
      }
      if (request.method === "POST") {
        headers.set("Content-Type", "application/json; charset=utf-8");
        return new Response(JSON.stringify({ ok: true }), { status: 200, headers });
      }
      headers.set("Location", "/");
      return new Response(null, { status: 302, headers });
    }

    // 6. Serve React SPA & Vite Static Assets
    if (env.ASSETS && (request.method === "GET" || request.method === "HEAD")) {
      const assetResponse = await env.ASSETS.fetch(request);
      const contentType = assetResponse.headers.get("Content-Type") || "";
      if (contentType.includes("text/html")) {
        const headers = new Headers(assetResponse.headers);
        headers.set("Cache-Control", "no-store, no-cache, must-revalidate, private");
        headers.set("Vary", "Cookie");
        return new Response(assetResponse.body, {
          status: assetResponse.status,
          statusText: assetResponse.statusText,
          headers,
        });
      }
      return assetResponse;
    }

    // Fallback when static asset binding is absent
    await ensureHistoricalKnownListingsPreserved(env, origin);
    const appId = env.DISCORD_APPLICATION_ID || env.DISCORD_CLIENT_ID || "1571958001928245378";
    const currentUser = await verifySessionCookie(
      request.headers.get("Cookie"),
      getSessionSecret(env),
      env.DISCORD_PRIMARY_ADMINISTRATOR
    );
    const creatorProfile = await getCreatorProfile(env);
    const history = await getListingHistory(env);
    const displayListings = history.slice(0, 10).map((record) => ({
      ...record.payload,
      id: record.id,
      detectedAt: record.firstSeenAt,
      isAvailable: record.isAvailable,
    }));
    const monitorStatus = await getMonitorStatus(env);

    return renderLandingPage(appId, displayListings, currentUser, creatorProfile, monitorStatus);
  },

  async scheduled(_controller: any, env: any, _ctx: ExecutionContext): Promise<void> {
    if (env.NOTIFICATION_ROLES) _ctx.waitUntil(notificationRoleRequest(env, "rollout", "rollout").catch(() => console.warn("Notification role rollout will retry.")));
    if (env.RELEASE_QUEUE) {
      _ctx.waitUntil(releaseQueueRequest(env, "/ensure", {}).catch(() => console.warn("Could not wake the release queue.")));
      if (env.EF_BOT_BANNER_ENABLED === "true") _ctx.waitUntil(releaseQueueRequest(env, "/bot-banner/tick", {}).catch(() => console.warn("Could not wake bot banner processing.")));
    }
    const namespace = env.RICH_PRESENCE_GATEWAY;
    if (!namespace) {
      console.error("Rich Presence Durable Object binding is not configured.");
      return;
    }
    const stub = namespace.get(namespace.idFromName("everfall-bot-presence"));
    _ctx.waitUntil(stub.fetch("https://presence.internal/ensure", { method: "POST" })
      .then((response: Response) => response.body?.cancel())
      .catch(() => console.warn("Optional Discord activity sync will retry.")));
  },
};

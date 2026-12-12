import test from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { TooltipProvider } from "../../web/components/ui/tooltip";
import { renderToStaticMarkup } from "react-dom/server";
import { createMemoryHistory, createRootRoute, createRouter, RouterContextProvider } from "@tanstack/react-router";
import { buildGuildInstallUrl } from "../discordInstall";
import {
  CHECK_INTERVAL_LABEL,
  CHECK_INTERVAL_SHORT,
  STORE_MONITOR_INTERVAL_MINUTES,
  getStoreCheckIntervalMs,
} from "../appConfig";
import { createLocalD1 } from "../../localD1";
import { getPresentationConfig, savePresentationPages } from "../../kv";
import { createSessionToken } from "../../admin";
import { handleApiRequest } from "../../api";
import { DEFAULT_SITE_PAGES_CONFIG, normalizeSitePagesConfig } from "../presentation";
import { HomePageSections } from "../../web/features/homepage/HomePageSections";

test("saved homepage-only cadence overrides cannot disagree with the shared source", () => {
  const home = {
    ...DEFAULT_SITE_PAGES_CONFIG.home,
    showHero: false,
    showTelemetry: true,
    showListingsSection: false,
    showFeaturesSection: false,
    showSlashCommands: false,
    scheduledCheckMode: "custom" as const,
    scheduledCheckMinutes: STORE_MONITOR_INTERVAL_MINUTES + 8,
  };
  const normalized = normalizeSitePagesConfig({ ...DEFAULT_SITE_PAGES_CONFIG, home });
  assert.equal(normalized.home.scheduledCheckMode, "automatic");
  assert.equal(normalized.home.scheduledCheckMinutes, STORE_MONITOR_INTERVAL_MINUTES);
  // Exercise raw legacy props too: previews must not revive the old override.
  const html = renderToStaticMarkup(createElement(HomePageSections, {
    homePageCopy: home,
    previewMode: true,
  }));
  assert.ok(html.includes(CHECK_INTERVAL_SHORT));
  assert.ok(!html.includes(`Every ${home.scheduledCheckMinutes}m`));
});

test("saved built-in workflow cadence follows source without changing unrelated numbers or custom copy", () => {
  const legacy = "Automated runners inspect the Everfall Limited Cars category (every 7 minutes) and cross-verify package pages before updating state.";
  const delivery = "Your vehicle can take up to 21 minutes to arrive.";
  const custom = "Our custom team checks this page every 23 minutes.";
  const pages = normalizeSitePagesConfig({
    ...DEFAULT_SITE_PAGES_CONFIG,
    features: {
      ...DEFAULT_SITE_PAGES_CONFIG.features,
      workflowSteps: [
        { id: "feat-step-detect", title: "Detection", description: legacy, enabled: true, icon: "activity" },
        { id: "delivery", title: "Delivery", description: delivery, enabled: true, icon: "car-front" },
        { id: "custom", title: "Custom", description: custom, enabled: true, icon: "activity" },
      ],
    },
  });
  assert.ok(pages.features.workflowSteps![0].description.includes(CHECK_INTERVAL_LABEL.toLowerCase()));
  assert.equal(pages.features.workflowSteps![1].description, delivery);
  assert.equal(pages.features.workflowSteps![2].description, custom);
  assert.deepEqual(normalizeSitePagesConfig(pages), pages);
});

test("Shared cadence overrides the fallback, survives unrelated page saves, and reaches public APIs", async () => {
  const db = createLocalD1(":memory:");
  const env = { DB: db, DISCORD_CLIENT_SECRET: "fixture-secret", DISCORD_PRIMARY_ADMINISTRATOR: "owner" };
  try {
    const token = await createSessionToken("owner", "Owner", "", env.DISCORD_CLIENT_SECRET);
    const send = (minutes: unknown, authenticated = true) => {
      const request = new Request("https://example.test/api/admin/presentation", { method: "PUT", headers: { "Content-Type": "application/json", ...(authenticated ? { Cookie: `everfall_session=${token}` } : {}) }, body: JSON.stringify({ pages: { site: { ...DEFAULT_SITE_PAGES_CONFIG.site, storeCheckIntervalMinutes: minutes } } }) });
      return handleApiRequest(request, env, new URL(request.url));
    };
    assert.equal((await send(7, false))?.status, 401);
    for (const value of [0, 1441, 2.5, "7", null]) assert.equal((await send(value))?.status, 400);
    assert.equal((await send(7))?.status, 200);
    await savePresentationPages(env, { about: { ...DEFAULT_SITE_PAGES_CONFIG.about, heading: "Still independent" } });
    const pages = (await getPresentationConfig(env)).pages!;
    assert.equal(pages.site.storeCheckIntervalMinutes, 7);
    assert.equal(pages.home.scheduledCheckMinutes, 7);
    assert.equal(getStoreCheckIntervalMs(pages.site), 420_000);
    assert.deepEqual(normalizeSitePagesConfig(pages), pages);
    const request = new Request("https://example.test/api/public/status");
    const response = await handleApiRequest(request, env, new URL(request.url));
    assert.equal((await response!.json() as { scheduledIntervalMs: number }).scheduledIntervalMs, 420_000);
    const html = renderToStaticMarkup(createElement(HomePageSections, { homePageCopy: pages.home, scheduledIntervalMs: 420_000, previewMode: true }));
    assert.ok(html.includes("Every 7m"));
  } finally { db.close(); }
});

test("the home hero installs the bot even with an old community URL saved as its primary link", async () => {
  const joinUrl = "https://discord.gg/example-community";
  const installUrl = buildGuildInstallUrl("123456789012345678");
  const homePageCopy = {
    ...DEFAULT_SITE_PAGES_CONFIG.home,
    primaryCtaUrl: joinUrl,
    showCommunity: true,
    showHero: true,
    sectionOrder: ["hero", "community"] as NonNullable<typeof DEFAULT_SITE_PAGES_CONFIG.home.sectionOrder>,
  };
  const router = createRouter({ routeTree: createRootRoute(), history: createMemoryHistory({ initialEntries: ["/"] }) });
  await router.load();
  const render = (communityJoinUrl?: string, communityCtaUrl?: string) => renderToStaticMarkup(createElement(
    RouterContextProvider, { router, children: createElement(HomePageSections, { homePageCopy: { ...homePageCopy, communityCtaUrl }, botInstallUrl: installUrl, communityJoinUrl }) }
  ));
  const generated = "https://discord.gg/generated-invite";
  const shortUrl = "https://dsc.gg/eflimited";
  const anchors = [...render(generated, shortUrl).matchAll(/<a\b[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g)];
  const install = anchors.find(link => /Add to Discord/.test(link[2]));
  const join = anchors.find(link => /Join (?:the )?Discord/i.test(link[2]));
  assert.equal(install?.[1].replaceAll("&amp;", "&"), installUrl);
  assert.equal(join?.[1], shortUrl);
  assert.ok(!render(generated, joinUrl).includes(generated));
  assert.ok(render().includes(joinUrl), "legacy published invite remains editable and usable");
  assert.ok(render(generated, "").includes(generated), "clearing the override uses the generated link");
  assert.ok(!render(undefined, "").includes(joinUrl), "clearing does not revive the legacy URL");
});

test("homepage renders only the three newest vehicle cards and links to the full history", async () => {
  const root = createRootRoute();
  const router = createRouter({ routeTree: root, history: createMemoryHistory({ initialEntries: ["/"] }) });
  await router.load();
  const listings = [3, 1, 5, 2, 4].map(n => ({
    id: String(n), name: "Vehicle fixture " + n, description: "Store description.", images: [],
    url: "https://store.everfallcommunity.com/package/" + n, isAvailable: n % 2 === 0,
    detectedAt: n, lastVerifiedAt: n, soldOutAt: null, lastHttpStatus: 200, readiness: "ready" as const,
  }));
  const homePageCopy = { ...DEFAULT_SITE_PAGES_CONFIG.home, sectionOrder: ["listings" as const] };
  const client = new QueryClient();
  const html = renderToStaticMarkup(createElement(RouterContextProvider, {
    router, children: createElement(QueryClientProvider, { client, children: createElement(TooltipProvider, { children: createElement(HomePageSections, { homePageCopy, listings, isAuthenticated: true }) }) }),
  }));
  client.clear();
  for (const n of [5, 4, 3]) assert.equal((html.match(new RegExp(">Vehicle fixture " + n + "<","g")) || []).length, 1);
  assert.doesNotMatch(html, /Vehicle fixture [12]|Load More|Open Full Drop History|role="tablist"|role="tab"/);
  assert.match(html, /href="\/history"[^>]*>[\s\S]*?View All Vehicles/);
});

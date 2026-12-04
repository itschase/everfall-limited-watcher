import test from "node:test";
import assert from "node:assert/strict";
import { createMemoryR2 } from "../../localR2";
import { buildDiscordTemplateSavePayload, createDefaultPresentationConfig, normalizeHeroAppearance, DEFAULT_HERO_APPEARANCE } from "../presentation";
import { ensureSiteState, saveSiteDraft, publishSite, readPublishedSite, readSiteState, SITE_STATE_KEY, SiteEditorError } from "../../publicSitePublication";
import { createLocalD1 } from "../../localD1";
import { createSessionToken } from "../../admin";
import { handleApiRequest } from "../../api";
import { DEFAULT_WEBSITE_LINKS, normalizeWebsiteLinks, visibleWebsiteLinks } from "../website";
import { orderedPageSections } from "../pageSections";
import { websitePublicationErrors } from "../websiteValidation";
import { getPresentationConfig, savePresentationPages } from "../../kv";
import { syncPublishedSiteTemplates } from "../../publicSitePublication";
import { retainPublishedSite } from "../../web/lib/publishedSiteCache";

function storage() {
  const store = new Map<string, { value: ArrayBuffer; metadata: any }>();
  const kv = {
    async getWithMetadata(key: string) { const saved = store.get(key); return { value: saved?.value.slice(0) ?? null, metadata: saved?.metadata ?? null }; },
    async put(key: string, value: ArrayBuffer, options: any) { store.set(key, { value: value.slice(0), metadata: options?.metadata }); },
    async delete(key: string) { store.delete(key); },
  } as unknown as KVNamespace;
  return { bucket: createMemoryR2(kv), store };
}

test("drafts remain private, blank and hidden content survives, and publish/rollback use verified revisions", async () => {
  const { bucket } = storage(); const env = { MEDIA_BUCKET: bucket };
  const initial = createDefaultPresentationConfig(); initial.pages!.home.sectionTitle = "Owner-approved title";
  const first = await ensureSiteState(env, async () => initial);
  const original = first.state.active.id;
  const home = { ...first.state.draft.pages.home, sectionTitle: "Private draft", sectionSubtitle: "", showFeaturesSection: false };
  const draft = await saveSiteDraft(env, first.state.revision, { pages: { home } });
  assert.equal((await readPublishedSite(env))?.pages.home.sectionTitle, "Owner-approved title");
  const published = await publishSite(env, draft.revision);
  assert.equal(published.published.pages.home.sectionTitle, "Private draft");
  assert.equal(published.published.pages.home.sectionSubtitle, "");
  assert.equal(published.published.pages.home.showFeaturesSection, false);
  assert.equal(published.history.length, 2);
  const restored = await publishSite(env, published.revision, original);
  assert.equal(restored.published.pages.home.sectionTitle, "Owner-approved title");
  assert.ok(restored.published.version > published.published.version);
});

test("hero colors and motion persist through publishing without rewriting older verified revisions", async () => {
  const { bucket } = storage();
  const env = { MEDIA_BUCKET: bucket };
  const { state } = await ensureSiteState(env, async () => createDefaultPresentationConfig());
  const legacy = await readPublishedSite(env);
  assert.ok(legacy);
  assert.equal(legacy.hero.appearance, undefined);
  assert.deepEqual(normalizeHeroAppearance(legacy.hero.appearance), DEFAULT_HERO_APPEARANCE);
  const hero = {
    ...state.draft.hero,
    animationStyle: "none" as const,
    delayMs: 0,
    appearance: {
      gradientStart: "#45A387",
      gradientEnd: "url(https://example.test/unsafe)",
      gradientAngle: 900,
      backgroundMotion: "drift" as const,
      textWeight: "semibold" as const,
      highlightColor: "#f1eaf6",
    },
  };
  const saved = await saveSiteDraft(env, state.revision, { hero });
  const expected = {
    gradientStart: "#45a387",
    gradientEnd: DEFAULT_HERO_APPEARANCE.gradientEnd,
    gradientAngle: 360,
    backgroundMotion: "drift",
    textWeight: "semibold",
    highlightColor: "#f1eaf6",
  };
  assert.deepEqual(saved.draft.hero.appearance, expected);
  assert.equal((await readPublishedSite(env))?.hero.appearance, undefined);
  const published = await publishSite(env, saved.revision);
  const reloaded = await readPublishedSite(env);
  assert.deepEqual(reloaded?.hero.appearance, expected);
  assert.equal(reloaded?.hero.animationStyle, "none");
  assert.equal(reloaded?.hero.delayMs, 0);
  await publishSite(env, published.revision, state.active.id);
  assert.deepEqual((await readPublishedSite(env))?.hero, legacy.hero);
});

test("simultaneous saves cannot overwrite another editor and stale publication cannot activate", async () => {
  const { bucket } = storage(); const env = { MEDIA_BUCKET: bucket };
  const { state } = await ensureSiteState(env, async () => createDefaultPresentationConfig());
  const results = await Promise.allSettled(["First", "Second"].map(title => saveSiteDraft(env, state.revision, { pages: { home: { ...state.draft.pages.home, sectionTitle: title } } })));
  assert.equal(results.filter(result => result.status === "fulfilled").length, 1);
  assert.equal(results.filter(result => result.status === "rejected").length, 1);
  await assert.rejects(() => publishSite(env, state.revision), SiteEditorError);
  assert.equal((await readPublishedSite(env))?.pages.home.sectionTitle, state.published.pages.home.sectionTitle);
});

test("failed activation preserves the publication; ambiguous committed writes are reconciled", async () => {
  const { bucket } = storage(); const env = { MEDIA_BUCKET: bucket };
  const { state } = await ensureSiteState(env, async () => createDefaultPresentationConfig());
  const draft = await saveSiteDraft(env, state.revision, { pages: { home: { ...state.draft.pages.home, sectionTitle: "Ready" } } });
  const originalPut = bucket.put.bind(bucket);
  bucket.put = async (key, value, options) => { if (key === SITE_STATE_KEY) throw new Error("offline"); return originalPut(key, value, options); };
  await assert.rejects(() => publishSite(env, draft.revision), /could not be confirmed/);
  assert.equal((await readPublishedSite(env))?.version, state.published.version);
  bucket.put = async (key, value, options) => { const result = await originalPut(key, value, options); if (key === SITE_STATE_KEY) throw new Error("response lost"); return result; };
  const published = await publishSite(env, draft.revision);
  assert.equal(published.published.pages.home.sectionTitle, "Ready");
});

test("corrupt published content is rejected and a failed bootstrap cannot approve factory defaults", async () => {
  const { bucket } = storage(); const env = { MEDIA_BUCKET: bucket };
  await assert.rejects(() => ensureSiteState(env, async () => { throw new Error("D1 exhausted"); }), /D1 exhausted/);
  assert.equal(await bucket.get(SITE_STATE_KEY), null);
  const { state } = await ensureSiteState(env, async () => createDefaultPresentationConfig());
  state.published.pages.home.sectionTitle = "Corrupted";
  await bucket.put(SITE_STATE_KEY, JSON.stringify(state));
  await assert.rejects(() => readSiteState(env), /could not be verified/);
});

test("cold public reads use saved publication without touching D1 or exposing private drafts", async () => {
  const { bucket } = storage(); const env = { MEDIA_BUCKET: bucket, DB: { prepare() { throw new Error("D1 must not be read"); } } };
  const { state } = await ensureSiteState(env, async () => createDefaultPresentationConfig());
  await saveSiteDraft(env, state.revision, { pages: { home: { ...state.draft.pages.home, sectionTitle: "SECRET_UNPUBLISHED_DRAFT" } } });
  const url = new URL("https://example.test/api/public/presentation");
  const response = await handleApiRequest(new Request(url), env, url);
  assert.equal(response?.status, 200);
  const text = await response!.text();
  assert.ok(!text.includes("SECRET_UNPUBLISHED_DRAFT"));
  assert.equal(JSON.parse(text).source, "published");
  assert.ok(!Object.hasOwn(JSON.parse(text), "draft"));
});

test("packaged approved copy remains available when D1 and publication storage fail", async () => {
  const url = new URL("https://example.test/api/public/presentation");
  const response = await handleApiRequest(new Request(url), { DB: { prepare() { throw new Error("unavailable"); } }, MEDIA_BUCKET: { get() { throw new Error("unavailable"); } } }, url);
  const body = await response!.json() as any;
  assert.equal(body.source, "packaged"); assert.equal(body.pages.home.sectionTitle, "Recent Release");
});

test("admin draft and publication API enforce authorization, keep writes private and never call Discord", async () => {
  const { bucket } = storage(); const db = createLocalD1(":memory:");
  const secret = "fixture-editor-secret";
  const env = { DB: db, MEDIA_BUCKET: bucket, DISCORD_CLIENT_SECRET: secret, DISCORD_PRIMARY_ADMINISTRATOR: "123456789012345678" };
  const token = await createSessionToken(env.DISCORD_PRIMARY_ADMINISTRATOR, "Owner", "", secret);
  const oldFetch = globalThis.fetch; globalThis.fetch = (async () => { throw new Error("No external calls allowed"); }) as typeof fetch;
  const send = (method: string, body?: unknown, cookie = true, origin = "https://example.test") => {
    const url = new URL("https://example.test/api/admin/pages-editor");
    return handleApiRequest(new Request(url, { method, headers: { "Content-Type": "application/json", Origin: origin, ...(cookie ? { Cookie: `everfall_session=${token}` } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) }), env, url);
  };
  try {
    assert.equal((await send("GET", undefined, false))?.status, 401);
    const first = await (await send("GET"))!.json() as any;
    const draftBody = { expectedRevision: first.publication.revision, pages: { home: { ...first.bundle.pages.home, sectionTitle: "Only after publishing" } } };
    assert.equal((await send("PUT", draftBody, true, "https://unrelated.test"))?.status, 403);
    const saved = await (await send("PUT", draftBody))!.json() as any;
    assert.notEqual((await getPresentationConfig(env)).pages!.home.sectionTitle, "Only after publishing");
    assert.notEqual((await readPublishedSite(env))?.pages.home.sectionTitle, "Only after publishing");
    assert.equal((await send("PUT", draftBody))?.status, 409);
    const result = await send("POST", { action: "publish", expectedRevision: saved.publication.revision });
    assert.equal(result?.status, 200);
    assert.equal((await getPresentationConfig(env)).pages!.home.sectionTitle, "Only after publishing");
    assert.equal((await readPublishedSite(env))?.pages.home.sectionTitle, "Only after publishing");
    const summaryUrl = new URL("https://example.test/api/admin/pages-editor?summary=1");
    const summary = await (await handleApiRequest(new Request(summaryUrl, { headers: { Cookie: `everfall_session=${token}` } }), env, summaryUrl))!.json() as any;
    assert.equal(summary.bundle, undefined);
  } finally { globalThis.fetch = oldFetch; db.close(); }
});

test("navigation scopes, legal footer links and logout remain safe; modules can appear among built-ins", () => {
  const links = normalizeWebsiteLinks([{ ...DEFAULT_WEBSITE_LINKS[0], url: "/admin/pages", audience: "everyone" }]);
  assert.equal(visibleWebsiteLinks(links, "header", null).length, 0);
  assert.ok(visibleWebsiteLinks(links, "header", { isAdmin: true }).length);
  assert.equal(visibleWebsiteLinks(links, "footer", null).length, 2);
  assert.ok(visibleWebsiteLinks(links, "account", {}).some(item => item.action === "logout"));
  assert.deepEqual(normalizeWebsiteLinks(links), links);
  const section = { id: "middle", after: "hero" } as any;
  assert.deepEqual(orderedPageSections(["hero", "listings"], [section]), ["hero", "extra:middle", "listings"]);
  const pages = createDefaultPresentationConfig().pages!;
  pages.site.monitoring.copy.title = "Unsupported {secret_token}";
  assert.ok(websitePublicationErrors(pages).some(error => error.includes("secret_token")));
});

test("template saves update public previews without leaking a draft, and old template saves cannot win", async () => {
  const { bucket } = storage(); const env = { MEDIA_BUCKET: bucket };
  const bundle = createDefaultPresentationConfig();
  const { state } = await ensureSiteState(env, async () => bundle);
  await saveSiteDraft(env, state.revision, { pages: { home: { ...state.draft.pages.home, sectionTitle: "Still private" } } });
  const changed = { ...bundle, version: bundle.version + 3, announcements: { ...bundle.announcements, inStock: { ...bundle.announcements.inStock, titlePrefix: "New template" } } };
  await syncPublishedSiteTemplates(env, changed);
  assert.equal((await readPublishedSite(env))?.announcements.inStock.titlePrefix, "New template");
  assert.notEqual((await readPublishedSite(env))?.pages.home.sectionTitle, "Still private");
  assert.equal((await readSiteState(env))?.state.draft.pages.home.sectionTitle, "Still private");
  await syncPublishedSiteTemplates(env, { ...bundle, version: bundle.version + 2 });
  assert.equal((await readPublishedSite(env))?.announcements.inStock.titlePrefix, "New template");
});

test("Embed Manager saves announcements and widget templates while a Pages draft is active", async () => {
  const { bucket } = storage();
  const db = createLocalD1(":memory:");
  const secret = "fixture-embed-secret";
  const env = { DB: db, MEDIA_BUCKET: bucket, DISCORD_CLIENT_SECRET: secret, DISCORD_PRIMARY_ADMINISTRATOR: "123456789012345678" };
  const token = await createSessionToken(env.DISCORD_PRIMARY_ADMINISTRATOR, "Owner", "", secret);
  const url = new URL("https://example.test/api/admin/presentation");
  const save = (body: unknown) => handleApiRequest(new Request(url, {
    method: "PUT",
    headers: { "Content-Type": "application/json", Origin: url.origin, Cookie: `everfall_session=${token}` },
    body: JSON.stringify(body),
  }), env, url);
  try {
    const bundle = await getPresentationConfig(env);
    const { state } = await ensureSiteState(env, async () => bundle);
    const activePages = structuredClone(state.published.pages);
    const activeHero = structuredClone(state.published.hero);
    const draftPages = structuredClone(state.draft.pages);
    draftPages.home.sectionTitle = "Private website draft";
    const draftHero = { ...state.draft.hero, durationMs: 900 };
    await saveSiteDraft(env, state.revision, { pages: draftPages, hero: draftHero });
    const beforeSave = await readSiteState(env);

    const edited = structuredClone(bundle);
    edited.announcements.soldOut.titlePrefix = "Sold out template edited in Embed Manager";
    edited.announcements.inStock.titlePrefix = "In stock template edited in Embed Manager";
    edited.widgetDefault.title = "Updated widget";
    edited.widgetTemplates = [{ ...edited.widgetDefault, id: "custom-test", name: "Custom", title: "Custom widget" }];
    assert.equal((await save(edited))?.status, 409, "the Pages guard must still reject the old mixed request");
    const payload = buildDiscordTemplateSavePayload(edited, false);
    assert.deepEqual(Object.keys(payload).sort(), ["announcements", "recentEmojis", "refreshWidgets", "widgetDefault", "widgetTemplates"]);
    assert.equal(buildDiscordTemplateSavePayload(edited, true).refreshWidgets, true);
    const result = await save(payload);
    assert.equal(result?.status, 200);
    assert.equal((await result!.json() as { widgetRefresh: unknown }).widgetRefresh, null);

    const saved = await getPresentationConfig(env);
    assert.equal(saved.announcements.soldOut.titlePrefix, edited.announcements.soldOut.titlePrefix);
    assert.equal(saved.announcements.inStock.titlePrefix, edited.announcements.inStock.titlePrefix);
    assert.equal(saved.widgetDefault.title, edited.widgetDefault.title);
    assert.equal(saved.widgetTemplates[0]?.title, edited.widgetTemplates[0].title);
    const publicSite = await readPublishedSite(env);
    assert.equal(publicSite?.announcements.soldOut.titlePrefix, edited.announcements.soldOut.titlePrefix);
    assert.deepEqual(publicSite?.pages, activePages);
    assert.deepEqual(publicSite?.hero, activeHero);
    assert.deepEqual((await readSiteState(env))?.state.draft, beforeSave?.state.draft);
  } finally {
    db.close();
  }
});

test("an already loaded publication is retained when an older packaged response arrives", () => {
  const current = { ...createDefaultPresentationConfig(), version: 200, source: "published" };
  assert.equal(retainPublishedSite(current, { ...current, version: 180, source: "packaged" }), current);
  assert.equal(retainPublishedSite(current, { ...current, version: 200, source: "packaged" }), current);
  const newer = { ...current, version: 201 };
  assert.equal(retainPublishedSite(current, newer), newer);
});

test("incomplete legal drafts persist privately but cannot publish, and invalid links are rejected without truncation", async () => {
  const { bucket } = storage(); const env = { MEDIA_BUCKET: bucket };
  const { state } = await ensureSiteState(env, async () => createDefaultPresentationConfig());
  const pages = structuredClone(state.draft.pages);
  pages.privacy.sections[0].body = "";
  const draft = await saveSiteDraft(env, state.revision, { pages });
  assert.equal(draft.draft.pages.privacy.sections[0].body, "");
  await assert.rejects(() => publishSite(env, draft.revision), /visible clauses/);
  const badSite = { ...draft.draft.pages.site, navigation: [{ ...DEFAULT_WEBSITE_LINKS[0], url: "javascript:alert(1)" }] };
  await assert.rejects(() => saveSiteDraft(env, draft.revision, { pages: { site: badSite } }), /HTTPS/);
  assert.equal((await readSiteState(env))?.state.revision, draft.revision);
});

test("a delayed older publication cannot revert service settings synchronized by a newer publication", async () => {
  const db = createLocalD1(":memory:"); const env = { DB: db };
  try {
    const current = await getPresentationConfig(env);
    await savePresentationPages(env, { site: { ...current.pages!.site, storeCheckIntervalMinutes: 7 } }, undefined, 300);
    await savePresentationPages(env, { site: { ...current.pages!.site, storeCheckIntervalMinutes: 40 } }, undefined, 200);
    assert.equal((await getPresentationConfig(env)).pages!.site.storeCheckIntervalMinutes, 7);
    await savePresentationPages(env, { site: { ...current.pages!.site, storeCheckIntervalMinutes: 12 } }, undefined, 400);
    assert.equal((await getPresentationConfig(env)).pages!.site.storeCheckIntervalMinutes, 12);
  } finally { db.close(); }
});

test("homepage community invites publish separately and can be reset to the generated invite", async () => {
  const { bucket } = storage();
  const env = { MEDIA_BUCKET: bucket };
  const original = createDefaultPresentationConfig();
  delete original.pages!.home.communityCtaUrl; // Shape of a revision published before the dedicated field.
  original.pages!.home.primaryCtaUrl = "https://discord.gg/previous-community";
  const first = await ensureSiteState(env, async () => original);
  const home = first.state.draft.pages.home;
  assert.equal(home.communityCtaUrl, "https://discord.gg/previous-community");
  await assert.rejects(saveSiteDraft(env, first.state.revision, { pages: { home: {
    ...home, communityCtaUrl: "not-a-url",
  } } }), /valid HTTPS URL/);
  const update = "https://dsc.gg/eflimited";
  const draft = await saveSiteDraft(env, first.state.revision, { pages: { home: { ...home, communityCtaUrl: update } } });
  assert.equal((await readPublishedSite(env))?.pages.home.communityCtaUrl, "https://discord.gg/previous-community");
  const published = await publishSite(env, draft.revision);
  assert.equal((await readPublishedSite(env))?.pages.home.communityCtaUrl, update);
  assert.deepEqual(websitePublicationErrors({
    ...published.published.pages, home: { ...home, communityCtaUrl: "https://links.example.test/community?from=home" },
  }), []);
  const cleared = await saveSiteDraft(env, published.revision, { pages: { home: { ...home, communityCtaUrl: "" } } });
  const restored = await publishSite(env, cleared.revision);
  assert.equal(restored.published.pages.home.communityCtaUrl, "");
});

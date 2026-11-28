import test from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { DEFAULT_SITE_PAGES_CONFIG, normalizeSitePagesConfig } from "../presentation";
import { LEGACY_LEGAL_CONTENT } from "../legacyLegalContent";
import { DEFAULT_LEGAL_CONTENT, LEGAL_BODY_LIMIT, legalContentErrors } from "../legalContent";
import { LegalPageSections } from "../../web/features/legal/LegalPageSections";
import { createLocalD1 } from "../../localD1";
import { createSessionToken } from "../../admin";
import { handleApiRequest } from "../../api";
import { getPresentationConfig, savePresentationPages } from "../../kv";

test("legal migration upgrades exact built-ins and preserves customized documents idempotently", () => {
  const upgraded = normalizeSitePagesConfig({ privacy: LEGACY_LEGAL_CONTENT.privacy, terms: LEGACY_LEGAL_CONTENT.terms });
  assert.deepEqual(upgraded.privacy.sections, DEFAULT_LEGAL_CONTENT.privacy.sections);
  assert.equal(upgraded.privacy.operatorName, "Chase");
  assert.equal(upgraded.privacy.operatorCountry, "United States");
  assert.equal(upgraded.privacy.sections.some(section => section.locked), false);
  const custom = { ...LEGACY_LEGAL_CONTENT.privacy, operatorName: "Owner alias", contactEmail: "custom@example.test", sections: [{ ...LEGACY_LEGAL_CONTENT.privacy.sections[0], body: "Owner-authored privacy terms", heading: "Custom heading" }] };
  const migrated = normalizeSitePagesConfig({ privacy: custom });
  assert.equal(migrated.privacy.sections[0].body, custom.sections[0].body);
  assert.equal(migrated.privacy.operatorName, "Owner alias");
  assert.equal(migrated.privacy.contactEmail, "custom@example.test");
  assert.ok(migrated.privacy.sections.some(section => section.id === "current-priv-6"));
  assert.deepEqual(normalizeSitePagesConfig(migrated), migrated);
});

test("blank editorial text, hidden sections, and formerly required clause edits survive normalization", () => {
  const source = structuredClone(DEFAULT_SITE_PAGES_CONFIG);
  source.privacy.sections[0].heading = "Our revised policy";
  source.privacy.sections[0].body = "Our revised data practices";
  source.privacy.sections[1].enabled = false;
  source.home.sectionSubtitle = "";
  source.features.sectionText = { ...source.features.sectionText, "features-text-14": "" };
  source.site.footerText = "";
  const normalized = normalizeSitePagesConfig(source);
  assert.equal(normalized.privacy.sections[0].body, "Our revised data practices");
  assert.equal(normalized.privacy.sections[1].enabled, false);
  assert.equal(normalized.home.sectionSubtitle, "");
  assert.equal(normalized.features.sectionText?.["features-text-14"], "");
  assert.equal(normalized.site.footerText, "");
});

test("legal preview renders every visible saved clause without restoring hardcoded prose or noreply mailto", () => {
  const config = structuredClone(DEFAULT_SITE_PAGES_CONFIG.privacy);
  config.sections = [{ id: "priv-1", heading: "Edited heading", body: "Only this saved clause is visible.", enabled: true }, { id: "hidden", heading: "Hidden heading", body: "Hidden clause", enabled: false }];
  const html = renderToStaticMarkup(createElement(LegalPageSections, { kind: "privacy", config, previewMode: true }));
  assert.match(html, /Only this saved clause is visible/);
  assert.doesNotMatch(html, /Hidden clause|Discord Bot Presence|Workspace appearance preferences|mailto:.*users\.noreply/);
  assert.match(html, /United States/);
  assert.match(html, /https:\/\/github.com\/itschase/);
});

test("publication validation rejects malformed, empty, hidden, oversized and unreachable-contact policies", () => {
  assert.deepEqual(legalContentErrors({ privacy: DEFAULT_LEGAL_CONTENT.privacy, terms: DEFAULT_LEGAL_CONTENT.terms }), []);
  for (const patch of [null, { sections: null }, { sections: [null] }, { heading: 14 }, { sections: [] }, { showSections: false }, { contactUrl: "javascript:alert(1)" }, { sections: [{ id: "x", heading: "Clause", body: "a".repeat(LEGAL_BODY_LIMIT + 1) }] }]) {
    const page = patch === null ? null : { ...DEFAULT_LEGAL_CONTENT.privacy, ...patch };
    assert.ok(legalContentErrors({ privacy: page }).length > 0);
  }
});

test("D1 page saves round-trip edited legal/shared copy without touching other pages", async () => {
  const db = createLocalD1(":memory:");
  const env = { DB: db };
  try {
    const initial = await getPresentationConfig(env);
    const privacy = { ...initial.pages!.privacy, sections: initial.pages!.privacy.sections.map((section, i) => i === 0 ? { ...section, body: "Published owner-authored clause" } : section) };
    await savePresentationPages(env, { privacy, site: { ...initial.pages!.site, footerText: "Owner footer" } });
    const saved = await getPresentationConfig(env);
    assert.equal(saved.pages!.privacy.sections[0].body, "Published owner-authored clause");
    assert.equal(saved.pages!.site.footerText, "Owner footer");
    assert.deepEqual(saved.pages!.terms, initial.pages!.terms);
    assert.equal((await savePresentationPages(env, { privacy })).version, saved.version);
  } finally { db.close(); }
});

test("admin publication rejects truncated legal content before any write and never sends Discord messages", async () => {
  const db = createLocalD1(":memory:");
  const secret = "test-only-legal-secret";
  const env = { DB: db, DISCORD_CLIENT_SECRET: secret, DISCORD_PRIMARY_ADMINISTRATOR: "123456789012345678" };
  const token = await createSessionToken(env.DISCORD_PRIMARY_ADMINISTRATOR, "Chase", "", secret);
  const beforeFetch = globalThis.fetch;
  globalThis.fetch = (async () => { throw new Error("Editorial publication must not contact Discord"); }) as typeof fetch;
  try {
    const send = (body: unknown, cookie = true) => {
      const request = new Request("https://example.test/api/admin/presentation", { method: "PUT", headers: { "Content-Type": "application/json", ...(cookie ? { Cookie: `everfall_session=${token}` } : {}) }, body: JSON.stringify(body) });
      return handleApiRequest(request, env, new URL(request.url));
    };
    assert.equal((await send({ pages: { privacy: DEFAULT_LEGAL_CONTENT.privacy } }, false))?.status, 401);
    const first = await getPresentationConfig(env);
    const bad = { ...DEFAULT_LEGAL_CONTENT.privacy, sections: [{ id: "x", heading: "Clause", body: "x".repeat(LEGAL_BODY_LIMIT + 1) }] };
    assert.equal((await send({ pages: { privacy: bad } }))?.status, 400);
    assert.equal((await getPresentationConfig(env)).version, first.version);
    const res = await send({ pages: { privacy: DEFAULT_LEGAL_CONTENT.privacy, site: { ...DEFAULT_SITE_PAGES_CONFIG.site, footerText: "Published test footer" } } });
    assert.equal(res?.status, 200);
    assert.equal((await getPresentationConfig(env)).pages!.site.footerText, "Published test footer");
  } finally { globalThis.fetch = beforeFetch; db.close(); }
});

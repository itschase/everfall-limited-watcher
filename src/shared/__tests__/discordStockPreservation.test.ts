
import assert from "node:assert/strict";
import test from "node:test";
import { matchesPublishedListing, patchPublishedListingSoldOut, patchPublishedWidgetSoldOut } from "../../discordStockPreservation";
import { DEFAULT_SOLD_OUT_TEMPLATE } from "../../shared/presentation";
import { findPublishedSellouts, refreshContinuityEmbed, refreshLegacyWidgetStock } from "../../releaseDiscordContinuity";

const portal = "https://watcher.example.test";
const pkg = "https://store.everfallcommunity.com/package/7850894";
const record = { id: "7850894", name: "FMJ GTS", description: "", images: [], detectedAt: 1_700_000_000_000,
  verifiedAt: 1_700_000_120_000, soldOutAt: 1_700_000_120_000 };
const guildId = "111111111111111111";
const channelId = "222222222222222222";
const messageId = "333333333333333333";
const botId = "444444444444444444";

const publishedEmbed = {
  flags: 32768, id: messageId, author: { id: botId }, timestamp: new Date(record.detectedAt).toISOString(),
  components: [
    { type: 10, content: "<@&123>" },
    { type: 17, accent_color: 112233, components: [
      { type: 10, content: "# FMJ GTS\n\n**Availability:** 🟢 In Stock\n\n**Quantity:** Limited\n\n**Cosmetic:** Custom forged wheels\n\nCustom cosmetics stay." },
      { type: 12, items: [{ media: { url: "https://images.example/1.jpg", proxy_url: "https://proxy.example/1.jpg" }, description: "Handpicked photo" }] },
      { type: 1, components: [{ type: 2, style: 5, label: "Buy", url: pkg }, { type: 2, style: 5, label: "Gallery", url: portal }] },
    ] },
  ],
};

const publishedWidget = { id: messageId, author: { id: botId }, embeds: [{
  title: "My exact widget title", description: "My custom introduction.", color: 222222,
  fields: [
    { name: "Active Listings (2)", value: "**FMJ GTS** • [View](" + pkg + ")\n**RL 600S** • [View](https://store.everfallcommunity.com/package/7850895)", inline: false },
    { name: "FMJ GTS", value: "🟢 In Stock • [View](" + pkg + ")\nQuantity: Limited\nCustom forged wheels", inline: true },
    { name: "My notes", value: "Do not replace", inline: false },
  ],
}] };

test("a stock-only announcement edit preserves quantity, cosmetics, layout, gallery and unrelated controls", () => {
  const patch = patchPublishedListingSoldOut(publishedEmbed, record.id, portal)!;
  const [roleLine, layout] = patch.components;
  assert.equal(roleLine.content, "<@&123>");
  assert.equal(layout.accent_color, 112233);
  assert.match(layout.components[0].content, /\*\*Availability:\*\* 🔴 Sold Out/);
  for (const value of ["**Quantity:** Limited", "**Cosmetic:** Custom forged wheels", "Custom cosmetics stay."]) {
    assert.ok(layout.components[0].content.includes(value));
  }
  assert.equal(layout.components[1].items[0].description, "Handpicked photo");
  assert.deepEqual(layout.components[2].components.map((node: any) => node.url), [portal + "/history/7850894", portal]);
  assert.deepEqual(patch.allowed_mentions.roles, []);
  assert.match(publishedEmbed.components[1].components![0].content!, /In Stock/);
});

test("recovery requires both the listing title and a confirmed link, never a widget field or ambiguous duplicates", async t => {
  assert.equal(matchesPublishedListing(publishedEmbed, record.id, record.name, portal), true);
  assert.equal(matchesPublishedListing(publishedWidget, record.id, record.name, portal), false);
  assert.equal(matchesPublishedListing(publishedEmbed, "12345", record.name, portal), false);
  const env = { DISCORD_APPLICATION_ID: botId, DISCORD_BOT_TOKEN: "fixture", PUBLIC_ORIGIN: portal };
  const duplicate = { ...publishedEmbed, id: "555555555555555555" };
  let response = [publishedWidget, { ...publishedEmbed, author: { id: "other" } }, publishedEmbed];
  t.mock.method(globalThis, "fetch", async (url: unknown) => {
    assert.match(String(url), /\/messages\?limit=30$/);
    return Response.json(response);
  });
  assert.equal((await findPublishedSellouts(env, guildId, channelId, [record]))[0]?.messageId, messageId);
  response = [publishedEmbed, duplicate];
  assert.deepEqual(await findPublishedSellouts(env, guildId, channelId, [record]), []);
});

test("a legacy widget updates the actual sold-out tile and active count without losing any custom fields", async t => {
  const patch = patchPublishedWidgetSoldOut(publishedWidget, record.id, portal, 1, record.verifiedAt)!;
  const embed = patch.embeds[0];
  assert.equal(embed.title, publishedWidget.embeds[0].title);
  assert.equal(embed.description, publishedWidget.embeds[0].description);
  assert.equal(embed.fields[0].name, "Active Listings (1)");
  assert.doesNotMatch(embed.fields[0].value, /FMJ GTS/);
  assert.match(embed.fields[0].value, /RL 600S/);
  assert.match(embed.fields[1].value, /Sold Out.+history\/7850894/);
  assert.match(embed.fields[1].value, /Quantity: Limited\nCustom forged wheels/);
  assert.deepEqual(embed.fields[2], publishedWidget.embeds[0].fields[2]);
  let patched: any;
  t.mock.method(globalThis, "fetch", async (_url: unknown, init?: RequestInit) => {
    if (init?.method !== "PATCH") return Response.json(publishedWidget);
    patched = JSON.parse(String(init.body));
    return Response.json({ id: messageId });
  });
  const env = { DISCORD_APPLICATION_ID: botId, DISCORD_BOT_TOKEN: "fixture", PUBLIC_ORIGIN: portal };
  assert.equal(await refreshLegacyWidgetStock(env, { id: "known-target", guildId, channelId, messageId },
    [record], 1, record.verifiedAt), "edited");
  assert.deepEqual(patched, patch);
});


test("repairing a published sellout restores configured emoji, accent and the confirmation time without rebuilding the post", async t => {
  const previouslyEdited = structuredClone(publishedEmbed);
  previouslyEdited.components[1].components![0].content =
    "# FMJ GTS\n\n**Availability:** \u{1F534} Sold Out\n\n**Quantity:** Limited\n\nCustom forged wheels" +
    "\n\n**First Detected:** <t:1700000000:f>\n**Last Verified:** <t:1700000010:f>";
  let patch: any;
  t.mock.method(globalThis, "fetch", async (_url: unknown, init?: RequestInit) => {
    if (init?.method !== "PATCH") return Response.json(previouslyEdited);
    patch = JSON.parse(String(init.body));
    return Response.json({ id: messageId });
  });
  const template = { ...DEFAULT_SOLD_OUT_TEMPLATE, accentColor: "#871212", showLastVerified: false,
    statusEmoji: { kind: "custom" as const, id: "1573780363027808286", name: "red", animated: true } };
  const result = await refreshContinuityEmbed(
    { DISCORD_APPLICATION_ID: botId, DISCORD_BOT_TOKEN: "fixture", PUBLIC_ORIGIN: portal },
    { guildId, channelId, messageId, listingId: record.id, timestamp: record.detectedAt },
    { ...record, url: pkg, isAvailable: false, lastVerifiedAt: record.detectedAt + 10_000 },
    { checkedAt: record.verifiedAt + 60_000, authoritative: true }, template,
  );
  assert.equal(result, "edited");
  assert.equal(patch.components[1].accent_color, 0x871212);
  const content = patch.components[1].components[0].content;
  assert.ok(content.includes("<a:red:1573780363027808286> Sold Out"));
  assert.ok(content.includes("**Last Verified:** <t:1700000120:f>"));
  assert.ok(content.includes("**First Detected:** <t:1700000000:f>"));
  assert.ok(content.includes("**Quantity:** Limited"));
  assert.ok(content.includes("Custom forged wheels"));
  assert.deepEqual(patch.allowed_mentions.parse, []);
});

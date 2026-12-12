import { stampPublishedListingEdit } from "../../discordStockPreservation";

import assert from "node:assert/strict";
import test from "node:test";
import { buildListingLinkButtons } from "../presentation";
import { matchesPublishedListing, patchPublishedListingSoldOut, patchPublishedWidgetStock } from "../../discordStockPreservation";
import { buildWidgetPayload, DEFAULT_SOLD_OUT_TEMPLATE, DEFAULT_WIDGET_TEMPLATE } from "../../shared/presentation";
import { findPublishedListingEmbeds, refreshContinuityEmbed, refreshLegacyWidgetStock } from "../../releaseDiscordContinuity";

const portal = "https://watcher.example.test";
const pkg = "https://store.everfallcommunity.com/package/7850894";
const record = { id: "7850894", name: "FMJ GTS", description: "", images: [], detectedAt: 1_700_000_000_000,
  verifiedAt: 1_700_000_120_000, soldOutAt: 1_700_000_120_000 };
const activeListing = { ...record, id: "7850895", name: "RL 600S", soldOutAt: undefined,
  images: ["https://images.example/rl.jpg"] };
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
  assert.equal((await findPublishedListingEmbeds(env, guildId, channelId, [record]))[0]?.messageId, messageId);
  response = [publishedEmbed, duplicate];
  assert.deepEqual(await findPublishedListingEmbeds(env, guildId, channelId, [record]), []);
});

test("a legacy widget updates the actual sold-out tile and active count without losing any custom fields", async t => {
  const patch = patchPublishedWidgetStock(publishedWidget, [record, activeListing], portal, 1, record.verifiedAt)!;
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
    [record, activeListing], 1, record.verifiedAt), "edited");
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

test("the pictured stale widget repairs a previously sold-out row, both clocks, and sold-out hero in place", () => {
  const previous = structuredClone(publishedWidget);
  const embed = previous.embeds[0] as any;
  embed.description = "My custom introduction.\n**Last Store Check:** <t:1700000000:f> (<t:1700000000:R>)\n**Widget Last Updated:** <t:1700000000:R>";
  embed.image = { url: "https://images.example/fmj.jpg" };
  embed.timestamp = new Date(record.detectedAt).toISOString();
  embed.fields[1].value = "\u{1F534} **Sold Out** • [View](" + portal + "/history/7850894)\nQuantity: Limited\nCustom forged wheels";
  embed.fields.push({ name: "Seraph GTS", value: "<a:red:1573780363027808286> Sold Out • [View](" + portal + "/history/12345)", inline: true });
  const result = patchPublishedWidgetStock(previous, [record, activeListing], portal, 1, record.verifiedAt, undefined, record.verifiedAt + 60_000)!;
  const patched = result.embeds[0];
  assert.match(patched.fields[1].value, /^<a:red:1573780363027808286> Sold Out/);
  assert.match(patched.fields[1].value, /Quantity: Limited\nCustom forged wheels/);
  assert.match(patched.description, /Last Store Check:\*\* <t:1700000120:f>/);
  assert.match(patched.description, /Widget Last Updated:\*\* <t:1700000180:R>/);
  assert.match(patched.image.url, /(?:rl\.jpg|media\/listings\/7850895\/)/);
  assert.deepEqual(patched.fields[3], embed.fields[3]);
  assert.deepEqual(result.allowed_mentions.parse, []);
});

test("normal widget rendering prioritizes active artwork even if the only visible tile is sold out", () => {
  const { embeds } = buildWidgetPayload({
    records: [record, activeListing].map(item => ({
      id: item.id, isAvailable: !item.soldOutAt,
      firstSeenAt: item.soldOutAt ? item.detectedAt + 1000 : item.detectedAt,
      payload: { name: item.name, images: item.soldOutAt ? ["https://images.example/fmj.jpg"] : item.images },
    })),
    template: { ...DEFAULT_WIDGET_TEMPLATE, vehicleOrdering: "newest_first", vehicleCount: 1, showFeaturedImage: true },
    scheduledIntervalMs: 300_000,
    portalOrigin: portal,
    nowMs: record.verifiedAt,
  });
  assert.match(embeds[0].image.url, /rl\.jpg/);
});

test("recover an untracked in-stock post and refresh it, then switch the same post to sold out", async t => {
  let actual = structuredClone(publishedEmbed);
  actual.components[1].components![0].content += "\n**Last Verified:** <t:1700000000:f>";
  const active = { ...record, soldOutAt: undefined };
  const env = { DISCORD_APPLICATION_ID: botId, DISCORD_BOT_TOKEN: "fixture", PUBLIC_ORIGIN: portal };
  let patch: any;
  t.mock.method(globalThis, "fetch", async (url: unknown, init?: RequestInit) => {
    if (init?.method === "PATCH") {
      patch = JSON.parse(String(init.body));
      actual = { ...actual, ...patch };
      return Response.json({ id: messageId });
    }
    if (String(url).endsWith("?limit=30")) return Response.json([publishedWidget, actual]);
    return Response.json(actual);
  });
  const [target] = await findPublishedListingEmbeds(env, guildId, channelId, [active]);
  assert.equal(target.messageId, messageId);
  assert.equal(await refreshContinuityEmbed(env, target,
    { ...active, url: pkg, isAvailable: true, lastVerifiedAt: active.verifiedAt },
    { checkedAt: active.verifiedAt, authoritative: true }), "edited");
  assert.match(patch.components[1].components[0].content, /Last Verified:\*\* <t:1700000120:f>/);
  assert.match(patch.components[1].components[0].content, /In Stock/);
  assert.match(patch.components[1].components[0].content, /Custom forged wheels/);
  const soldOutAt = active.verifiedAt + 120_000;
  assert.equal(await refreshContinuityEmbed(env, target,
    { ...active, url: pkg, isAvailable: false, soldOutAt },
    { checkedAt: soldOutAt, authoritative: true }, { ...DEFAULT_SOLD_OUT_TEMPLATE, showSecondaryButton: true,
      secondaryButtonLabel: "Archive", secondaryButtonUrlMode: "custom", secondaryCustomButtonUrl: "{website_url}/history/{vehicle_id}" }), "edited");
  assert.match(patch.components[1].components[0].content, /Sold Out/);
  assert.match(patch.components[1].components[0].content, /Last Verified:\*\* <t:1700000240:f>/);
  assert.equal(patch.components[1].components[2].components[0].url, "https://store.everfallcommunity.com/");
  assert.equal(patch.components[1].components[2].components[1].url, portal + "/history/" + active.id);
  assert.deepEqual(patch.allowed_mentions.parse, []);
});

test("when the last vehicle sells out, the existing widget switches to its configured empty-stock color", () => {
  const previous = structuredClone(publishedWidget);
  const embed = previous.embeds[0] as any;
  embed.color = 0x10bc5b;
  embed.image = { url: "https://images.example/older.jpg" };
  embed.fields.push({ name: "RL 600S", value: "In Stock • [View](https://store.everfallcommunity.com/package/7850895)\nQuantity: Limited", inline: true });
  const last = { ...activeListing, detectedAt: record.detectedAt + 1, soldOutAt: record.verifiedAt + 5000 };
  const tpl = { ...DEFAULT_WIDGET_TEMPLATE, useDynamicStockColor: true, inStockColor: "#10BC5B", soldOutColor: "#52525B" };
  const patched = patchPublishedWidgetStock(previous, [record, last], portal, 0, last.soldOutAt, tpl)!.embeds[0];
  assert.equal(patched.color, 0x52525b);
  assert.equal(patched.fields[0].name, "Active Listings (0)");
  assert.match(patched.fields[0].value, /No active limited vehicles/);
  assert.match(patched.fields.at(-1).value, /Sold Out.+history\/7850895/);
  assert.match(patched.fields.at(-1).value, /Quantity: Limited/);
  assert.match(patched.image.url, /rl\.jpg/);
  embed.color = 0x123456;
  assert.equal(patchPublishedWidgetStock(previous, [record, last], portal, 0, last.soldOutAt, tpl)!.embeds[0].color, 0x123456);
});

test("listing edits use only the edit timestamp in the footer and never replace other content", () => {
  const source = { components: [
    { type: 17, accent_color: 123, components: [
      { type: 10, content: "# Vehicle\\n**Last Verified:** <t:100:f>" },
      { type: 12, items: [{ media: { url: "https://example.com/a" } }] },
      { type: 10, content: "-# Embed Refreshed" },
    ] },
  ] };
  const at = 1_760_000_200_000;
  const first = stampPublishedListingEdit(source, at);
  assert.deepEqual(first.components[0].components.slice(0, 2), source.components[0].components.slice(0, 2));
  assert.equal(first.components[0].components.at(-1).content, "-# <t:1760000200:f>");
  const second = stampPublishedListingEdit(first, at + 1000);
  assert.equal(second.components[0].components.length, 3);
  assert.equal(second.components[0].components.at(-1).content, "-# <t:1760000201:f>");
  assert.equal(source.components[0].components.at(-1)?.content, "-# Embed Refreshed");
  assert.deepEqual(stampPublishedListingEdit({ embeds: [{ title: "Vehicle", footer: { text: "Old" } }] }, at),
    { embeds: [{ title: "Vehicle", timestamp: new Date(at).toISOString() }] });
});


test("sold-out announcement replaces its gallery with the selected widget image while preserving details", () => {
  const featured = "https://images.example/widget.jpg";
  const original = structuredClone(publishedEmbed);
  original.components[1].components![1].items!.push({media:{url:featured,proxy_url:"https://proxy.example/widget.jpg"},description:"Widget artwork"});
  const patch = patchPublishedListingSoldOut(original, record.id, portal, DEFAULT_SOLD_OUT_TEMPLATE, record.soldOutAt, featured)!;
  const gallery = patch.components[1].components.filter((node:{type:number})=>node.type===12);
  assert.equal(gallery.length,1);
  assert.deepEqual(gallery[0].items,[{media:{url:featured},description:"Widget artwork"}]);
  assert.match(patch.components[1].components[0].content,/Custom forged wheels/);
  assert.deepEqual(patch.allowed_mentions.parse,[]);
  const legacy = patchPublishedListingSoldOut({embeds:[{title:"FMJ",description:"Old",image:{url:pkg},thumbnail:{url:pkg}}]},
    record.id,portal,DEFAULT_SOLD_OUT_TEMPLATE,record.soldOutAt,featured)!;
  assert.deepEqual(legacy.embeds[0].image,{url:featured});
  assert.equal(legacy.embeds[0].thumbnail, undefined);
});

test("sold-out edits honor both saved actions without replacing photos, text or notification controls", () => {
  const car = { ...record, url: pkg, detectedAt: record.detectedAt, isAvailable: false };
  const template = { ...DEFAULT_SOLD_OUT_TEMPLATE, showStoreButton: true, storeButtonLabel: "Open Everfall Store",
    storeButtonUrlMode: "store_home" as const, showSecondaryButton: true, secondaryButtonLabel: "Archive {vehicle_name}",
    secondaryButtonUrlMode: "custom" as const, secondaryCustomButtonUrl: "{website_url}/history/{vehicle_id}" };
  const buttons = buildListingLinkButtons({car, template, portalOrigin: portal});
  assert.deepEqual(buttons.map(({label,url})=>[label,url]), [["Open Everfall Store","https://store.everfallcommunity.com/"],["Archive FMJ GTS",portal+"/history/"+record.id]]);
  const notificationRow = { type:1, components:[{type:2,style:1,label:"Get notified",custom_id:"notify"}] };
  const original = { ...publishedEmbed, components: [...publishedEmbed.components,notificationRow] };
  const patch = patchPublishedListingSoldOut(original, record.id, portal, template, undefined, undefined, buttons)!;
  assert.deepEqual(patch.components[1].components[2].components,buttons);
  assert.deepEqual(patch.components[2],notificationRow);
  assert.equal(patch.components[1].components[1].items[0].description,"Handpicked photo");
  assert.match(patch.components[1].components[0].content,/Custom forged wheels/);
  const hidden = patchPublishedListingSoldOut(original,record.id,portal,template,undefined,undefined,[])!;
  assert.equal(hidden.components[1].components.some((node: { type: number })=>node.type===1),false);
  assert.deepEqual(hidden.components[2],notificationRow);
  const legacy = patchPublishedListingSoldOut({embeds:[{title:"FMJ",description:"Old"}]},record.id,portal,template,undefined,undefined,buttons)!;
  assert.deepEqual(legacy.components[0].components,buttons);
});

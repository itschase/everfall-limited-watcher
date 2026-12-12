import { announcementEditFooter, formatEmojiForDiscordText, getWidgetGalleryMode, hexToDiscordInt, pickExactAnnouncementSlot, pickValidListingImage, type AnnouncementTemplate, type WidgetTemplateConfig } from "./shared/presentation";


const NO_MENTIONS = { parse: [], roles: [], users: [], replied_user: false };
const STORE_HOSTS = new Set(["store.everfallcommunity.com", "everfall.tebex.io"]);

type Node = Record<string, any>;

function listingLink(value: string, id: string, portalOrigin: string, packageOnly = false): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && (
      (STORE_HOSTS.has(url.hostname) && url.pathname.replace(/\/$/, "") === "/package/" + id) ||
      (!packageOnly && url.origin === portalOrigin && url.pathname.replace(/\/$/, "") === "/history/" + id)
    );
  } catch { return false; }
}

function markdownLinks(text: string) {
  return [...text.matchAll(/\]\((https:\/\/[^\s)]+)\)/gi)].map(match => match[1]);
}

function nodes(nodes: Node[] | undefined): Node[] {
  return Array.isArray(nodes) ? nodes.flatMap(node => [node, ...children(node)]) : [];
}
function children(node: Node) {
  return nodes(node.components);
}

export function matchesPublishedListing(message: Node, id: string, name: string, portalOrigin: string, gallery: string[] = []) {
  if (!name || !/^\d+$/.test(id)) return false;
  const components = nodes(message.components);
  const belongs = (url: unknown) => typeof url === "string" && listingLink(url, id, portalOrigin);
  const titleMatches = (title: unknown) => typeof title === "string" && title.toLowerCase().includes(name.toLowerCase());
  const hasTitle = components.some(component => component.type === 10 &&
    (component.content || "").split("\n").some((line: string) => /^#\s/.test(line) && titleMatches(line)));
  const hasLink = components.some(component => belongs(component.url) ||
    (component.type === 12 && component.items?.some((item: Node) => {
      try {
        const url = new URL(item.media?.url);
        return gallery.includes(url.href) || (url.origin === portalOrigin && url.pathname.startsWith("/media/listings/" + id + "/"));
      } catch { return false; }
    })) || (component.type === 10 && markdownLinks(component.content || "").some(belongs)));
  if (hasTitle && hasLink && message.components?.filter((node: Node) => node.type === 17).length === 1) return true;
  // Exclude widgets: a listing's own title, not a field, must match its exact link.
  return (message.embeds || []).some((embed: Node) => titleMatches(embed.title) && (belongs(embed.url) ||
    markdownLinks(embed.description || "").some(belongs)));
}

function cleanComponent(node: Node): Node {
  const result = { ...node };
  if (Array.isArray(node.components)) result.components = node.components.map(cleanComponent);
  if (Array.isArray(node.items)) result.items = node.items.map((item: Node) => ({
    media: { url: item.media?.url },
    ...(item.description == null ? {} : { description: item.description }),
    ...(item.spoiler === undefined ? {} : { spoiler: item.spoiler }),
  }));
  if (node.media?.url) result.media = { url: node.media.url };
  if (node.accessory) result.accessory = cleanComponent(node.accessory);
  return result;
}

function cleanEmbed(embed: Node): Node {
  const result = Object.fromEntries(["title", "description", "url", "color", "timestamp", "fields"]
    .filter(key => embed[key] !== undefined).map(key => [key, embed[key]]));
  if (embed.image?.url) result.image = { url: embed.image.url };
  if (embed.thumbnail?.url) result.thumbnail = { url: embed.thumbnail.url };
  if (embed.footer?.text) result.footer = { text: embed.footer.text, ...(embed.footer.icon_url ? { icon_url: embed.footer.icon_url } : {}) };
  if (embed.author?.name) result.author = { name: embed.author.name,
    ...(embed.author.url ? { url: embed.author.url } : {}),
    ...(embed.author.icon_url ? { icon_url: embed.author.icon_url } : {}) };
  return result;
}

function rewriteButtons(input: Node[], id: string, portalOrigin: string): Node[] {
  return input.map(raw => {
    const node = cleanComponent(raw);
    if (Array.isArray(node.components)) node.components = rewriteButtons(node.components, id, portalOrigin);
    if (node.type === 2 && typeof node.url === "string" && listingLink(node.url, id, portalOrigin, true)) {
      return { ...node, label: "View Sold-Out Listing", url: portalOrigin + "/history/" + id };
    }
    return node;
  });
}

function applyListingLinkButtons(input: Node[], buttons: Node[], legacy = false): Node[] {
  const managedRow = (node: Node) => node.type === 1 && Array.isArray(node.components) && node.components.length > 0 &&
    node.components.every((button: Node) => button.type === 2 && button.style === 5 && typeof button.url === "string");
  const existing = input.findIndex(managedRow);
  if (existing !== -1) return input.flatMap((node, index) => index !== existing ? [node] : buttons.length ? [{ ...node, components: buttons }] : []);
  if (!buttons.length) return input;
  const result = [...input];
  const footer = !legacy && result.at(-1)?.type === 10 && /^-# /.test(result.at(-1)?.content || "");
  result.splice(result.length - (footer ? 1 : 0), 0, { type: 1, components: buttons });
  return result;
}

function stockLine(text: string, status = "🔴 Sold Out"): { content: string; replaced: boolean } {
  let replaced = false;
  const content = text.split("\n").map(line => {
    const heading = line.match(/^(\*\*[^*\n]{1,45}:\*\*)\s*(.*)$/);
    if (!heading) return line;
    if (!/^\*\*(?:availability|stock status|status):\*\*$/i.test(heading[1]) &&
        !/^(?:<a?:[a-z0-9_]+:\d+>\s*|[^\p{L}\p{N}\s]+\s*)?(?:in stock|sold out|out of stock|available)$/iu.test(heading[2].trim())) return line;
    // Do not rewrite labeled quantity, limited, or cosmetic lines.
    if (/quantity|limited|cosmetic|feature/i.test(heading[1])) return line;
    replaced = true;
    return heading[1] + " " + status;
  }).join("\n");
  return { content, replaced };
}

function withSoldStatus(text: string, label = "\u{1F534} Sold Out") {
  const { content, replaced } = stockLine(text, label);
  if (replaced) return content;
  const boundary = content.indexOf("\n");
  const line = "\n\n**Availability:** " + label;
  return boundary < 0 ? content + line : content.slice(0, boundary) + line + content.slice(boundary);
}

function stockStyle(template: AnnouncementTemplate | undefined, soldOut: boolean) {
  const icon = template ? formatEmojiForDiscordText(template.statusEmoji) : soldOut ? "\u{1F534}" : "\u{1F7E2}";
  return {
    label: [icon, soldOut ? "Sold Out" : "In Stock"].filter(Boolean).join(" "),
    accent: template ? hexToDiscordInt(template.accentColor, soldOut ? 0xdc2626 : 0x10b981) : undefined,
    verifiedLabel: template?.lastVerifiedLabel?.trim(),
  };
}

function isVerifiedLabel(label: string, configured?: string) {
  const key = String(label ?? "").trim().replace(/:$/, "").toLowerCase();
  return key === "last verified" || key === "last checked" || (!!configured && key === configured.toLowerCase().replace(/:$/, ""));
}

function replaceVerifiedTime(text: string, verifiedAt?: number, label?: string): string {
  if (!Number.isFinite(verifiedAt) || verifiedAt! <= 0) return text;
  const time = "<t:" + Math.floor(verifiedAt! / 1000) + ":f>";
  return text.split("\n").map(line => {
    const match = line.match(/^(\*\*([^*\n]{1,80}):\*\*)\s*<t:\d+:[a-zA-Z]>(?:\s*\(<t:\d+:[a-zA-Z]>\))?\s*$/);
    return match && isVerifiedLabel(match[2], label) ? match[1] + " " + time : line;
  }).join("\n");
}

export function patchPublishedListingSoldOut(message: Node, id: string, portalOrigin: string,
  styleTemplate?: AnnouncementTemplate, verifiedAt?: number, featuredImage?: string | null, configuredButtons?: Node[], galleryImages?: string[]): Node | null {
  const style = stockStyle(styleTemplate, true);
  const gallery = galleryImages ?? (featuredImage === null ? [] : featuredImage ? [featuredImage] : undefined);
  if ((Number(message.flags || 0) & 32768) !== 0 && Array.isArray(message.components)) {
    const components = configuredButtons === undefined ? rewriteButtons(message.components, id, portalOrigin) : message.components.map(cleanComponent);
    const containers = components.filter(node => node.type === 17);
    if (containers.length !== 1) return null;
    const primary = containers[0].components?.find((node: Node) => node.type === 10 && typeof node.content === "string" &&
      /(?:^|\n)#\s/.test(node.content));
    if (!primary) return null;
    const content = replaceVerifiedTime(withSoldStatus(primary.content, style.label), verifiedAt, style.verifiedLabel);
    if (content.length > 4000) return null;
    primary.content = content;
    if (style.accent !== undefined) containers[0].accent_color = style.accent;
    if (gallery && !gallery.length) {
      containers[0].components = containers[0].components.filter((node: Node) => node.type !== 12);
    } else if (gallery) {
      let kept = false;
      containers[0].components = containers[0].components.flatMap((node: Node) => {
        if (node.type !== 12) return [node];
        if (kept) return [];
        kept = true;
        return [{ ...node, items: gallery.map(url => node.items?.find((item: Node) => item.media?.url === url) ?? { media: { url } }) }];
      });
      if (!kept) {
        const index = containers[0].components.indexOf(primary);
        containers[0].components.splice(index + 1, 0, { type: 12, items: gallery.map(url => ({ media: { url } })) });
      }
    }
    if (configuredButtons !== undefined) containers[0].components = applyListingLinkButtons(containers[0].components, configuredButtons);
    return { components, allowed_mentions: NO_MENTIONS };
  }
  if (!Array.isArray(message.embeds) || !message.embeds[0]?.title || message.embeds.slice(1).some((item: Node) => !item.image?.url || item.title || item.description || item.fields?.length)) return null;
  const embed = cleanEmbed(message.embeds[0]);
  const fields: Node[] = Array.isArray(embed.fields) ? embed.fields.map((field: Node) => ({ ...field })) : [];
  const status = fields.find(field => /^(?:availability|stock status|status)$/i.test(field.name));
  if (status) status.value = style.label;
  const text = status ? embed.description || "" : withSoldStatus(embed.description || "", style.label);
  const content = replaceVerifiedTime(text, verifiedAt, style.verifiedLabel);
  if (content.length > 4096) return null;
  embed.description = content;
  if (verifiedAt && Number.isFinite(verifiedAt)) {
    for (const field of fields) if (isVerifiedLabel(field.name, style.verifiedLabel)) field.value = "<t:" + Math.floor(verifiedAt / 1000) + ":f>";
  }
  if (style.accent !== undefined) embed.color = style.accent;
  if (typeof embed.url === "string" && listingLink(embed.url, id, portalOrigin, true)) embed.url = portalOrigin + "/history/" + id;
  if (gallery && !gallery.length) { delete embed.image; delete embed.thumbnail; }
  else if (gallery?.length) {
    embed.image = { url: gallery[0] };
    delete embed.thumbnail;
  }
  embed.fields = fields;
  const components = configuredButtons !== undefined
    ? applyListingLinkButtons((message.components || []).map(cleanComponent), configuredButtons, true)
    : Array.isArray(message.components) ? rewriteButtons(message.components, id, portalOrigin) : undefined;
  return { embeds: [embed,...(gallery ? gallery.slice(1).map(url=>({image:{url}})) : message.embeds.slice(1).map(cleanEmbed))], ...(components ? { components } : {}), allowed_mentions: NO_MENTIONS };
}

export function patchPublishedListingCheck(message: Node, id: string, portalOrigin: string, verifiedAt: number, styleTemplate?: AnnouncementTemplate): Node | null {
  const style = stockStyle(styleTemplate, false);
  const current = patchPublishedListingSoldOut(message, id, portalOrigin);
  if (!current) return null;
  if (current.components) current.components = message.components.map(cleanComponent);
  // Keep stock-only changes on the primary container; the preserved source carries
  // manual quantities, feature tags, links and formatting.
  if (current.components && !current.embeds) {
    const main = current.components.find((node: Node) => node.type === 17)?.components?.find((node: Node) =>
      node.type === 10 && typeof node.content === "string" && /(?:^|\n)#\s/.test(node.content));
    if (!main) return null;
    main.content = withSoldStatus(main.content);
  }
  const time = "<t:" + Math.floor(verifiedAt / 1000) + ":f>";
  const checkedText = (text: string) => {
    const { content } = stockLine(text, style.label);
    const hasVerified = content.split("\n").some(line => {
      const match = line.match(/^\*\*([^*]{1,80}):\*\*\s*<t:/);
      return match && isVerifiedLabel(match[1], style.verifiedLabel);
    });
    return hasVerified ? replaceVerifiedTime(content, verifiedAt, style.verifiedLabel) : content + "\n\n**Last Verified:** " + time;
  };
  const restockUrl = "https://store.everfallcommunity.com/package/" + id;
  for (const component of nodes(current.components)) {
    if (component.type === 17 && style.accent !== undefined) component.accent_color = style.accent;
    if (component.type === 10 && typeof component.content === "string" && /(?:^|\n)#\s/.test(component.content)) {
      component.content = checkedText(component.content);
      if (component.content.length > 4000) return null;
    }
    if (component.type === 2 && component.label === "View Sold-Out Listing" && component.url === portalOrigin + "/history/" + id) {
      component.url = restockUrl;
      component.label = "View Store Listing";
    }
  }
  for (const embed of current.embeds || []) {
    if (embed.url === portalOrigin + "/history/" + id) embed.url = restockUrl;
    embed.description = checkedText(embed.description || "");
    if (embed.description.length > 4096) return null;
    for (const field of embed.fields || []) if (/^(?:availability|stock status|status)$/i.test(field.name)) field.value = style.label;
    if (style.accent !== undefined) embed.color = style.accent;
  }
  return current;
}

export function stampPublishedListingEdit(payload: Node, editedAt = Date.now()): Node {
  if (Array.isArray(payload.embeds) && payload.embeds.length > 0) {
    const { footer: _oldFooter, ...embed } = payload.embeds[0];
    return { ...payload, embeds: [{ ...embed, timestamp: new Date(editedAt).toISOString() }, ...payload.embeds.slice(1)] };
  }
  if (!Array.isArray(payload.components)) return payload;
  const containers = payload.components.filter((node: Node) => node.type === 17);
  if (containers.length !== 1 || !Array.isArray(containers[0].components)) return payload;
  const container = containers[0];
  const items = [...container.components];
  const tail = items.at(-1);
  const stamp = { type: 10, content: announcementEditFooter(editedAt) };
  // The Watcher writes its footer as a standalone final subtext component.
  if (tail?.type === 10 && typeof tail.content === "string" && /^-# [^\n]+$/.test(tail.content)) {
    items[items.length - 1] = { ...tail, ...stamp };
  } else {
    items.push(stamp);
  }
  return { ...payload, components: payload.components.map((node: Node) =>
    node === container ? { ...container, components: items } : node) };
}

export type WidgetStock = {
  id: string; name: string; images: string[]; detectedAt: number; soldOutAt?: number;
};

export function patchPublishedWidgetStock(message: Node, listings: WidgetStock[], portalOrigin: string,
  activeCount: number, checkedAt: number, template?: WidgetTemplateConfig, updatedAt = Date.now(),
  soldOutFallback?: AnnouncementTemplate, featuredArtworkUrl?: string): Node | null {
  if (!Array.isArray(message.embeds) || !Array.isArray(message.embeds[0]?.fields) ||
    message.embeds.slice(1).some((item: Node) => !item.image?.url || item.title || item.description || item.fields?.length)) return null;
  const embed = cleanEmbed(message.embeds[0]);
  const recent = [...listings].sort((a, b) => b.detectedAt - a.detectedAt);
  const active = recent.filter(listing => !listing.soldOutAt);
  const known = (line: string) => listings.find(listing => markdownLinks(line).some(link => listingLink(link, listing.id, portalOrigin)));
  const summary = (field: Node) => field.inline !== true && /\(\d+\)$/.test(field.name || "") &&
    (String(field.name).replace(/\s*\(\d+\)$/, "") === (template?.activeSummaryHeading || "Active Listings") ||
      String(field.value || "").split("\n").some(line => /^.*?\*\*[^*]+\*\*.*\]\(/.test(line) && known(line)));
  const custom = /<a?:[a-z0-9_]+:\d+>/i;
  const configured = (out: boolean) => formatEmojiForDiscordText(out ? template?.soldOutEmoji : template?.inStockEmoji);
  const action = (id: string) => "https://store.everfallcommunity.com/package/" + id;
  const stockEmoji = (out: boolean) => {
    const icon = configured(out);
    if (custom.test(icon)) return icon;
    // Older targets may have an unavailable per-widget template. An intact row
    // in that same published widget is a better guide than a generic circle.
    for (const field of embed.fields as Node[]) {
      const line = String(field.value || "").split("\n")[0];
      const match = line.match(custom);
      if (match && markdownLinks(line).length && (out ? /sold out|out of stock/i : /in stock/i).test(line)) return match[0];
    }
    const fallback = out ? formatEmojiForDiscordText(soldOutFallback?.statusEmoji) : "";
    return fallback || icon || (out ? "\u{1F534}" : "\u{1F7E2}");
  };
  const outEmoji = stockEmoji(true), inEmoji = stockEmoji(false);
  const view = (line: string) => line.match(/\[([^\]\n]{1,40})\]\(https:\/\//i)?.[1] || template?.viewButtonLabel || "View";
  const recognized = embed.fields.some((field: Node) => summary(field) || known(String(field.value || "").split("\n")[0]));
  if (!recognized) return null;
  embed.fields = embed.fields.map((field: Node) => {
    const lines = String(field.value || "").split("\n");
    if (summary(field)) {
      // Retain an existing title/label for an unchanged active row.
      const rows = active.slice(0, 3).map(listing => lines.find(line => known(line)?.id === listing.id) ||
        inEmoji + " **" + listing.name.replace(/[\r\n*<>@]/g, "").slice(0, 140) + "** • [" + view(lines[0]) + "](" + action(listing.id) + ")");
      return { ...field, name: String(field.name).replace(/\(\d+\)$/, "(" + activeCount + ")"),
        value: rows.join("\n").slice(0, 1024) || (activeCount ? "See the Watcher for current stock." : "No active limited vehicles right now.") };
    }
    const listing = known(lines[0]);
    if (!listing) return field;
    const out = Boolean(listing.soldOutAt);
    const label = out ? template?.soldOutLabel || "Sold Out" : template?.inStockLabel || "In Stock";
    const url = out ? portalOrigin + "/history/" + listing.id : action(listing.id);
    const value = [ (out ? outEmoji : inEmoji) + " " + label + " • [" + view(lines[0]) + "](" + url + ")", ...lines.slice(1)].join("\n");
    return value.length > 1024 ? field : { ...field, value };
  });
  const stamp = (at: number, style: string) => "<t:" + Math.floor(at / 1000) + ":" + style + ">";
  const updateClocks = (content: string) => content.split("\n").map(line => {
    const m = line.match(/^\*\*([^*\n]{1,80}):\*\*.*<t:/);
    if (!m) return line;
    const label = m[1].trim().toLowerCase();
    const is = (...names: (string | undefined)[]) => names.some(name => name?.trim().toLowerCase() === label);
    if (is("Last Store Check", template?.lastStoreCheckLabel)) return "**" + m[1] + ":** " + stamp(checkedAt, "f") + " (" + stamp(checkedAt, "R") + ")";
    if (is("Last Checked Stock", "Last Verified", template?.lastVerifiedStockLabel)) return "**" + m[1] + ":** " + stamp(checkedAt, "R");
    if (is("Widget Last Updated", template?.lastUpdatedLabel)) return "**" + m[1] + ":** " + stamp(updatedAt, "R");
    return line;
  }).join("\n");
  if (embed.description) embed.description = updateClocks(embed.description);
  if (embed.timestamp) embed.timestamp = new Date(updatedAt).toISOString();
  if (template?.useDynamicStockColor) {
    const inStockColor = hexToDiscordInt(template.inStockColor, 0x10b981);
    const soldOutColor = hexToDiscordInt(template.soldOutColor, 0x52525b);
    // A legacy target can have its own template. Don't replace an unknown
    // accent: only switch colors we can identify as the configured pair.
    if (embed.color === inStockColor || embed.color === soldOutColor) {
      embed.color = activeCount > 0 ? inStockColor : soldOutColor;
    }
  }
  const mode = template ? getWidgetGalleryMode(template) : undefined;
  const candidates = activeCount > 0 ? active : recent.filter(listing => listing.soldOutAt);
  const gallery = mode === "all_gallery" ? [...new Set((candidates[0]?.images || []).filter(url => /^https?:\/\//i.test(url)))].slice(0,10) : [];
  if (mode === "none") delete embed.image;
  else if (mode === "generated_banner") { if (featuredArtworkUrl) embed.image = {url:featuredArtworkUrl}; else delete embed.image; }
  else if (mode === "all_gallery") { if (gallery.length) embed.image = {url:gallery[0]}; else delete embed.image; }
  else if (mode === "primary_only" || mode === "custom_slot") {
    const url = candidates.map(listing => pickExactAnnouncementSlot(listing.images, listing.id, mode === "primary_only" ? 0 : template?.featuredImageSlot ?? 0)).find(Boolean);
    if (url) embed.image = {url}; else delete embed.image;
  } else if (embed.image || featuredArtworkUrl) {
    const image = candidates.map(listing => pickValidListingImage(listing.images, template?.featuredImageSlot ?? 3, {
      listingId: listing.id, cacheBustVersion: checkedAt,
      safeOrigin: portalOrigin.startsWith("https://") ? portalOrigin : undefined,
    })).find(Boolean);
    if (featuredArtworkUrl || image) embed.image = { url: featuredArtworkUrl || image };
    else if (activeCount > 0) delete embed.image;
  }
  return { embeds: [embed,...(mode === "all_gallery" ? gallery.slice(1).map(url => ({image:{url}})) : mode ? [] : message.embeds.slice(1).map(cleanEmbed))], ...(Array.isArray(message.components) ? { components: message.components.map(cleanComponent) } : {}),
    allowed_mentions: NO_MENTIONS };
}

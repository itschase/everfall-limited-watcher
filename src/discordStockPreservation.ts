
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

function withSoldStatus(text: string) {
  const { content, replaced } = stockLine(text);
  if (replaced) return content;
  const boundary = content.indexOf("\n");
  return boundary < 0 ? content + "\n\n**Availability:** 🔴 Sold Out" :
    content.slice(0, boundary) + "\n\n**Availability:** 🔴 Sold Out" + content.slice(boundary);
}

export function patchPublishedListingSoldOut(message: Node, id: string, portalOrigin: string): Node | null {
  if ((Number(message.flags || 0) & 32768) !== 0 && Array.isArray(message.components)) {
    const components = rewriteButtons(message.components, id, portalOrigin);
    const containers = components.filter(node => node.type === 17);
    if (containers.length !== 1) return null;
    const primary = containers[0].components?.find((node: Node) => node.type === 10 && typeof node.content === "string" &&
      /(?:^|\n)#\s/.test(node.content));
    if (!primary) return null;
    const content = withSoldStatus(primary.content);
    if (content.length > 4000) return null;
    primary.content = content;
    return { components, allowed_mentions: NO_MENTIONS };
  }
  if (!Array.isArray(message.embeds) || message.embeds.length !== 1 || !message.embeds[0]?.title) return null;
  const embed = cleanEmbed(message.embeds[0]);
  const fields: Node[] = Array.isArray(embed.fields) ? embed.fields.map((field: Node) => ({ ...field })) : [];
  const status = fields.find(field => /^(?:availability|stock status|status)$/i.test(field.name));
  if (status) status.value = "🔴 Sold Out";
  else {
    const content = withSoldStatus(embed.description || "");
    if (content.length > 4096) return null;
    embed.description = content;
  }
  if (typeof embed.url === "string" && listingLink(embed.url, id, portalOrigin, true)) embed.url = portalOrigin + "/history/" + id;
  embed.fields = fields;
  return { embeds: [embed], ...(Array.isArray(message.components) ? { components: rewriteButtons(message.components, id, portalOrigin) } : {}), allowed_mentions: NO_MENTIONS };
}

export function patchPublishedListingCheck(message: Node, id: string, portalOrigin: string, verifiedAt: number): Node | null {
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
    const { content } = stockLine(text, "🟢 In Stock");
    const pattern = /^(\*\*(?:last checked|last verified):\*\*\s*)<t:\d+:[a-zA-Z]>.*$/im;
    return pattern.test(content) ? content.replace(pattern, "$1" + time) : content + "\n\n**Last Verified:** " + time;
  };
  const restockUrl = "https://store.everfallcommunity.com/package/" + id;
  for (const component of nodes(current.components)) {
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
    for (const field of embed.fields || []) if (/^(?:availability|stock status|status)$/i.test(field.name)) field.value = "🟢 In Stock";
  }
  return current;
}

export function patchPublishedWidgetSoldOut(message: Node, id: string, portalOrigin: string, activeCount: number, checkedAt: number): Node | null {
  if (!Array.isArray(message.embeds) || message.embeds.length !== 1 || !Array.isArray(message.embeds[0]?.fields)) return null;
  const embed = cleanEmbed(message.embeds[0]);
  const history = portalOrigin + "/history/" + id;
  let changed = false;
  embed.fields = embed.fields.map((field: Node) => {
    const value = typeof field.value === "string" ? field.value : "";
    const lines = value.split("\n");
    const isDirect = (line: string) => markdownLinks(line).some(link => listingLink(link, id, portalOrigin, true));
    if (!lines.some(isDirect)) return field;
    if (/\(\d+\)$/.test(field.name || "") && field.inline !== true) {
      changed = true;
      return { ...field, name: String(field.name).replace(/\(\d+\)$/, "(" + activeCount + ")"),
        value: lines.filter(line => !isDirect(line)).join("\n") ||
          (activeCount ? "See the Watcher for current stock." : "No active limited vehicles right now.") };
    }
    if (!isDirect(lines[0])) return field;
    changed = true;
    return { ...field, value: ["🔴 **Sold Out** • [View](" + history + ")", ...lines.slice(1)].join("\n") };
  });
  if (!changed) return null;
  if (embed.timestamp) embed.timestamp = new Date(checkedAt).toISOString();
  return { embeds: [embed], ...(Array.isArray(message.components) ? { components: rewriteButtons(message.components, id, portalOrigin) } : {}), allowed_mentions: NO_MENTIONS };
}


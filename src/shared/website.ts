import {
  safePageDestination,
  normalizePageExtensions,
  type PublicContentSection,
} from "./pageSections";
import { sanitizeSiteIconKey, type SiteIconKey } from "./icons";

export type NavPlacement = "header" | "footer" | "account" | "sidebar";
export type NavAudience = "everyone" | "members" | "admin";
export interface WebsiteLink {
  id: string;
  label: string;
  url: string;
  icon: SiteIconKey;
  enabled: boolean;
  audience: NavAudience;
  placements: NavPlacement[];
  group: string;
  action?: "logout";
}
export interface WebsiteAppearance {
  width: "standard" | "wide";
  density: "standard" | "compact" | "spacious";
  typeScale: "standard" | "large";
  radius: "small" | "standard";
  header: "sticky" | "static";
  navigation: "links" | "pills";
  showAccountBanner: boolean;
  showAccountTag: boolean;
  showAccountName: boolean;
}
export interface EditorialPage {
  id: string;
  slug: string;
  title: string;
  description: string;
  enabled: boolean;
  sections: PublicContentSection[];
}
export const MONITOR_COPY = {
  title: "Store Monitoring",
  lastCheck: "Last check · {last_checked_at}",
  lastVerified: "Last verified · {last_verified_at}",
  cadence: "Checks every {check_interval}",
  waiting: "Awaiting first check",
  healthy: "Online",
  blocked: "Temporarily unavailable",
  stale: "Temporarily unavailable",
  loading: "Loading status…",
  refreshing: "Refreshing…",
  pending: "History update pending",
  noCheck: "Last check time unavailable",
  botOnline: "Bot Online",
  botOffline: "Bot Offline",
  all: "All",
  inStock: "In Stock",
  soldOut: "Sold Out",
  viewHistory: "View All Vehicles",
  retry: "Retry",
  retrying: "Retrying…",
  loadError: "Couldn’t load vehicles.",
  refreshError:
    "Couldn’t refresh the archive. Showing the last loaded vehicles.",
  noMatches: "No Matching Releases",
  noStock: "No limited vehicles are currently in stock.",
  noSoldOut: "No limited vehicle releases recorded matching this filter.",
  archiveLimit: "Showing up to the 10 most recent public drops.",
};
export type MonitorCopy = typeof MONITOR_COPY;
export interface MonitoringAppearance {
  showStatus: boolean;
  showLastCheck: boolean;
  showLastVerified: boolean;
  showCadence: boolean;
  showBot: boolean;
  showPending: boolean;
  layout: "cards" | "inline" | "stacked";
  timeZone: "local" | "America/New_York" | "UTC";
  timeFormat: "12h" | "24h";
  copy: MonitorCopy;
}
export const DEFAULT_MONITORING: MonitoringAppearance = {
  showStatus: true,
  showLastCheck: true,
  showLastVerified: true,
  showCadence: true,
  showBot: true,
  showPending: true,
  layout: "cards",
  timeZone: "America/New_York",
  timeFormat: "12h",
  copy: MONITOR_COPY,
};
export const DEFAULT_APPEARANCE: WebsiteAppearance = {
  width: "standard",
  density: "standard",
  typeScale: "standard",
  radius: "standard",
  header: "sticky",
  navigation: "links",
  showAccountBanner: true,
  showAccountTag: true,
  showAccountName: true,
};
const link = (
  id: string,
  label: string,
  url: string,
  icon: string,
  placements: NavPlacement[],
  audience: NavAudience = "everyone",
  group = "Website",
): WebsiteLink => ({
  id,
  label,
  url,
  icon: sanitizeSiteIconKey(icon, "file-text"),
  enabled: true,
  audience,
  placements,
  group,
});
export const DEFAULT_WEBSITE_LINKS: WebsiteLink[] = [
  link("home", "Home", "/", "house", ["header"]),
  link("features", "Features", "/features", "layers", ["header", "footer"]),
  link("history", "Drop History", "/history", "history", [
    "header",
    "footer",
    "account",
    "sidebar",
  ]),
  link("about", "About", "/about", "info", ["header", "footer"]),
  link(
    "dashboard",
    "Server Manager",
    "/dashboard",
    "layout-dashboard",
    ["account", "sidebar"],
    "members",
    "Your workspace",
  ),
  link(
    "changelog",
    "Changelog",
    "/changelog",
    "file-text",
    ["account", "sidebar"],
    "members",
    "Your workspace",
  ),
  link(
    "admin",
    "Admin Overview",
    "/admin",
    "shield",
    ["account", "sidebar"],
    "admin",
    "Administrator",
  ),
  ...(
    [
      ["bot", "Bot Control", "bot", "Discord & Servers"],
      ["servers", "Connected Servers", "server", "Discord & Servers"],
      ["widgets", "Status Widgets", "layout-panel-top", "Discord & Servers"],
      ["embeds", "Embed Manager", "palette", "Discord & Servers"],
      [
        "metadata",
        "Vehicle Metadata",
        "sliders-horizontal",
        "Listings & Media",
      ],
      ["images", "Image Manager", "images", "Listings & Media"],
      ["pages", "Pages", "file-text", "Website & Content"],
      ["changelog", "Release Notes", "file-text", "Website & Content"],
      ["monitor", "Store Monitoring", "activity", "Monitoring & Testing"],
      ["dispatch", "Dispatch & Deliveries", "send", "Monitoring & Testing"],
      ["testing", "Testing", "flask-conical", "Monitoring & Testing"],
    ] as const
  ).map(([path, label, icon, group]) =>
    link(
      `admin-${path}`,
      label,
      `/admin/${path}`,
      icon,
      ["sidebar"],
      "admin",
      group,
    ),
  ),
  link("terms", "Terms of Service", "/terms-of-service", "file-text", [
    "footer",
  ]),
  link("privacy", "Privacy Policy", "/privacy-policy", "shield", ["footer"]),
  {
    ...link(
      "logout",
      "Log Out",
      "",
      "log-out",
      ["account"],
      "members",
      "Account",
    ),
    action: "logout",
  },
];
export const WEBSITE_VALUES = [
  ["{site_title}", "Product title"],
  ["{check_interval}", "Expected interval"],
  ["{last_checked_at}", "Last check time"],
  ["{last_verified_at}", "Last successful verification"],
  ["{total_count}", "Public vehicle count"],
  ["{in_stock_count}", "Public in-stock count"],
  ["{sold_out_count}", "Public sold-out count"],
] as const;
export function websiteText(
  value: unknown,
  fallback = "",
  limit = 2400,
): string {
  return typeof value === "string"
    ? value
        .replace(/<[^>]*>/g, "")
        .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "")
        .trim()
        .slice(0, limit)
    : fallback;
}
export function fillWebsiteValues(
  text: string,
  values: Record<string, string | number | null | undefined>,
): string {
  return text.replace(/\{([a-z_]+)\}/g, (token, key) =>
    WEBSITE_VALUES.some(([allowed]) => allowed === token)
      ? String(values[key] ?? "—")
      : token,
  );
}
export function normalizeMonitoring(
  input?: Partial<MonitoringAppearance>,
  fallback = DEFAULT_MONITORING,
): MonitoringAppearance {
  const src = input || {};
  return {
    ...fallback,
    ...Object.fromEntries(
      (
        [
          "showStatus",
          "showLastCheck",
          "showLastVerified",
          "showCadence",
          "showBot",
          "showPending",
        ] as const
      ).map((key) => [
        key,
        typeof src[key] === "boolean" ? src[key] : fallback[key],
      ]),
    ),
    layout: ["cards", "inline", "stacked"].includes(src.layout || "")
      ? src.layout!
      : fallback.layout,
    timeZone: ["local", "America/New_York", "UTC"].includes(src.timeZone || "")
      ? src.timeZone!
      : fallback.timeZone,
    timeFormat:
      src.timeFormat === "12h" || src.timeFormat === "24h"
        ? src.timeFormat
        : fallback.timeFormat,
    copy: Object.fromEntries(
      Object.keys(MONITOR_COPY).map((key) => [
        key,
        websiteText(
          src.copy?.[key as keyof MonitorCopy],
          fallback.copy[key as keyof MonitorCopy],
          500,
        ),
      ]),
    ) as MonitorCopy,
  };
}
export function normalizeAppearance(
  input?: Partial<WebsiteAppearance>,
  fallback = DEFAULT_APPEARANCE,
): WebsiteAppearance {
  const src = input || {};
  const pick = <K extends keyof WebsiteAppearance>(
    key: K,
    options: WebsiteAppearance[K][],
  ) => (options.includes(src[key]!) ? src[key]! : fallback[key]);
  return {
    width: pick("width", ["standard", "wide"]),
    density: pick("density", ["compact", "standard", "spacious"]),
    typeScale: pick("typeScale", ["standard", "large"]),
    radius: pick("radius", ["small", "standard"]),
    header: pick("header", ["sticky", "static"]),
    navigation: pick("navigation", ["links", "pills"]),
    showAccountBanner: pick("showAccountBanner", [true, false]),
    showAccountTag: pick("showAccountTag", [true, false]),
    showAccountName: pick("showAccountName", [true, false]),
  };
}
export function normalizeWebsiteLinks(
  input: unknown,
  fallback = DEFAULT_WEBSITE_LINKS,
): WebsiteLink[] {
  if (!Array.isArray(input)) return structuredClone(fallback);
  const seen = new Set<string>();
  const links = input
    .slice(0, 48)
    .filter((item) => item && typeof item === "object")
    .map((item, index): WebsiteLink => {
      let id = websiteText(item.id, `link-${index}`, 64);
      if (seen.has(id)) id = `link-${index}-${id}`;
      seen.add(id);
      const url = safePageDestination(item.url);
      const isLegal = ["/terms-of-service", "/privacy-policy"].includes(url);
      return {
        id,
        label: websiteText(item.label, "Link", 80),
        url,
        icon: sanitizeSiteIconKey(item.icon, "file-text"),
        enabled: item.enabled !== false,
        audience:
          item.audience === "admin" || url.startsWith("/admin")
            ? "admin"
            : item.audience === "members"
              ? "members"
              : "everyone",
        group: websiteText(item.group, "Website", 80),
        ...(item.action === "logout" ? { action: "logout" as const } : {}),
        placements: isLegal
          ? ["footer"]
          : Array.isArray(item.placements)
            ? ([
                ...new Set(
                  item.placements.filter((p: unknown) =>
                    ["header", "footer", "account", "sidebar"].includes(
                      String(p),
                    ),
                  ),
                ),
              ] as NavPlacement[])
            : [],
      };
    });
  for (const id of ["privacy", "terms"]) {
    const required = DEFAULT_WEBSITE_LINKS.find((item) => item.id === id)!;
    if (
      !links.some(
        (item) =>
          item.url === required.url &&
          item.enabled &&
          item.placements.includes("footer") &&
          item.audience === "everyone",
      )
    )
      links.push(structuredClone(required));
  }
  if (
    !links.some(
      (item) =>
        item.action === "logout" &&
        item.enabled &&
        item.placements.includes("account"),
    )
  )
    links.push(structuredClone(DEFAULT_WEBSITE_LINKS.at(-1)!));
  return links;
}
export function visibleWebsiteLinks(
  links: WebsiteLink[],
  placement: NavPlacement,
  user?: { isAdmin?: boolean } | null,
) {
  return links.filter(
    (item) =>
      item.enabled &&
      item.placements.includes(placement) &&
      (item.audience === "everyone" ||
        (Boolean(user) && (item.audience !== "admin" || user?.isAdmin))),
  );
}
export function normalizeEditorialPages(
  input: unknown,
  fallback: EditorialPage[] = [],
): EditorialPage[] {
  if (!Array.isArray(input)) return fallback;
  const seen = new Set<string>();
  return input
    .slice(0, 20)
    .filter(
      (item) =>
        item &&
        typeof item === "object" &&
        /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(item.slug) &&
        item.slug.length <= 80 &&
        !seen.has(item.slug) &&
        Boolean(seen.add(item.slug)),
    )
    .map((item, i) => ({
      id: websiteText(item.id, `page-${i}`, 64),
      slug: item.slug,
      title: websiteText(item.title, "Page", 160),
      description: websiteText(item.description, "", 400),
      enabled: item.enabled !== false,
      sections:
        normalizePageExtensions({ extraSections: item.sections }, {})
          .extraSections || [],
    }));
}

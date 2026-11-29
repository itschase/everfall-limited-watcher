import { normalizeStoreCheckMinutes, STORE_MONITOR_INTERVAL_MINUTES } from "./appConfig";

export interface SiteContentConfig {
  storeCheckIntervalMinutes: number;
  footerText: string;
  showCreatorFooter: boolean;
  showCreatorContact: boolean;
  creatorContactHeading: string;
  historyHeading: string;
  historyDescription: string;
  dashboardHeading: string;
  dashboardDescription: string;
  changelogHeading: string;
  changelogDescription: string;
}

export const DEFAULT_SITE_CONTENT: SiteContentConfig = {
  storeCheckIntervalMinutes: STORE_MONITOR_INTERVAL_MINUTES,
  footerText: "Independent community utility. Not affiliated with or endorsed by Everfall or Tebex.",
  showCreatorFooter: true, showCreatorContact: true, creatorContactHeading: "Contact",
  historyHeading: "Vehicle History", historyDescription: "Browse recorded vehicles and their latest known availability.",
  dashboardHeading: "Server Manager", dashboardDescription: "Manage notifications, widgets and automation.",
  changelogHeading: "Changelog", changelogDescription: "Features, improvements and fixes.",
};

export function normalizeSiteContent(input?: Partial<SiteContentConfig>, fallback = DEFAULT_SITE_CONTENT): SiteContentConfig {
  const result = { ...fallback };
  for (const key of Object.keys(DEFAULT_SITE_CONTENT) as (keyof SiteContentConfig)[]) {
    const value = input?.[key];
    if (key === "storeCheckIntervalMinutes") result[key] = normalizeStoreCheckMinutes(value, fallback[key]);
    else if (typeof DEFAULT_SITE_CONTENT[key] === "boolean") (result as any)[key] = typeof value === "boolean" ? value : fallback[key];
    else (result as any)[key] = typeof value === "string" ? value.replace(/<[^>]*>/g, "").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "").trim().slice(0, key === "footerText" ? 1200 : 400) : fallback[key];
  }
  return result;
}

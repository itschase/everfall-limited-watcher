import { sanitizeSiteIconKey, SiteIconKey } from "./icons";

export interface PublicContentSection {
  after?: string;
  kind?: "text" | "monitoring" | "cadence" | "statistics" | "latest_drops";
  id: string;
  title: string;
  body: string;
  icon: SiteIconKey;
  enabled: boolean;
  buttonLabel: string;
  buttonUrl: string;
  alignment: "left" | "center";
  style: "subtle" | "bordered" | "elevated";
  spacing: "compact" | "standard" | "spacious";
  contentWidth?: "standard" | "wide";
  iconSize?: "small" | "medium" | "large";
  buttonStyle?: "outline" | "primary";
}
export interface PublicPageExtensions {
  sectionText?: Record<string, string>;
  extraSections?: PublicContentSection[];
  primaryCtaUrl?: string;
  secondaryCtaUrl?: string;
}
export function safePageDestination(input: unknown): string {
  if (typeof input !== "string") return "";
  const value = input.trim().slice(0, 1000);
  if (/^\/(?!\/)/.test(value) && !/[\\\u0000-\u0020]/.test(value)) return value;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password
      ? url.href
      : "";
  } catch {
    return "";
  }
}
const text = (value: unknown, limit: number) =>
  typeof value === "string"
    ? value
        .replace(/<[^>]*>/g, "")
        .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "")
        .trim()
        .slice(0, limit)
    : "";
export function normalizePageExtensions(
  input: PublicPageExtensions,
  fallback: PublicPageExtensions,
): PublicPageExtensions {
  const sections = Array.isArray(input.extraSections)
    ? input.extraSections
    : fallback.extraSections || [];
  const ids = new Set<string>();
  const sourceText = input.sectionText && typeof input.sectionText === "object" ? input.sectionText : fallback.sectionText || {};
  return {
    sectionText: Object.fromEntries(Object.entries(sourceText).slice(0, 100).filter(([key, value]) => key.length <= 64 && typeof value === "string").map(([key, value]) => [key, text(value, 2400)])),
    primaryCtaUrl: safePageDestination(
      input.primaryCtaUrl ?? fallback.primaryCtaUrl,
    ),
    secondaryCtaUrl: safePageDestination(
      input.secondaryCtaUrl ?? fallback.secondaryCtaUrl,
    ),
    extraSections: sections
      .slice(0, 16)
      .filter((item) => item && typeof item === "object")
      .map((item, index) => {
        let id = text(item.id, 64) || `section-${index}`;
        if (ids.has(id)) id = `${id.slice(0, 50)}-${index}`;
        ids.add(id);
        return {
          id,
          after: text(item.after, 80) || "end",
          kind: ["monitoring", "cadence", "statistics", "latest_drops"].includes(item.kind || "") ? item.kind : "text",
          title: text(item.title, 160),
          body: text(item.body, 2400),
          icon: sanitizeSiteIconKey(item.icon, "none"),
          enabled: item.enabled !== false,
          buttonLabel: text(item.buttonLabel, 60),
          buttonUrl: safePageDestination(item.buttonUrl),
          alignment: item.alignment === "center" ? "center" : "left",
          style: ["bordered", "elevated"].includes(item.style)
            ? item.style
            : "subtle",
          spacing: ["compact", "spacious"].includes(item.spacing)
            ? item.spacing
            : "standard",
          contentWidth: item.contentWidth === "wide" ? "wide" : "standard",
          iconSize:
            item.iconSize === "small" || item.iconSize === "large"
              ? item.iconSize
              : "medium",
          buttonStyle: item.buttonStyle === "primary" ? "primary" : "outline",
        } as PublicContentSection;
      }),
  };
}

export function orderedPageSections(builtins: readonly string[], sections: PublicContentSection[] = []) {
  const result = sections.filter(item => item.after === "start").map(item => `extra:${item.id}`);
  for (const key of builtins) { result.push(key); result.push(...sections.filter(item => item.after === key).map(item => `extra:${item.id}`)); }
  result.push(...sections.filter(item => item.after !== "start" && !builtins.includes(item.after || "end")).map(item => `extra:${item.id}`));
  return result;
}

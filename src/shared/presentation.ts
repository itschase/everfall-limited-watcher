import { homeCommunityInviteOverride } from "./platformServer";
import { PUBLIC_SECTION_COPY } from "./publicSectionCopy";
import { DEFAULT_SITE_CONTENT, normalizeSiteContent, SiteContentConfig } from "./siteContent";
import { DEFAULT_LEGAL_CONTENT, normalizeLegalPageContent } from "./legalContent";
import { refreshPublicCopy } from "./publicCopy";
import { normalizePageExtensions, PublicPageExtensions } from "./pageSections";
import {
  CHECK_INTERVAL_LABEL,
  formatScheduledCadence,
  refreshStoreMonitorCadenceCopy,
  DEFAULT_PUBLIC_ORIGIN,
  STORE_CATEGORY_URL as SHARED_STORE_CATEGORY_URL,
  STORE_HOME_URL as SHARED_STORE_HOME_URL,
} from "./appConfig";
import {
  DEFAULT_FEATURE_ORDER,
  EmojiReference,
  ListingSourceInput,
  resolveListingPresentation,
  sortAndFilterFeatures,
  VehicleFeature,
  VehicleMetadataOverride,
} from "./features";
import {
  neutralizeDiscordMentions,
  resolveTemplateVariables,
  TemplateVariableValues,
} from "./variables";
import { sanitizeSiteIconKey, SiteIconKey } from "./icons";

export type DiscordEmojiRef = EmojiReference;

export type TemplateSectionCondition =
  | "always"
  | "in_stock_only"
  | "sold_out_only"
  | "when_features_present"
  | "when_trading_present"
  | "when_delivery_present"
  | "when_in_stock_any"
  | "when_all_sold_out";

export interface TemplateCustomSection {
  id: string;
  title: string;
  content: string;
  enabled: boolean;
  condition: TemplateSectionCondition;
  inline?: boolean;
}

export type AnnouncementSectionKey =
  | "header"
  | "status"
  | "features"
  | "description"
  | "trading_delivery"
  | "timestamps"
  | "custom_sections";

export const DEFAULT_ANNOUNCEMENT_SECTION_ORDER: AnnouncementSectionKey[] = [
  "header",
  "status",
  "features",
  "description",
  "trading_delivery",
  "timestamps",
  "custom_sections",
];

export type WidgetSectionKey =
  | "subtitle"
  | "intro"
  | "timestamps"
  | "stale_warning"
  | "custom_sections";

export const DEFAULT_WIDGET_SECTION_ORDER: WidgetSectionKey[] = [
  "subtitle",
  "intro",
  "timestamps",
  "stale_warning",
  "custom_sections",
];

export interface AnnouncementTemplate {
  accentColor: string;
  titlePrefix: string;
  titleEmoji?: DiscordEmojiRef | null;
  availabilityHeading: string;
  statusLabel: string;
  statusEmoji?: DiscordEmojiRef | null;
  descriptionMode: "short_summary" | "full_description" | "custom";
  customDescription: string;
  showFeatures: boolean;
  featureOrder: string[];
  featureStyle: "inline_badges" | "bullet_list";
  showTradingInfo: boolean;
  tradingLabel?: string;
  showDeliveryInfo: boolean;
  deliveryLabel?: string;
  showDetectionTime: boolean;
  firstDetectedLabel?: string;
  showLastVerified: boolean;
  lastVerifiedLabel?: string;
  showSoldOutTime: boolean;
  soldOutLabel?: string;
  sectionOrder?: AnnouncementSectionKey[];
  customSections?: TemplateCustomSection[];
  galleryMode: "all_gallery" | "full_gallery" | "primary_only" | "custom_slot" | "widget_slot" | "generated_banner" | "none";
  primaryImageSlot: number;
  footerText: string;
  footerEmoji?: DiscordEmojiRef | null;
  showStoreButton: boolean;
  storeButtonLabel: string;
  storeButtonEmoji?: DiscordEmojiRef | null;
  storeButtonUrlMode: "listing" | "category" | "store_home" | "website" | "custom";
  customButtonUrl?: string;
  showSecondaryButton?: boolean;
  secondaryButtonLabel?: string;
  secondaryButtonUrlMode?: "listing" | "category" | "store_home" | "website" | "custom";
  secondaryCustomButtonUrl?: string;
}

export type WidgetGalleryMode = Exclude<AnnouncementTemplate["galleryMode"], "full_gallery">;

export function getWidgetGalleryMode(tpl: Pick<WidgetTemplateConfig, "showFeaturedImage" | "featuredImageSlot" | "galleryMode">): WidgetGalleryMode {
  if (tpl.showFeaturedImage === false) return "none";
  return tpl.galleryMode ?? "widget_slot";
}

export interface WidgetTemplateConfig {
  id: string;
  name: string;
  title: string;
  titleEmoji?: DiscordEmojiRef | null;
  subtitle: string;
  introMessage: string;
  accentColor: string;
  inStockColor: string;
  soldOutColor: string;
  useDynamicStockColor: boolean;
  inStockLabel: string;
  soldOutLabel: string;
  inStockEmoji?: DiscordEmojiRef | null;
  soldOutEmoji?: DiscordEmojiRef | null;
  featuredImageSlot: number;
  galleryMode?: WidgetGalleryMode;
  showFeaturedImage: boolean;
  vehicleCount: number;
  vehicleOrdering: "newest_first" | "in_stock_first";
  showActiveSummary: boolean;
  activeSummaryHeading: string;
  showFeatures: boolean;
  featureOrder: string[];
  featureLabelOverrides: Record<string, string>;
  hiddenFeatureKeys: string[];
  // Independent timestamp & monitoring toggles + editable labels
  showLastStoreCheck?: boolean;
  lastStoreCheckLabel?: string;
  showLastVerifiedStock?: boolean;
  lastVerifiedStockLabel?: string;
  showMonitorState?: boolean;
  monitorStateLabel?: string;
  showLastUpdated?: boolean;
  lastUpdatedLabel?: string;
  showEmbedTimestamp?: boolean;
  // Backward-compatible summary flag (derived automatically when independent toggles are present)
  showTimestamps: boolean;
  showStaleWarning: boolean;
  staleWarningText: string;
  sectionOrder?: WidgetSectionKey[];
  customSections?: TemplateCustomSection[];
  emptyStateMessage: string;
  footerText: string;
  footerEmoji?: DiscordEmojiRef | null;
  viewButtonLabel: string;
  showButtonsRow: boolean;
  websiteButtonLabel: string;
  websiteButtonEmoji?: DiscordEmojiRef | null;
  storeButtonLabel: string;
  storeButtonEmoji?: DiscordEmojiRef | null;
  customStoreButtonUrl?: string;
}

export type HeroAnimationStyle =
  | "none"
  | "soft_reveal"
  | "float_down"
  | "fade_slide"
  | "character_reveal"
  | "word_stagger"
  | "decrypting_text";

export interface HeroMessageItem {
  id: string;
  text: string;
  highlightText?: string;
  subtext?: string;
  enabled: boolean;
  isDefault?: boolean;
}

export interface HeroAppearance {
  gradientStart: string;
  gradientEnd: string;
  gradientAngle: number;
  backgroundMotion: "none" | "drift";
  textWeight: "semibold" | "bold" | "extra-bold";
  highlightColor: string;
}

export const DEFAULT_HERO_APPEARANCE: HeroAppearance = {
  gradientStart: "#12352b",
  gradientEnd: "#09090b",
  gradientAngle: 155,
  backgroundMotion: "none",
  textWeight: "extra-bold",
  highlightColor: "#d9f5e8",
};

export function normalizeHeroAppearance(
  input?: Partial<HeroAppearance> | null,
  fallback: HeroAppearance = DEFAULT_HERO_APPEARANCE,
): HeroAppearance {
  const hex = (value: unknown, defaultValue: string) =>
    typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value) ? value.toLowerCase() : defaultValue;
  return {
    gradientStart: hex(input?.gradientStart, fallback.gradientStart),
    gradientEnd: hex(input?.gradientEnd, fallback.gradientEnd),
    gradientAngle: typeof input?.gradientAngle === "number" && Number.isFinite(input.gradientAngle)
      ? Math.min(360, Math.max(0, Math.round(input.gradientAngle))) : fallback.gradientAngle,
    backgroundMotion: input?.backgroundMotion === "none" || input?.backgroundMotion === "drift"
      ? input.backgroundMotion : fallback.backgroundMotion,
    textWeight: input?.textWeight === "semibold" || input?.textWeight === "bold" || input?.textWeight === "extra-bold"
      ? input.textWeight : fallback.textWeight,
    highlightColor: hex(input?.highlightColor, fallback.highlightColor),
  };
}

export interface HeroConfig {
  version: number;
  appearance?: HeroAppearance;
  autoRotate: boolean;
  intervalMs: number;
  animationStyle: HeroAnimationStyle;
  durationMs: number;
  delayMs: number;
  fontSizePreset: "compact" | "standard" | "display";
  secondaryDescription: string;
  messages: HeroMessageItem[];
}

export interface EditableFeatureCard {
  id: string;
  title: string;
  description: string;
  icon?: SiteIconKey;
  enabled?: boolean;
}

export interface EditableTextSection {
  id: string;
  heading: string;
  body: string;
  icon?: SiteIconKey;
  enabled?: boolean;
  locked?: boolean;
}

export type PageLayoutSpacing = "compact" | "standard" | "spacious";
export type PageSectionAlignment = "left" | "center";
export type PageSurfaceStyle = "elevated" | "subtle" | "bordered";

export type HomeSectionKey =
  | "hero"
  | "telemetry"
  | "community"
  | "listings"
  | "features"
  | "slash_commands";

export const DEFAULT_HOME_SECTION_ORDER: HomeSectionKey[] = [
  "hero",
  "telemetry",
  "community",
  "listings",
  "features",
  "slash_commands",
];

export type FeaturesSectionKey =
  | "header"
  | "previews"
  | "workflow"
  | "metadata_demo"
  | "galleries"
  | "widget_showcase"
  | "archive_showcase"
  | "server_controls"
  | "capabilities"
  | "slash_commands"
  | "cta";

export const DEFAULT_FEATURES_SECTION_ORDER: FeaturesSectionKey[] = [
  "header",
  "previews",
  "workflow",
  "metadata_demo",
  "galleries",
  "widget_showcase",
  "archive_showcase",
  "server_controls",
  "capabilities",
  "slash_commands",
  "cta",
];

export type AboutSectionKey =
  | "header"
  | "mission"
  | "workflow"
  | "architecture_disclaimer";

export const DEFAULT_ABOUT_SECTION_ORDER: AboutSectionKey[] = [
  "header",
  "mission",
  "workflow",
  "architecture_disclaimer",
];

export interface HomePageContentConfig extends PublicPageExtensions {
  showHeroBadge?: boolean;
  heroBadgeIcon?: SiteIconKey;
  heroBadgeStyle?: "subtle" | "outline" | "solid";
  showScheduledCheck?: boolean;
  /** Legacy display fields; normalized to the saved Shared-content cadence. */
  scheduledCheckMode?: "automatic" | "custom";
  scheduledCheckLabel?: string;
  scheduledCheckMinutes?: number;
  showHero?: boolean;
  showTelemetry?: boolean;
  showCommunity?: boolean;
  communityCtaUrl?: string;
  showListingsSection?: boolean;
  showFeaturesSection?: boolean;
  showSlashCommands?: boolean;
  badgeText: string;
  primaryCtaLabel?: string;
  sectionBadge: string;
  sectionTitle: string;
  sectionSubtitle: string;
  featuresCtaLabel: string;
  archiveEmptyTitle: string;
  archiveEmptyDescription: string;
  featureColumns?: 2 | 3;
  spacingPreset?: PageLayoutSpacing;
  sectionAlignment?: PageSectionAlignment;
  surfaceStyle?: PageSurfaceStyle;
  sectionOrder?: HomeSectionKey[];
  featureCards?: EditableFeatureCard[];
}

export interface FeaturesPageContentConfig extends PublicPageExtensions {
  showHeader?: boolean;
  showPreviews?: boolean;
  showWorkflow?: boolean;
  showMetadataDemo?: boolean;
  showGalleries?: boolean;
  showWidgetShowcase?: boolean;
  showArchiveShowcase?: boolean;
  showServerControls?: boolean;
  showCapabilities?: boolean;
  showSlashCommands?: boolean;
  showCta?: boolean;
  badgeText: string;
  heading: string;
  subheading: string;
  primaryCtaLabel: string;
  secondaryCtaLabel: string;
  primaryCtaIcon?: SiteIconKey;
  secondaryCtaIcon?: SiteIconKey;
  capabilitiesHeading: string;
  capabilitiesSubheading: string;
  capabilitiesColumns?: 2 | 3;
  capabilities: EditableFeatureCard[];
  previewsHeading: string;
  previewsSubheading: string;
  workflowHeading: string;
  workflowSubheading: string;
  workflowSteps?: EditableFeatureCard[];
  ctaTitle: string;
  ctaDescription: string;
  spacingPreset?: PageLayoutSpacing;
  sectionAlignment?: PageSectionAlignment;
  surfaceStyle?: PageSurfaceStyle;
  sectionOrder?: FeaturesSectionKey[];
}

export interface AboutPageContentConfig extends PublicPageExtensions {
  showHeader?: boolean;
  showMission?: boolean;
  showWorkflow?: boolean;
  showArchitecture?: boolean;
  showDisclaimer?: boolean;
  badgeText: string;
  heading: string;
  subheading: string;
  missionHeading: string;
  missionBody: string;
  missionIcon?: SiteIconKey;
  workflowHeading: string;
  workflowColumns?: 2 | 3;
  workflowSteps: EditableFeatureCard[];
  architectureHeading: string;
  architectureBody: string;
  architectureIcon?: SiteIconKey;
  disclaimerHeading: string;
  disclaimerBody: string;
  disclaimerIcon?: SiteIconKey;
  primaryCtaLabel: string;
  secondaryCtaLabel: string;
  spacingPreset?: PageLayoutSpacing;
  sectionAlignment?: PageSectionAlignment;
  surfaceStyle?: PageSurfaceStyle;
  sectionOrder?: AboutSectionKey[];
}

export interface LegalPageContentConfig {
  notificationSourceHeading?: string;
  notificationSourceNotice?: string;
  notificationHeading?: string;
  notificationNotice?: string;
  signInHeading?: string;
  signInNotice?: string;
  deliveryHeading?: string;
  deliveryNotice?: string;
  publicationHeading?: string;
  publicationNotice?: string;
  contentVersion?: number;
  operatorCountry?: string;
  contactUrl?: string;
  contactText?: string;
  contactHeading?: string;
  showHeader?: boolean;
  showSections?: boolean;
  showContact?: boolean;
  badgeText: string;
  heading: string;
  subheading: string;
  effectiveDate: string;
  operatorName: string;
  contactEmail: string;
  spacingPreset?: PageLayoutSpacing;
  sectionAlignment?: PageSectionAlignment;
  sections: EditableTextSection[];
}

export interface SitePagesConfig {
  site: SiteContentConfig;
  home: HomePageContentConfig;
  features: FeaturesPageContentConfig;
  about: AboutPageContentConfig;
  privacy: LegalPageContentConfig;
  terms: LegalPageContentConfig;
}

export interface PresentationConfigBundle {
  version: number;
  updatedAt: number;
  updatedBy?: string;
  announcements: {
    inStock: AnnouncementTemplate;
    soldOut: AnnouncementTemplate;
  };
  widgetDefault: WidgetTemplateConfig;
  widgetTemplates: WidgetTemplateConfig[];
  hero: HeroConfig;
  pages?: SitePagesConfig;
  recentEmojis: DiscordEmojiRef[];
}

export function buildDiscordTemplateSavePayload(
  bundle: PresentationConfigBundle,
  refreshWidgets: boolean,
) {
  // Website drafts and hero settings are edited and published separately.
  return {
    announcements: bundle.announcements,
    widgetDefault: bundle.widgetDefault,
    widgetTemplates: bundle.widgetTemplates,
    recentEmojis: bundle.recentEmojis,
    refreshWidgets,
  };
}

export const STORE_CATEGORY_URL = SHARED_STORE_CATEGORY_URL;
export const STORE_HOME_URL = SHARED_STORE_HOME_URL;

export const DEFAULT_IN_STOCK_TEMPLATE: AnnouncementTemplate = {
  accentColor: "#F59E0B",
  titlePrefix: "Limited Edition Drop:",
  titleEmoji: {
    kind: "custom",
    id: "1571981507973746868",
    name: "everfall",
    source: "application",
  },
  availabilityHeading: "Availability",
  statusLabel: "In Stock",
  statusEmoji: { kind: "unicode", name: "🟢", source: "unicode" },
  descriptionMode: "full_description",
  customDescription: "{short_description}\n\n{features}",
  showFeatures: true,
  featureOrder: [...DEFAULT_FEATURE_ORDER],
  featureStyle: "inline_badges",
  showTradingInfo: true,
  tradingLabel: "Trading",
  showDeliveryInfo: true,
  deliveryLabel: "Delivery",
  showDetectionTime: true,
  firstDetectedLabel: "First Detected",
  showLastVerified: true,
  lastVerifiedLabel: "Last Verified",
  showSoldOutTime: false,
  soldOutLabel: "Confirmed Sold Out",
  sectionOrder: [...DEFAULT_ANNOUNCEMENT_SECTION_ORDER],
  customSections: [],
  galleryMode: "all_gallery",
  primaryImageSlot: 0,
  footerText: "Everfall Limited Watcher • Verified Drop Alert",
  footerEmoji: null,
  showStoreButton: true,
  storeButtonLabel: "View Package on Everfall",
  storeButtonEmoji: {
    kind: "custom",
    id: "1571981507973746868",
    name: "everfall",
    source: "application",
  },
  storeButtonUrlMode: "listing",
  customButtonUrl: "",
  showSecondaryButton: false,
  secondaryButtonLabel: "View Archive Portal",
  secondaryButtonUrlMode: "website",
  secondaryCustomButtonUrl: "",
};

export const DEFAULT_SOLD_OUT_TEMPLATE: AnnouncementTemplate = {
  accentColor: "#DC2626",
  titlePrefix: "Sold Out:",
  titleEmoji: { kind: "unicode", name: "🔴", source: "unicode" },
  availabilityHeading: "Status",
  statusLabel: "Sold Out",
  statusEmoji: { kind: "unicode", name: "⛔", source: "unicode" },
  descriptionMode: "short_summary",
  customDescription: "{short_description}",
  showFeatures: true,
  featureOrder: [...DEFAULT_FEATURE_ORDER],
  featureStyle: "inline_badges",
  showTradingInfo: true,
  tradingLabel: "Trading",
  showDeliveryInfo: false,
  deliveryLabel: "Delivery",
  showDetectionTime: true,
  firstDetectedLabel: "First Detected",
  showLastVerified: true,
  lastVerifiedLabel: "Last Verified",
  showSoldOutTime: true,
  soldOutLabel: "Confirmed Sold Out",
  sectionOrder: [...DEFAULT_ANNOUNCEMENT_SECTION_ORDER],
  customSections: [],
  galleryMode: "all_gallery",
  primaryImageSlot: 0,
  footerText: "Everfall Limited Watcher • Archived Sold Out Listing",
  footerEmoji: null,
  showStoreButton: true,
  storeButtonLabel: "Open Everfall Store",
  storeButtonEmoji: null,
  storeButtonUrlMode: "store_home",
  customButtonUrl: "",
  showSecondaryButton: false,
  secondaryButtonLabel: "View Archive Portal",
  secondaryButtonUrlMode: "website",
  secondaryCustomButtonUrl: "",
};

export const DEFAULT_WIDGET_TEMPLATE: WidgetTemplateConfig = {
  id: "default",
  name: "Default Store Status Widget",
  title: "Everfall Limited Watcher — Live Store Status",
  titleEmoji: {
    kind: "custom",
    id: "1571981507973746868",
    name: "everfall",
    source: "application",
  },
  subtitle: "Automated storefront availability & recent limited drops",
  introMessage: "",
  accentColor: "#10B981",
  inStockColor: "#10B981",
  soldOutColor: "#52525B",
  useDynamicStockColor: true,
  inStockLabel: "In Stock",
  soldOutLabel: "Sold Out",
  inStockEmoji: { kind: "unicode", name: "🟢", source: "unicode" },
  soldOutEmoji: { kind: "unicode", name: "🔴", source: "unicode" },
  featuredImageSlot: 3,
  showFeaturedImage: true,
  vehicleCount: 3,
  vehicleOrdering: "newest_first",
  showActiveSummary: true,
  activeSummaryHeading: "Active Listings",
  showFeatures: true,
  featureOrder: [...DEFAULT_FEATURE_ORDER],
  featureLabelOverrides: {},
  hiddenFeatureKeys: [],
  showLastStoreCheck: true,
  lastStoreCheckLabel: "Last Store Check",
  showLastVerifiedStock: true,
  lastVerifiedStockLabel: "Last Verified Stock",
  showMonitorState: true,
  monitorStateLabel: "Monitor State",
  showLastUpdated: true,
  lastUpdatedLabel: "Widget Last Updated",
  showEmbedTimestamp: true,
  showTimestamps: true,
  showStaleWarning: true,
  staleWarningText: "Latest store check could not verify live stock; showing last verified history.",
  sectionOrder: [...DEFAULT_WIDGET_SECTION_ORDER],
  customSections: [],
  emptyStateMessage: "No limited vehicles have been recorded in the store catalog yet.",
  footerText: "Everfall Limited Watcher • Live Status Widget",
  footerEmoji: null,
  viewButtonLabel: "View",
  showButtonsRow: true,
  websiteButtonLabel: "Live Archive",
  websiteButtonEmoji: null,
  storeButtonLabel: "Everfall Store",
  storeButtonEmoji: null,
  customStoreButtonUrl: "",
};

export const DEFAULT_HERO_CONFIG: HeroConfig = {
  version: 1,
  autoRotate: true,
  intervalMs: 5500,
  animationStyle: "soft_reveal",
  durationMs: 650,
  delayMs: 60,
  fontSizePreset: "standard",
  secondaryDescription:
    "Follow limited vehicles, browse their history and configure Discord alerts.",
  messages: [
    {
      id: "hero-default",
      text: "Follow Everfall’s",
      highlightText: "Limited Drop",
      subtext:
        "Follow limited vehicles, browse their history and configure Discord alerts.",
      enabled: true,
      isDefault: true,
    },
    {
      id: "hero-verified",
      text: "Recorded Availability &",
      highlightText: "Discord Alerts",
      subtext:
        "See the latest recorded availability and keep Discord announcements updated.",
      enabled: true,
      isDefault: false,
    },
    {
      id: "hero-archive",
      text: "Complete Limited Vehicle",
      highlightText: "Drop Archive",
      subtext:
        "Browse recorded releases, vehicle details and saved photos.",
      enabled: true,
      isDefault: false,
    },
  ],
};

function normalizeSectionOrder<T extends string>(
  incoming: unknown,
  defaults: readonly T[]
): T[] {
  const validSet = new Set<string>(defaults);
  const seen = new Set<T>();
  const out: T[] = [];
  if (Array.isArray(incoming)) {
    for (const item of incoming) {
      const s = String(item || "") as T;
      if (validSet.has(s) && !seen.has(s)) {
        seen.add(s);
        out.push(s);
      }
    }
  }
  for (const def of defaults) {
    if (!seen.has(def)) out.push(def);
  }
  return out;
}

function normalizeHomeSectionOrder(incoming: unknown): HomeSectionKey[] {
  const order = normalizeSectionOrder(incoming, DEFAULT_HOME_SECTION_ORDER);
  if (Array.isArray(incoming) && !incoming.includes("community")) {
    order.splice(order.indexOf("community"), 1);
    const hero = order.indexOf("hero");
    const afterHero = order[hero + 1] === "telemetry" ? hero + 2 : hero + 1;
    order.splice(afterHero, 0, "community");
  }
  return order;
}

const VALID_SECTION_CONDITIONS = new Set<TemplateSectionCondition>([
  "always",
  "in_stock_only",
  "sold_out_only",
  "when_features_present",
  "when_trading_present",
  "when_delivery_present",
  "when_in_stock_any",
  "when_all_sold_out",
]);

export function normalizeCustomSections(raw: unknown): TemplateCustomSection[] {
  if (!Array.isArray(raw)) return [];
  const out: TemplateCustomSection[] = [];
  for (let i = 0; i < Math.min(raw.length, 8); i++) {
    const item = raw[i];
    if (!item || typeof item !== "object") continue;
    const obj = item as Record<string, unknown>;
    const title = String(obj.title || "").trim().slice(0, 80);
    const content = String(obj.content || "").trim().slice(0, 1000);
    if (!title && !content) continue;
    const conditionRaw = String(obj.condition || "always") as TemplateSectionCondition;
    out.push({
      id: String(obj.id || `section-${i + 1}`).trim().slice(0, 48),
      title,
      content,
      enabled: obj.enabled !== false,
      condition: VALID_SECTION_CONDITIONS.has(conditionRaw) ? conditionRaw : "always",
      inline: Boolean(obj.inline),
    });
  }
  return out;
}

export function normalizeAnnouncementTemplate(
  incoming?: Partial<AnnouncementTemplate> | null,
  fallback: AnnouncementTemplate = DEFAULT_IN_STOCK_TEMPLATE
): AnnouncementTemplate {
  const base = fallback;
  const merged = incoming && typeof incoming === "object" ? { ...base, ...incoming } : { ...base };
  return {
    ...merged,
    tradingLabel: String(merged.tradingLabel || base.tradingLabel || "Trading").trim().slice(0, 50) || "Trading",
    deliveryLabel: String(merged.deliveryLabel || base.deliveryLabel || "Delivery").trim().slice(0, 50) || "Delivery",
    firstDetectedLabel:
      String(merged.firstDetectedLabel || base.firstDetectedLabel || "First Recorded").trim().slice(0, 50) ||
      "First Recorded",
    lastVerifiedLabel:
      String(merged.lastVerifiedLabel || base.lastVerifiedLabel || "Last Checked").trim().slice(0, 50) ||
      "Last Checked",
    soldOutLabel:
      String(merged.soldOutLabel || base.soldOutLabel || "Confirmed Sold Out").trim().slice(0, 50) ||
      "Confirmed Sold Out",
    featureOrder:
      Array.isArray(merged.featureOrder) && merged.featureOrder.length > 0
        ? merged.featureOrder
        : [...base.featureOrder],
    sectionOrder: normalizeSectionOrder(merged.sectionOrder, DEFAULT_ANNOUNCEMENT_SECTION_ORDER),
    customSections: normalizeCustomSections(merged.customSections),
    customButtonUrl: typeof merged.customButtonUrl === "string" ? merged.customButtonUrl.trim().slice(0, 300) : "",
    showSecondaryButton: Boolean(merged.showSecondaryButton),
    secondaryButtonLabel:
      typeof merged.secondaryButtonLabel === "string"
        ? merged.secondaryButtonLabel.trim().slice(0, 80)
        : base.secondaryButtonLabel || "View Archive Portal",
    secondaryButtonUrlMode:
      merged.secondaryButtonUrlMode === "listing" ||
      merged.secondaryButtonUrlMode === "category" ||
      merged.secondaryButtonUrlMode === "store_home" ||
      merged.secondaryButtonUrlMode === "website" ||
      merged.secondaryButtonUrlMode === "custom"
        ? merged.secondaryButtonUrlMode
        : base.secondaryButtonUrlMode || "website",
    secondaryCustomButtonUrl:
      typeof merged.secondaryCustomButtonUrl === "string"
        ? merged.secondaryCustomButtonUrl.trim().slice(0, 300)
        : "",
  };
}

export function normalizeWidgetTemplateConfig(
  incoming?: Partial<WidgetTemplateConfig> | null,
  fallback: WidgetTemplateConfig = DEFAULT_WIDGET_TEMPLATE
): WidgetTemplateConfig {
  const base = fallback;
  const raw = incoming && typeof incoming === "object" ? incoming : {};
  const hasExplicitIndependent =
    typeof raw.showLastStoreCheck === "boolean" ||
    typeof raw.showLastVerifiedStock === "boolean" ||
    typeof raw.showMonitorState === "boolean" ||
    typeof raw.showLastUpdated === "boolean";

  const legacyAllOn = raw.showTimestamps !== undefined ? raw.showTimestamps !== false : base.showTimestamps !== false;

  const showLastStoreCheck =
    typeof raw.showLastStoreCheck === "boolean"
      ? raw.showLastStoreCheck
      : hasExplicitIndependent
        ? base.showLastStoreCheck !== false
        : legacyAllOn;
  const showLastVerifiedStock =
    typeof raw.showLastVerifiedStock === "boolean"
      ? raw.showLastVerifiedStock
      : hasExplicitIndependent
        ? base.showLastVerifiedStock !== false
        : legacyAllOn;
  const showMonitorState =
    typeof raw.showMonitorState === "boolean"
      ? raw.showMonitorState
      : hasExplicitIndependent
        ? base.showMonitorState !== false
        : legacyAllOn;
  const showLastUpdated =
    typeof raw.showLastUpdated === "boolean"
      ? raw.showLastUpdated
      : hasExplicitIndependent
        ? base.showLastUpdated !== false
        : legacyAllOn;
  const showEmbedTimestamp =
    typeof raw.showEmbedTimestamp === "boolean"
      ? raw.showEmbedTimestamp
      : base.showEmbedTimestamp !== false;

  const showTimestamps = Boolean(
    showLastStoreCheck || showLastVerifiedStock || showMonitorState || showLastUpdated
  );

  return {
    ...base,
    ...raw,
    ...(raw.galleryMode !== undefined ? { galleryMode: ["all_gallery","primary_only","custom_slot","widget_slot","generated_banner","none"].includes(raw.galleryMode) ? raw.galleryMode : undefined } : {}),
    featureOrder:
      Array.isArray(raw.featureOrder) && raw.featureOrder.length > 0
        ? raw.featureOrder
        : [...base.featureOrder],
    featureLabelOverrides: raw.featureLabelOverrides || base.featureLabelOverrides || {},
    hiddenFeatureKeys: Array.isArray(raw.hiddenFeatureKeys)
      ? raw.hiddenFeatureKeys
      : [...(base.hiddenFeatureKeys || [])],
    showLastStoreCheck,
    lastStoreCheckLabel:
      String(raw.lastStoreCheckLabel ?? base.lastStoreCheckLabel ?? "Last Store Check").trim().slice(0, 60) ||
      "Last Store Check",
    showLastVerifiedStock,
    lastVerifiedStockLabel:
      String(raw.lastVerifiedStockLabel ?? base.lastVerifiedStockLabel ?? "Last Verified Stock")
        .trim()
        .slice(0, 60) || "Last Verified Stock",
    showMonitorState,
    monitorStateLabel:
      String(raw.monitorStateLabel ?? base.monitorStateLabel ?? "Monitor State").trim().slice(0, 60) ||
      "Monitor State",
    showLastUpdated,
    lastUpdatedLabel:
      String(raw.lastUpdatedLabel ?? base.lastUpdatedLabel ?? "Widget Last Updated").trim().slice(0, 60) ||
      "Widget Last Updated",
    showEmbedTimestamp,
    showTimestamps,
    sectionOrder: normalizeSectionOrder(raw.sectionOrder, DEFAULT_WIDGET_SECTION_ORDER),
    customSections: normalizeCustomSections(raw.customSections),
    customStoreButtonUrl:
      typeof raw.customStoreButtonUrl === "string" ? raw.customStoreButtonUrl.trim().slice(0, 300) : "",
  };
}

export const DEFAULT_SITE_PAGES_CONFIG: SitePagesConfig = {
  site: DEFAULT_SITE_CONTENT,
  home: {
    sectionText: { ...PUBLIC_SECTION_COPY.home },
    showHero: true,
    showTelemetry: true,
    showCommunity: true,
    showListingsSection: true,
    showFeaturesSection: true,
    showSlashCommands: true,
    badgeText: "Independent Everfall Community Monitor",
    primaryCtaLabel: "Add to Discord",
    sectionBadge: "Limited Vehicles Archive",
    sectionTitle: "Recent Limited Vehicles",
    sectionSubtitle:
      "Browse recent vehicles and their latest recorded availability.",
    featuresCtaLabel: "Explore Features",
    archiveEmptyTitle: "No Limited Releases Recorded Yet",
    archiveEmptyDescription:
      "Recorded vehicles will appear here after a successful store check.",
    featureColumns: 3,
    spacingPreset: "standard",
    sectionAlignment: "center",
    surfaceStyle: "elevated",
    sectionOrder: [...DEFAULT_HOME_SECTION_ORDER],
    featureCards: [
      {
        id: "home-posts",
        title: "New Vehicle Alerts",
        description:
          "Get new limited-vehicle announcements in your chosen Discord channel, with vehicle details and photos.",
        icon: "bell",
        enabled: true,
      },
      {
        id: "home-previews",
        title: "Vehicle Galleries",
        description:
          "Browse vehicle photos from different angles without leaving Discord.",
        icon: "images",
        enabled: true,
      },
      {
        id: "home-roles",
        title: "Notify Your Community",
        description:
          "Choose which Discord roles to mention when a new limited drop is posted, so the right members receive notifications.",
        icon: "users",
        enabled: true,
      },
    ],
  },
  features: {
    sectionText: { ...PUBLIC_SECTION_COPY.features },
    showHeader: true,
    showPreviews: true,
    showWorkflow: true,
    showMetadataDemo: true,
    showGalleries: true,
    showWidgetShowcase: true,
    showArchiveShowcase: true,
    showServerControls: true,
    showCapabilities: true,
    showSlashCommands: true,
    showCta: true,
    badgeText: "Platform Capabilities & Live Previews",
    heading: "Vehicle tracking for your community",
    subheading:
      "Follow limited-vehicle releases, browse saved galleries, and keep your Discord community informed.",
    primaryCtaLabel: "Add Bot to Discord",
    secondaryCtaLabel: "Browse Drop Archive",
    primaryCtaIcon: "bot",
    secondaryCtaIcon: "history",
    capabilitiesHeading: "Features",
    capabilitiesSubheading:
      "Recorded listing history stays available when a store check is interrupted.",
    capabilitiesColumns: 3,
    capabilities: [
      {
        id: "cap-alerts",
        title: "Automated Drop Alerts",
        description:
          "Post new vehicle alerts to your selected channel, with optional role mentions.",
        icon: "bell",
        enabled: true,
      },
      {
        id: "cap-soldout",
        title: "Announcements Stay Updated",
        description:
          "When a vehicle is confirmed sold out, its original announcement is updated without posting again or mentioning roles again.",
        icon: "refresh-cw",
        enabled: true,
      },
      {
        id: "cap-widget",
        title: "Live Vehicle Widget",
        description:
          "Deploy persistent status embeds with /widget or directly from your server settings dashboard. Widgets automatically update whenever meaningful vehicle data changes.",
        icon: "layout-panel-top",
        enabled: true,
      },
      {
        id: "cap-media",
        title: "Saved Vehicle Galleries",
        description:
          "Keeps a saved vehicle gallery available after the listing leaves the store.",
        icon: "hard-drive",
        enabled: true,
      },
      {
        id: "cap-features",
        title: "Vehicle Details at a Glance",
        description:
          "Extracts and standardizes quantity-limited status, custom engine sounds, customization option counts, garage delivery notes, and trading rules.",
        icon: "sliders-horizontal",
        enabled: true,
      },
      {
        id: "cap-recovery",
        title: "History Stays Available",
        description:
          "If a store check is blocked or inconclusive, existing listing history and availability are retained.",
        icon: "shield-check",
        enabled: true,
      },
    ],
    previewsHeading: "Interactive Discord Output Previews",
    previewsSubheading:
      "Inspect how real vehicle drops and status widgets render inside Discord before inviting the bot to your community.",
    workflowHeading: "How It Works",
    workflowSubheading:
      "How Everfall Limited Watcher monitors the storefront, archives assets, and delivers verified notifications.",
    workflowSteps: [
      {
        id: "feat-step-detect",
        title: "Storefront Detection",
        description: `Automated runners inspect the Everfall Limited Cars category (${CHECK_INTERVAL_LABEL.toLowerCase()}) and cross-verify package pages before updating state.`,
        icon: "activity",
        enabled: true,
      },
      {
        id: "feat-step-archive",
        title: "Media Archival & Formatting",
        description:
          "We save vehicle details and photos, keeping previously recorded information when a check cannot provide an update.",
        icon: "hard-drive",
        enabled: true,
      },
      {
        id: "feat-step-delivery",
        title: "Discord Notification Delivery",
        description:
          "Verified drops are published once per server with multi-image galleries, interactive pagination buttons, and optional role mentions.",
        icon: "send",
        enabled: true,
      },
      {
        id: "feat-step-sync",
        title: "Keep Availability Updated",
        description:
          "Sold Out status transitions edit original embeds and /widget boards in place automatically without reposting.",
        icon: "refresh-cw",
        enabled: true,
      },
    ],
    ctaTitle: "Ready to Track Everfall Drops in Your Server?",
    ctaDescription:
      "Add Everfall Limited Watcher, choose an alert channel, and set up your server’s live widget.",
    spacingPreset: "standard",
    sectionAlignment: "center",
    surfaceStyle: "elevated",
    sectionOrder: [...DEFAULT_FEATURES_SECTION_ORDER],
  },
  about: {
    sectionText: { ...PUBLIC_SECTION_COPY.about },
    showHeader: true,
    showMission: true,
    showWorkflow: true,
    showArchitecture: true,
    showDisclaimer: true,
    badgeText: "About Everfall Limited Watcher",
    heading: "Reliable Tracking for Everfall Limited Drops",
    subheading:
      "An independent community project for following Everfall’s limited vehicles and keeping their release history accessible.",
    missionHeading: "Why We Built Everfall Limited Watcher",
    missionBody:
      "Limited vehicles can disappear from the store after selling out. Everfall Limited Watcher keeps their details and photos together, tracks recorded availability, and helps server owners share updates with their communities.",
    missionIcon: "layers",
    workflowHeading: "How Listings Reach Your Community",
    workflowColumns: 2,
    workflowSteps: [
      {
        id: "step-scan",
        title: "1. Check the Store",
        description:
          "Check the store before recording availability changes.",
        icon: "activity",
        enabled: true,
      },
      {
        id: "step-store",
        title: "2. Save Vehicle Details and Photos",
        description:
          "Revisit recorded vehicles and photos.",
        icon: "database",
        enabled: true,
      },
      {
        id: "step-sync",
        title: "3. Keep Discord Announcements Updated",
        description:
          "New releases appear in your chosen channel, with optional role notifications. Existing announcements and widgets update when listing information changes.",
        icon: "send",
        enabled: true,
      },
      {
        id: "step-recover",
        title: "4. Manage Your Server’s Updates",
        description:
          "Manage channels, roles and widgets from the dashboard.",
        icon: "wrench",
        enabled: true,
      },
    ],
    architectureHeading: "Keeping Listing History Reliable",
    architectureBody:
      "Saved listing history is retained when a store check is unavailable or inconclusive. Availability changes are recorded only when the store provides enough information to verify them.",
    architectureIcon: "database",
    disclaimerHeading: "Independent Community Project",
    disclaimerBody:
      "Everfall Limited Watcher is an independent utility operated for Everfall players and server communities. It is not affiliated with, endorsed by, or officially connected to Everfall Roleplay, FiveM, Cfx.re, Rockstar Games, Discord Inc., or Tebex.",
    disclaimerIcon: "shield-check",
    primaryCtaLabel: "Explore Features",
    secondaryCtaLabel: "View Drop Archive",
    spacingPreset: "standard",
    sectionAlignment: "center",
    surfaceStyle: "elevated",
    sectionOrder: [...DEFAULT_ABOUT_SECTION_ORDER],
  },
  privacy: DEFAULT_LEGAL_CONTENT.privacy,
  terms: DEFAULT_LEGAL_CONTENT.terms,
};

export function createDefaultPresentationConfig(): PresentationConfigBundle {
  return {
    version: 1,
    updatedAt: Date.now(),
    announcements: {
      inStock: normalizeAnnouncementTemplate(DEFAULT_IN_STOCK_TEMPLATE, DEFAULT_IN_STOCK_TEMPLATE),
      soldOut: normalizeAnnouncementTemplate(DEFAULT_SOLD_OUT_TEMPLATE, DEFAULT_SOLD_OUT_TEMPLATE),
    },
    widgetDefault: normalizeWidgetTemplateConfig(DEFAULT_WIDGET_TEMPLATE, DEFAULT_WIDGET_TEMPLATE),
    widgetTemplates: [],
    hero: {
      ...DEFAULT_HERO_CONFIG,
      messages: DEFAULT_HERO_CONFIG.messages.map((m) => ({ ...m })),
    },
    pages: normalizeSitePagesConfig(DEFAULT_SITE_PAGES_CONFIG, DEFAULT_SITE_PAGES_CONFIG),
    recentEmojis: [],
  };
}

export function sanitizeHexColor(input: unknown, fallback: string): string {
  const str = String(input || "").trim().toUpperCase();
  return /^#[0-9A-F]{6}$/.test(str) ? str : fallback;
}

export function hexToDiscordInt(hex: string, fallback = 0xf59e0b): number {
  const cleaned = sanitizeHexColor(hex, "").replace("#", "");
  if (!cleaned) return fallback;
  const parsed = parseInt(cleaned, 16);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export function validateEmojiRef(raw: unknown): DiscordEmojiRef | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  const kind = obj.kind === "custom" ? "custom" : obj.kind === "unicode" ? "unicode" : null;
  if (!kind) return null;

  if (kind === "custom") {
    const id = String(obj.id || "").trim();
    const rawName = String(obj.name || "").trim().replace(/[^a-zA-Z0-9_]/g, "");
    if (!/^\d{17,22}$/.test(id) || !rawName) return null;
    const animated = Boolean(obj.animated);
    return {
      kind: "custom",
      id,
      name: rawName.slice(0, 32),
      animated,
      source: obj.source === "guild" ? "guild" : "application",
      ...(typeof obj.guildId === "string" && /^\d{17,22}$/.test(obj.guildId)
        ? { guildId: obj.guildId }
        : {}),
      ...(typeof obj.guildName === "string" && obj.guildName.trim()
        ? { guildName: obj.guildName.trim().slice(0, 80) }
        : {}),
      imageUrl: `https://cdn.discordapp.com/emojis/${id}.${animated ? "gif" : "webp"}?size=64&quality=lossless`,
    };
  }

  const name = String(obj.name || "").trim();
  if (!name || name.length > 24 || /<|>|javascript:/i.test(name)) return null;
  return {
    kind: "unicode",
    name,
    source: "unicode",
  };
}

export function formatEmojiForDiscordText(
  emoji?: DiscordEmojiRef | null,
  options?: { allowCustom?: boolean }
): string {
  const valid = validateEmojiRef(emoji);
  if (!valid) return "";
  if (valid.kind === "custom") {
    if (options?.allowCustom === false) return "";
    return `<${valid.animated ? "a" : ""}:${valid.name}:${valid.id}>`;
  }
  return valid.name;
}

export function formatEmojiForDiscordComponent(
  emoji?: DiscordEmojiRef | null
): { id?: string; name: string; animated?: boolean } | undefined {
  const valid = validateEmojiRef(emoji);
  if (!valid) return undefined;
  if (valid.kind === "custom" && valid.id) {
    return {
      id: valid.id,
      name: valid.name,
      ...(valid.animated ? { animated: true } : {}),
    };
  }
  return { name: valid.name };
}

export function sanitizeHttpUrl(url: unknown, fallback = STORE_HOME_URL): string {
  const raw = String(url || "").trim();
  if (!raw) return fallback;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.toString();
    }
  } catch {
    // ignore invalid URL
  }
  return fallback;
}

export function pickValidListingImage(
  images: string[] | undefined,
  preferredSlot: number,
  options?: {
    listingId?: string;
    cacheBustVersion?: number | string;
    safeOrigin?: string;
  }
): string | undefined {
  const list = Array.isArray(images) ? images : [];
  const validWithIndices = list
    .map((url, index) => ({ url, index }))
    .filter(
      (item) => typeof item.url === "string" && /^https?:\/\//i.test(item.url.trim())
    );
  if (validWithIndices.length === 0) return undefined;

  const findBySlot = (slotIdx: number) => {
    if (options?.listingId) {
      const explicitSlotUrl = validWithIndices.find((item) =>
        new RegExp(`/media/listings/${options.listingId}/${slotIdx}(?:\\?|$)`).test(item.url)
      );
      if (explicitSlotUrl) return explicitSlotUrl.url;
    }
    return list[slotIdx] && /^https?:\/\//i.test(list[slotIdx]) ? list[slotIdx] : undefined;
  };

  let chosen = findBySlot(preferredSlot);
  if (!chosen && preferredSlot !== 0) {
    chosen = findBySlot(0);
  }
  if (!chosen) {
    chosen = validWithIndices[0].url;
  }

  if (
    chosen &&
    options?.listingId &&
    options?.cacheBustVersion &&
    options?.safeOrigin &&
    chosen.includes(`/media/listings/${options.listingId}/`)
  ) {
    return `${chosen.split("?")[0]}?v=${options.cacheBustVersion}`;
  }
  return chosen;
}

export function formatFeaturesText(
  features: VehicleFeature[],
  style: "inline_badges" | "bullet_list" = "inline_badges",
  allowCustomEmoji = true
): string {
  if (!features.length) return "";
  if (style === "bullet_list") {
    return features
      .map((f) => {
        const emojiStr = formatEmojiForDiscordText(f.emoji, { allowCustom: allowCustomEmoji });
        return `${emojiStr ? `${emojiStr} ` : "• "}**${f.label}**`;
      })
      .join("\n");
  }
  return features
    .map((f) => {
      const emojiStr = formatEmojiForDiscordText(f.emoji, { allowCustom: allowCustomEmoji });
      return `${emojiStr ? `${emojiStr} ` : ""}\`${f.label}\``;
    })
    .join("  •  ");
}

function matchesSectionCondition(
  condition: TemplateSectionCondition,
  ctx: {
    isSoldOut: boolean;
    hasFeatures: boolean;
    hasTrading: boolean;
    hasDelivery: boolean;
    activeCount: number;
  }
): boolean {
  switch (condition) {
    case "in_stock_only":
      return !ctx.isSoldOut;
    case "sold_out_only":
      return ctx.isSoldOut;
    case "when_features_present":
      return ctx.hasFeatures;
    case "when_trading_present":
      return ctx.hasTrading;
    case "when_delivery_present":
      return ctx.hasDelivery;
    case "when_in_stock_any":
      return ctx.activeCount > 0;
    case "when_all_sold_out":
      return ctx.activeCount === 0;
    case "always":
    default:
      return true;
  }
}

export interface BuildCarDropPayloadParams {
  notificationToggle?: boolean;
  scheduledIntervalMs?: number;
  car: ListingSourceInput & {
    isAvailable?: boolean;
    detectedAt?: number;
    lastVerifiedAt?: number;
    soldOutAt?: number;
  };
  override?: VehicleMetadataOverride | null;
  template?: AnnouncementTemplate;
  roleIds?: string[];
  portalOrigin?: string;
  isTest?: boolean;
  isUpdate?: boolean;
  editedAt?: number;
  fallbackStoreEmojiId?: string;
  soldOutFeaturedImageSlot?: number;
  soldOutFeaturedArtworkUrl?: string | null;
  monitorStatus?: {
    checkedAt?: number;
    lastSuccessAt?: number;
    lastSource?: string;
    authoritative?: boolean;
  } | null;
}

export function announcementEditFooter(editedAt = Date.now()): string {
  return "-# <t:" + Math.floor(editedAt / 1000) + ":f>";
}

export function pickExactAnnouncementSlot(images: string[] | undefined, listingId: string, slot: number): string | undefined {
  const list = images || [];
  const marker = "/media/listings/" + listingId + "/";
  const exact = list.find(url => typeof url === "string" && /^https?:\/\//i.test(url) && url.split(/[?#]/, 1)[0].endsWith(marker + slot));
  if (exact) return exact;
  const positional = list[slot];
  return typeof positional === "string" && /^https?:\/\//i.test(positional) && !positional.includes(marker) ? positional : undefined;
}

export function usesAnnouncementWidgetArtwork(template: AnnouncementTemplate | undefined, soldOut: boolean) {
  return template?.galleryMode === "widget_slot" || (soldOut && (!template?.galleryMode || template.galleryMode === "all_gallery"));
}

export function buildCarDropPayload(params: BuildCarDropPayloadParams) {
  const { car, override, isTest = false, isUpdate = false } = params;
  const isSoldOut = car.isAvailable === false;
  const defaultTpl = isSoldOut ? DEFAULT_SOLD_OUT_TEMPLATE : DEFAULT_IN_STOCK_TEMPLATE;
  const tpl = normalizeAnnouncementTemplate(params.template, defaultTpl);
  const surface = isSoldOut ? "sold_out_embed" : "in_stock_embed";

  const presentation = resolveListingPresentation(car, override);
  const visibleFeatures = tpl.showFeatures
    ? sortAndFilterFeatures(presentation.effective.features, surface, {
        featureOrder: tpl.featureOrder,
      })
    : [];

  const color = hexToDiscordInt(tpl.accentColor, isSoldOut ? 0xdc2626 : 0xf59e0b);
  const titleEmoji = formatEmojiForDiscordText(
    tpl.titleEmoji !== undefined ? tpl.titleEmoji : defaultTpl.titleEmoji
  );
  const statusEmoji = formatEmojiForDiscordText(tpl.statusEmoji);
  const featureBlock =
    visibleFeatures.length > 0 ? formatFeaturesText(visibleFeatures, tpl.featureStyle) : "";

  const detectedSec = Math.floor((car.detectedAt || Date.now()) / 1000);
  const verifiedSec = car.lastVerifiedAt
    ? Math.floor(car.lastVerifiedAt / 1000)
    : car.detectedAt
      ? detectedSec
      : null;
  const soldOutSec = isSoldOut && car.soldOutAt ? Math.floor(car.soldOutAt / 1000) : null;

  const listingUrl = sanitizeHttpUrl(car.url, `${STORE_HOME_URL}package/${car.id}`);
  const websiteUrl =
    params.portalOrigin && /^https?:\/\//i.test(params.portalOrigin)
      ? sanitizeHttpUrl(params.portalOrigin, STORE_HOME_URL)
      : "";

  const monitor = params.monitorStatus;
  const monitorCheckedSec = monitor?.checkedAt ? Math.floor(monitor.checkedAt / 1000) : null;
  const monitorVerifiedSec = monitor?.lastSuccessAt
    ? Math.floor(monitor.lastSuccessAt / 1000)
    : monitor?.authoritative && monitorCheckedSec
      ? monitorCheckedSec
      : null;
  const monitorState = monitor
    ? monitor.authoritative === false
      ? "Verification Blocked (Using Verified History)"
      : monitor.authoritative
        ? "Verified"
        : "Pending Store Check"
    : "Verified";

  const customSoundFeat = visibleFeatures.find((f) => f.key === "custom_sound");
  const customOptionsFeat = visibleFeatures.find((f) => f.key === "custom_options");

  const varValues: TemplateVariableValues = {
    vehicle_name: presentation.effective.name,
    vehicle_id: String(car.id || ""),
    description: presentation.effective.fullDescription,
    short_description: presentation.effective.shortDescription,
    features: featureBlock,
    custom_options:
      customOptionsFeat?.label ||
      presentation.source.extracted.customOptionsLabel ||
      "",
    custom_sound:
      customSoundFeat?.label ||
      (presentation.source.extracted.customSound ? "Custom Sound" : ""),
    trading: presentation.effective.tradingRestriction || "",
    delivery: presentation.effective.deliveryInfo || "",
    status: "", // populated immediately below to allow statusLabel itself to contain variables safely
    status_emoji: statusEmoji,
    first_detected: `<t:${detectedSec}:f> (<t:${detectedSec}:R>)`,
    last_verified: verifiedSec ? `<t:${verifiedSec}:f>` : "",
    sold_out_at: soldOutSec ? `<t:${soldOutSec}:f> (<t:${soldOutSec}:R>)` : "",
    store_url: STORE_CATEGORY_URL,
    listing_url: listingUrl,
    website_url: websiteUrl.replace(/\/+$/, ""),
    check_interval: formatScheduledCadence(params.scheduledIntervalMs, false),
    last_store_check: monitorCheckedSec ? `<t:${monitorCheckedSec}:R>` : "",
    last_successful_check: monitorVerifiedSec ? `<t:${monitorVerifiedSec}:R>` : "",
    monitor_state: monitorState,
    active_count: isSoldOut ? "0" : "1",
  };

  const resolvedStatusLabel =
    resolveTemplateVariables(tpl.statusLabel || (isSoldOut ? "Sold Out" : "In Stock"), varValues) ||
    (isSoldOut ? "Sold Out" : "In Stock");
  varValues.status = resolvedStatusLabel;

  const resolvedTitlePrefix = resolveTemplateVariables(tpl.titlePrefix || "", varValues);
  const headerIncludesVehicleName = /\{(?:vehicle_)?name\}/i.test(tpl.titlePrefix || "");
  const titleParts = [
    titleEmoji,
    resolvedTitlePrefix,
    headerIncludesVehicleName ? "" : neutralizeDiscordMentions(presentation.effective.name),
  ].filter(Boolean);
  const testBanner = isTest ? "**[TEST NOTIFICATION]**\n" : "";

  const statusHeading =
    resolveTemplateVariables(tpl.availabilityHeading || "Availability", varValues) || "Availability";

  let mainBodyText = presentation.effective.fullDescription;
  if (tpl.descriptionMode === "short_summary") {
    mainBodyText = presentation.effective.shortDescription;
  } else if (tpl.descriptionMode === "custom" && tpl.customDescription.trim()) {
    mainBodyText = resolveTemplateVariables(tpl.customDescription, varValues);
  }
  mainBodyText = neutralizeDiscordMentions(mainBodyText);

  const customIncludesFeatures =
    tpl.descriptionMode === "custom" && /\{features\}/i.test(tpl.customDescription || "");

  const extraInfoLines: string[] = [];
  if (tpl.showTradingInfo && presentation.effective.tradingRestriction) {
    const tLabel = resolveTemplateVariables(tpl.tradingLabel || "Trading", varValues) || "Trading";
    extraInfoLines.push(
      `**${tLabel}:** ${neutralizeDiscordMentions(presentation.effective.tradingRestriction)}`
    );
  }
  if (tpl.showDeliveryInfo && presentation.effective.deliveryInfo) {
    const dLabel = resolveTemplateVariables(tpl.deliveryLabel || "Delivery", varValues) || "Delivery";
    extraInfoLines.push(
      `**${dLabel}:** ${neutralizeDiscordMentions(presentation.effective.deliveryInfo)}`
    );
  }

  const timeLines: string[] = [];
  if (tpl.showDetectionTime) {
    const fLabel =
      resolveTemplateVariables(tpl.firstDetectedLabel || "First Recorded", varValues) ||
      "First Recorded";
    timeLines.push(`**${fLabel}:** <t:${detectedSec}:f> (<t:${detectedSec}:R>)`);
  }
  if (tpl.showLastVerified && verifiedSec) {
    const lLabel =
      resolveTemplateVariables(tpl.lastVerifiedLabel || "Last Checked", varValues) ||
      "Last Checked";
    timeLines.push(`**${lLabel}:** <t:${verifiedSec}:f>`);
  }
  if (isSoldOut && tpl.showSoldOutTime && soldOutSec) {
    const sLabel =
      resolveTemplateVariables(tpl.soldOutLabel || "Confirmed Sold Out", varValues) ||
      "Confirmed Sold Out";
    timeLines.push(`**${sLabel}:** <t:${soldOutSec}:f> (<t:${soldOutSec}:R>)`);
  }

  const customSectionBlocks: string[] = [];
  const condCtx = {
    isSoldOut,
    hasFeatures: visibleFeatures.length > 0,
    hasTrading: Boolean(presentation.effective.tradingRestriction),
    hasDelivery: Boolean(presentation.effective.deliveryInfo),
    activeCount: isSoldOut ? 0 : 1,
  };
  for (const cs of tpl.customSections || []) {
    if (!cs.enabled) continue;
    if (!matchesSectionCondition(cs.condition, condCtx)) continue;
    const resolvedTitle = resolveTemplateVariables(cs.title, varValues);
    const resolvedBody = resolveTemplateVariables(cs.content, varValues);
    if (!resolvedBody && !resolvedTitle) continue;
    if (resolvedTitle && resolvedBody) {
      customSectionBlocks.push(`**${resolvedTitle}**\n${resolvedBody}`);
    } else if (resolvedBody) {
      customSectionBlocks.push(resolvedBody);
    }
  }

  const lines: string[] = [];
  const order = tpl.sectionOrder || DEFAULT_ANNOUNCEMENT_SECTION_ORDER;
  for (const sec of order) {
    if (sec === "header") {
      lines.push(`${testBanner}# ${titleParts.join(" ")}`.slice(0, 256));
    } else if (sec === "status") {
      lines.push(
        `**${statusHeading}:** ${statusEmoji ? `${statusEmoji} ` : ""}${resolvedStatusLabel}`
      );
    } else if (sec === "features") {
      if (!customIncludesFeatures && featureBlock) {
        lines.push(featureBlock);
      }
    } else if (sec === "description") {
      if (mainBodyText.trim()) {
        lines.push(mainBodyText.trim().slice(0, 2200));
      }
    } else if (sec === "trading_delivery") {
      if (extraInfoLines.length > 0) {
        lines.push(extraInfoLines.join("\n"));
      }
    } else if (sec === "timestamps") {
      if (timeLines.length > 0) {
        lines.push(timeLines.join("\n"));
      }
    } else if (sec === "custom_sections") {
      if (customSectionBlocks.length > 0) {
        lines.push(customSectionBlocks.join("\n\n"));
      }
    }
  }

  const containerComponents: any[] = [{ type: 10, content: lines.join("\n\n").slice(0, 3900) }];

  const validImages = (car.images || []).filter(
    (img) => typeof img === "string" && /^https?:\/\//i.test(img)
  );
  if ((validImages.length > 0 || params.soldOutFeaturedArtworkUrl) && tpl.galleryMode !== "none") {
    let selectedImages = validImages.slice(0, 10);
    if (tpl.galleryMode === "generated_banner") {
      selectedImages = params.soldOutFeaturedArtworkUrl ? [params.soldOutFeaturedArtworkUrl] : [];
    } else if (usesAnnouncementWidgetArtwork(tpl, isSoldOut)) {
      const picked = params.soldOutFeaturedArtworkUrl === null ? undefined : params.soldOutFeaturedArtworkUrl ?? pickValidListingImage(car.images, params.soldOutFeaturedImageSlot ?? 3, { listingId: car.id });
      selectedImages = picked ? [picked] : [];
    } else if (tpl.galleryMode === "primary_only") {
      const picked = pickExactAnnouncementSlot(car.images, car.id, 0);
      selectedImages = picked ? [picked] : [];
    } else if (tpl.galleryMode === "custom_slot") {
      const picked = pickExactAnnouncementSlot(car.images, car.id, tpl.primaryImageSlot || 0);
      selectedImages = picked ? [picked] : [];
    }
    if (selectedImages.length > 0) {
      containerComponents.push({
        type: 12,
        items: selectedImages.map((url, index) => ({
          media: { url },
          description: `${presentation.effective.name} — gallery image ${index + 1} of ${selectedImages.length}`,
        })),
      });
    }
  }

  const resolveActionButtonUrl = (
    mode: "listing" | "category" | "store_home" | "website" | "custom",
    customPattern?: string
  ): string => {
    if (mode === "store_home") return STORE_HOME_URL;
    if (mode === "category") return STORE_CATEGORY_URL;
    if (mode === "website") return websiteUrl || STORE_HOME_URL;
    if (mode === "custom" && customPattern?.trim()) {
      const resolvedUrl = resolveTemplateVariables(customPattern, varValues, {
        escapeMentions: false,
        stripUnknownTokens: true,
        collapseEmptyTokenLines: false,
      });
      return sanitizeHttpUrl(resolvedUrl, listingUrl);
    }
    return listingUrl;
  };

  const buttonComponents: any[] = [];
  if (tpl.showStoreButton) {
    const buttonUrl = resolveActionButtonUrl(tpl.storeButtonUrlMode, tpl.customButtonUrl);
    const resolvedBtnLabel =
      resolveTemplateVariables(tpl.storeButtonLabel || "View Store", varValues) || "View Store";
    const storeButton: Record<string, any> = {
      type: 2,
      style: 5,
      label: resolvedBtnLabel.trim().slice(0, 80),
      url: buttonUrl,
    };
    const btnEmoji =
      formatEmojiForDiscordComponent(tpl.storeButtonEmoji) ||
      (!isSoldOut && params.fallbackStoreEmojiId
        ? { id: params.fallbackStoreEmojiId, name: "everfall" }
        : undefined);
    if (btnEmoji) {
      storeButton.emoji = btnEmoji;
    }
    buttonComponents.push(storeButton);
  }

  if (tpl.showSecondaryButton && tpl.secondaryButtonLabel?.trim()) {
    const secUrl = resolveActionButtonUrl(
      tpl.secondaryButtonUrlMode || "website",
      tpl.secondaryCustomButtonUrl
    );
    const secLabel =
      resolveTemplateVariables(tpl.secondaryButtonLabel, varValues) || tpl.secondaryButtonLabel.trim();
    if (secLabel.trim()) {
      buttonComponents.push({
        type: 2,
        style: 5,
        label: secLabel.trim().slice(0, 80),
        url: secUrl,
      });
    }
  }

  if (buttonComponents.length > 0) {
    containerComponents.push({
      type: 1,
      components: buttonComponents.slice(0, 5),
    });
  }

  const footerEmoji = formatEmojiForDiscordText(tpl.footerEmoji);
  const resolvedFooterText = resolveTemplateVariables(tpl.footerText || "", varValues);
  const footerParts = [
    [footerEmoji, resolvedFooterText?.trim()].filter(Boolean).join(" "),
    isTest ? "Test Dispatch" : "",
  ].filter(Boolean);

  if (isUpdate) {
    containerComponents.push({ type: 10, content: announcementEditFooter(params.editedAt) });
  } else if (footerParts.length > 0) {
    containerComponents.push({
      type: 10,
      content: ("-# " + footerParts.join(" • ")).slice(0, 200),
    });
  }

  const roleIds = Array.isArray(params.roleIds) ? params.roleIds : [];
  const pings =
    !isTest && roleIds.length > 0
      ? roleIds.map((r) => `<@&${r}>`).join(" ")
      : "";

  const components: any[] = [];
  if (pings) components.push({ type: 10, content: pings });
  components.push({ type: 17, accent_color: color, components: containerComponents });
  if (params.notificationToggle && !isTest) {
    components.push(notificationToggleRow());
  }

  return {
    flags: 1 << 15,
    allowed_mentions: {
      parse: [],
      roles: isTest || isUpdate ? [] : roleIds,
    },
    components,
  };
}

export function buildListingLinkButtons(params: BuildCarDropPayloadParams): Record<string, any>[] {
  const payload = buildCarDropPayload(params);
  const container = payload.components.find(component => component.type === 17);
  return container?.components.find((component: any) => component.type === 1)?.components ?? [];
}

export interface WidgetBuildInputListing {
  id: string;
  firstSeenAt: number;
  lastVerifiedAt?: number;
  soldOutAt?: number;
  isAvailable: boolean;
  payload: {
    name?: string;
    description?: string;
    url?: string;
    images?: string[];
  };
  override?: VehicleMetadataOverride | null;
}

export interface BuildWidgetPayloadParams {
  featuredArtworkUrl?: string | null;
  scheduledIntervalMs?: number;
  records: WidgetBuildInputListing[];
  monitorStatus?: {
    checkedAt?: number;
    lastSuccessAt?: number;
    lastSource?: string;
    authoritative?: boolean;
  } | null;
  template?: WidgetTemplateConfig;
  catalogVersion?: number;
  portalOrigin?: string;
  safeOrigin?: string;
  staleThresholdMs?: number;
  nowMs?: number;
  widgetUpdatedAt?: number;
}

export function selectOrderedWidgetRecords(
  records: WidgetBuildInputListing[],
  tpl: WidgetTemplateConfig
) {
  const sortedByRecent = [...records].sort((a, b) => b.firstSeenAt - a.firstSeenAt);
  const orderedRecords =
    tpl.vehicleOrdering === "in_stock_first"
      ? [...sortedByRecent].sort((a, b) => {
          if (a.isAvailable !== b.isAvailable) return a.isAvailable ? -1 : 1;
          return b.firstSeenAt - a.firstSeenAt;
        })
      : sortedByRecent;

  const vehicleLimit = Math.max(1, Math.min(6, Math.round(tpl.vehicleCount || 3)));
  const selectedRecords = orderedRecords.slice(0, vehicleLimit);
  const activeRecords = sortedByRecent.filter((r) => r.isAvailable);
  return { sortedByRecent, selectedRecords, activeRecords };
}

export function selectWidgetImages(selected: WidgetBuildInputListing[], active: WidgetBuildInputListing[],
  tpl: WidgetTemplateConfig): string[] {
  const record = (active.length ? active : selected)[0];
  if (!record || getWidgetGalleryMode(tpl) !== "all_gallery") return [];
  return [...new Set((record.payload?.images || []).filter(url => /^https?:\/\//i.test(url)))].slice(0,10);
}

function selectWidgetImage(selected: WidgetBuildInputListing[], active: WidgetBuildInputListing[],
  tpl: WidgetTemplateConfig, params: { catalogVersion?: number; safeOrigin?: string }) {
  const mode = getWidgetGalleryMode(tpl);
  if (mode === "none" || mode === "generated_banner") return undefined;
  if (mode === "all_gallery") return selectWidgetImages(selected, active, tpl)[0];
  const candidates = active.length ? active : selected;
  if (mode === "primary_only" || mode === "custom_slot") return candidates.map(record =>
    pickExactAnnouncementSlot(record.payload?.images, record.id, mode === "primary_only" ? 0 : tpl.featuredImageSlot)).find(Boolean);
  return candidates.map(record => pickValidListingImage(record.payload?.images, tpl.featuredImageSlot ?? 3, {
    listingId: record.id,
    cacheBustVersion: params.catalogVersion || 1,
    safeOrigin: params.safeOrigin,
  })).find(Boolean);
}

export const WIDGET_RENDER_VERSION = 5;

export function resolveWidgetListingViewUrl(
  rec: { id: string; isAvailable: boolean; url?: string },
  portalOrigin?: string
): string {
  if (rec.isAvailable) {
    return sanitizeHttpUrl(rec.url, `${STORE_HOME_URL}package/${encodeURIComponent(rec.id)}`);
  }
  const baseOrigin = (
    portalOrigin && /^https?:\/\//i.test(portalOrigin)
      ? sanitizeHttpUrl(portalOrigin, DEFAULT_PUBLIC_ORIGIN)
      : DEFAULT_PUBLIC_ORIGIN
  ).replace(/\/+$/, "");
  return `${baseOrigin}/history/${encodeURIComponent(rec.id)}`;
}

export function buildWidgetPayload(params: BuildWidgetPayloadParams) {
  const tpl = normalizeWidgetTemplateConfig(params.template, DEFAULT_WIDGET_TEMPLATE);
  const now = params.nowMs || Date.now();
  const widgetUpdatedAt = params.widgetUpdatedAt || now;
  const widgetUpdatedSec = Math.floor(widgetUpdatedAt / 1000);
  const staleThreshold = params.staleThresholdMs ?? 30 * 60 * 1000;

  const { selectedRecords, activeRecords } = selectOrderedWidgetRecords(params.records, tpl);

  const monitor = params.monitorStatus;
  const checkedAt = monitor?.checkedAt || now;
  const checkedSec = Math.floor(checkedAt / 1000);
  const lastVerifiedAt = monitor?.lastSuccessAt || (monitor?.authoritative ? checkedAt : undefined);
  const verifiedSec = lastVerifiedAt ? Math.floor(lastVerifiedAt / 1000) : null;

  const isBlocked = Boolean(monitor && monitor.authoritative === false);
  const isStale = Boolean(
    !lastVerifiedAt || now - lastVerifiedAt > staleThreshold || isBlocked
  );

  const sourceLabel =
    monitor?.lastSource === "scrapling"
      ? "Scrapling"
      : monitor?.lastSource === "cron-fetch"
        ? "HTTP Cron"
        : monitor?.lastSource === "manual"
          ? "Manual Scan"
          : "Store Monitor";

  const statusText = isBlocked
    ? "Verification Blocked (Using Verified History)"
    : monitor?.authoritative
      ? `Verified (${sourceLabel})`
      : "Pending Store Check";

  const resolvedPresentations = selectedRecords.map((rec) => ({
    rec,
    pres: resolveListingPresentation(
      {
        id: rec.id,
        name: rec.payload?.name || `Limited #${rec.id}`,
        description: rec.payload?.description || "",
        url: rec.payload?.url,
        images: rec.payload?.images,
      },
      rec.override
    ),
  }));

  const inStockEmoji = formatEmojiForDiscordText(tpl.inStockEmoji);
  const soldOutEmoji = formatEmojiForDiscordText(tpl.soldOutEmoji);

  const heroCandidateEntry =
    resolvedPresentations.find((entry) => entry.rec.isAvailable) || resolvedPresentations[0];
  const heroRec = heroCandidateEntry?.rec;
  const heroPres = heroCandidateEntry?.pres;
  const heroFeatures = heroPres
    ? sortAndFilterFeatures(heroPres.effective.features, "widget", {
        featureOrder: tpl.featureOrder,
        featureLabelOverrides: tpl.featureLabelOverrides,
        hiddenFeatureKeys: tpl.hiddenFeatureKeys,
        maxCount: 4,
      })
    : [];

  const recentReleasesSummary = resolvedPresentations
    .map(({ rec, pres }) => {
      const stateLabel = rec.isAvailable ? tpl.inStockLabel || "In Stock" : tpl.soldOutLabel || "Sold Out";
      return `• **${pres.effective.name}** — ${stateLabel}`;
    })
    .join("\n");

  const websiteUrl =
    params.portalOrigin && /^https?:\/\//i.test(params.portalOrigin)
      ? sanitizeHttpUrl(params.portalOrigin, STORE_HOME_URL)
      : "";

  const varValues: TemplateVariableValues = {
    vehicle_name: heroPres?.effective.name || "",
    vehicle_id: heroRec?.id || "",
    description: heroPres?.effective.fullDescription || "",
    short_description: heroPres?.effective.shortDescription || "",
    features: heroFeatures.length > 0 ? formatFeaturesText(heroFeatures, "inline_badges") : "",
    custom_options: heroPres?.source.extracted.customOptionsLabel || "",
    custom_sound: heroPres?.source.extracted.customSound ? "Custom Sound" : "",
    trading: heroPres?.effective.tradingRestriction || "",
    delivery: heroPres?.effective.deliveryInfo || "",
    status: activeRecords.length > 0 ? tpl.inStockLabel || "In Stock" : tpl.soldOutLabel || "Sold Out",
    status_emoji: activeRecords.length > 0 ? inStockEmoji : soldOutEmoji,
    first_detected: heroRec?.firstSeenAt
      ? `<t:${Math.floor(heroRec.firstSeenAt / 1000)}:f> (<t:${Math.floor(heroRec.firstSeenAt / 1000)}:R>)`
      : "",
    last_verified: verifiedSec
      ? `<t:${verifiedSec}:f>`
      : heroRec?.lastVerifiedAt
        ? `<t:${Math.floor(heroRec.lastVerifiedAt / 1000)}:f>`
        : "",
    sold_out_at:
      heroRec && !heroRec.isAvailable && heroRec.soldOutAt
        ? `<t:${Math.floor(heroRec.soldOutAt / 1000)}:R>`
        : "",
    store_url: STORE_CATEGORY_URL,
    listing_url: heroRec
      ? sanitizeHttpUrl(heroPres?.source.url, `${STORE_HOME_URL}package/${heroRec.id}`)
      : STORE_CATEGORY_URL,
    website_url: websiteUrl,
    check_interval: formatScheduledCadence(params.scheduledIntervalMs, false),
    last_store_check: `<t:${checkedSec}:R>`,
    last_successful_check: verifiedSec ? `<t:${verifiedSec}:R>` : "",
    monitor_state: statusText,
    recent_releases: recentReleasesSummary,
    active_count: String(activeRecords.length),
    last_widget_update: `<t:${widgetUpdatedSec}:R>`,
  };

  const inStockTag = [inStockEmoji, resolveTemplateVariables(tpl.inStockLabel || "In Stock", varValues) || "In Stock"]
    .filter(Boolean)
    .join(" ");
  const soldOutTag = [soldOutEmoji, resolveTemplateVariables(tpl.soldOutLabel || "Sold Out", varValues) || "Sold Out"]
    .filter(Boolean)
    .join(" ");

  const titleEmoji = formatEmojiForDiscordText(tpl.titleEmoji);
  const resolvedTitle =
    resolveTemplateVariables(tpl.title || DEFAULT_WIDGET_TEMPLATE.title, varValues) ||
    DEFAULT_WIDGET_TEMPLATE.title;
  const embedTitle = [titleEmoji, resolvedTitle].filter(Boolean).join(" ").slice(0, 256);

  const timestampLines: string[] = [];
  if (tpl.showLastStoreCheck !== false) {
    const label =
      resolveTemplateVariables(tpl.lastStoreCheckLabel || "Last Store Check", varValues) ||
      "Last Store Check";
    timestampLines.push(`**${label}:** <t:${checkedSec}:f> (<t:${checkedSec}:R>)`);
  }
  if (tpl.showLastVerifiedStock !== false) {
    const label =
      resolveTemplateVariables(tpl.lastVerifiedStockLabel || "Last Checked Stock", varValues) ||
      "Last Checked Stock";
    timestampLines.push(
      verifiedSec ? `**${label}:** <t:${verifiedSec}:R>` : `**${label}:** Pending verification`
    );
  }
  if (tpl.showMonitorState !== false) {
    const label =
      resolveTemplateVariables(tpl.monitorStateLabel || "Monitor State", varValues) || "Monitor State";
    timestampLines.push(`**${label}:** ${statusText}`);
  }
  if (tpl.showLastUpdated !== false) {
    const label =
      resolveTemplateVariables(tpl.lastUpdatedLabel || "Widget Last Updated", varValues) ||
      "Widget Last Updated";
    timestampLines.push(`**${label}:** <t:${widgetUpdatedSec}:R>`);
  }

  const widgetConditionCtx = {
    isSoldOut: activeRecords.length === 0,
    hasFeatures: heroFeatures.length > 0,
    hasTrading: Boolean(heroPres?.effective.tradingRestriction),
    hasDelivery: Boolean(heroPres?.effective.deliveryInfo),
    activeCount: activeRecords.length,
  };

  const inlineCustomFields: Array<{ name: string; value: string; inline: boolean }> = [];
  const descriptionCustomBlocks: string[] = [];
  for (const cs of tpl.customSections || []) {
    if (!cs.enabled) continue;
    if (!matchesSectionCondition(cs.condition, widgetConditionCtx)) continue;
    const resolvedTitleSec = resolveTemplateVariables(cs.title, varValues);
    const resolvedBodySec = resolveTemplateVariables(cs.content, varValues);
    if (!resolvedTitleSec && !resolvedBodySec) continue;
    if (cs.inline && resolvedTitleSec && resolvedBodySec) {
      inlineCustomFields.push({
        name: resolvedTitleSec.slice(0, 256),
        value: resolvedBodySec.slice(0, 1024),
        inline: true,
      });
    } else if (resolvedTitleSec && resolvedBodySec) {
      descriptionCustomBlocks.push(`**${resolvedTitleSec}**\n${resolvedBodySec}`);
    } else if (resolvedBodySec) {
      descriptionCustomBlocks.push(resolvedBodySec);
    }
  }

  const descParts: string[] = [];
  const sectionOrder = tpl.sectionOrder || DEFAULT_WIDGET_SECTION_ORDER;
  for (const sec of sectionOrder) {
    if (sec === "subtitle" && tpl.subtitle?.trim()) {
      const sub = resolveTemplateVariables(tpl.subtitle, varValues);
      if (sub) descParts.push(sub);
    } else if (sec === "intro" && tpl.introMessage?.trim()) {
      const intro = resolveTemplateVariables(tpl.introMessage, varValues);
      if (intro) descParts.push(intro);
    } else if (sec === "timestamps" && timestampLines.length > 0) {
      descParts.push(timestampLines.join("\n"));
    } else if (sec === "stale_warning" && tpl.showStaleWarning && isStale && tpl.staleWarningText?.trim()) {
      const warn = resolveTemplateVariables(tpl.staleWarningText, varValues);
      if (warn) descParts.push(`> **Notice:** ${warn}`);
    } else if (sec === "custom_sections" && descriptionCustomBlocks.length > 0) {
      descParts.push(descriptionCustomBlocks.join("\n\n"));
    }
  }

  const viewLabel =
    (resolveTemplateVariables(tpl.viewButtonLabel || "View", varValues) || "View")
      .trim()
      .slice(0, 40);

  const fields: Array<{ name: string; value: string; inline: boolean }> = [];

  if (tpl.showActiveSummary) {
    const heading =
      resolveTemplateVariables(tpl.activeSummaryHeading || "Active Listings", varValues) ||
      "Active Listings";
    if (activeRecords.length > 0) {
      const activeSummaryLines = activeRecords.slice(0, 3).map((rec) => {
        const pres = resolveListingPresentation(
          {
            id: rec.id,
            name: rec.payload?.name || `Limited #${rec.id}`,
            description: rec.payload?.description || "",
            url: rec.payload?.url,
            images: rec.payload?.images,
          },
          rec.override
        );
        return `${inStockEmoji ? `${inStockEmoji} ` : ""}**${neutralizeDiscordMentions(pres.effective.name)}** • [${viewLabel}](${sanitizeHttpUrl(pres.source.url, `${STORE_HOME_URL}package/${rec.id}`)})`;
      });
      fields.push({
        name: `${heading} (${activeRecords.length})`.slice(0, 256),
        value: activeSummaryLines.join("\n").slice(0, 1024),
        inline: false,
      });
    } else {
      fields.push({
        name: `${heading} (0)`.slice(0, 256),
        value: `No active limited vehicles right now. [${viewLabel} Store](${STORE_CATEGORY_URL})`,
        inline: false,
      });
    }
  }

  if (selectedRecords.length === 0) {
    const emptyMsg =
      resolveTemplateVariables(
        tpl.emptyStateMessage || DEFAULT_WIDGET_TEMPLATE.emptyStateMessage,
        varValues
      ) || DEFAULT_WIDGET_TEMPLATE.emptyStateMessage;
    fields.push({
      name: "Recent Limited Releases",
      value: emptyMsg.slice(0, 1024),
      inline: false,
    });
  } else {
    for (const { rec, pres } of resolvedPresentations) {
      const statusTag = rec.isAvailable ? inStockTag : soldOutTag;
      const viewUrl = resolveWidgetListingViewUrl(
        { id: rec.id, isAvailable: rec.isAvailable, url: pres.source.url },
        params.portalOrigin
      );

      const valueLines: string[] = [`${statusTag} • [${viewLabel}](${viewUrl})`];

      if (tpl.showFeatures) {
        const feats = sortAndFilterFeatures(pres.effective.features, "widget", {
          featureOrder: tpl.featureOrder,
          featureLabelOverrides: tpl.featureLabelOverrides,
          hiddenFeatureKeys: tpl.hiddenFeatureKeys,
          maxCount: 4,
        });
        for (const f of feats) {
          const fe = formatEmojiForDiscordText(f.emoji);
          valueLines.push(`${fe ? `${fe} ` : "• "}${neutralizeDiscordMentions(f.label)}`);
        }
      }

      fields.push({
        name: neutralizeDiscordMentions(pres.effective.name).slice(0, 256),
        value: valueLines.join("\n").slice(0, 1024),
        inline: true,
      });
    }
  }

  if (inlineCustomFields.length > 0) {
    fields.push(...inlineCustomFields);
  }

  const galleryMode = getWidgetGalleryMode(tpl);
  const galleryImages = selectWidgetImages(selectedRecords, activeRecords, tpl);
  const featuredImageUrl = galleryMode === "none" ? undefined :
    (galleryMode === "widget_slot" || galleryMode === "generated_banner" ? params.featuredArtworkUrl : undefined) ?? (params.featuredArtworkUrl === null ? undefined : selectWidgetImage(selectedRecords, activeRecords, tpl, params));

  const embedColor = tpl.useDynamicStockColor
    ? activeRecords.length > 0
      ? hexToDiscordInt(tpl.inStockColor, 0x10b981)
      : hexToDiscordInt(tpl.soldOutColor, 0x52525b)
    : hexToDiscordInt(tpl.accentColor, 0x10b981);

  const footerEmojiText =
    tpl.footerEmoji?.kind === "unicode" ? `${tpl.footerEmoji.name} ` : "";
  const resolvedFooter =
    resolveTemplateVariables(tpl.footerText || DEFAULT_WIDGET_TEMPLATE.footerText, varValues) ||
    DEFAULT_WIDGET_TEMPLATE.footerText;
  const embedFooterText = `${footerEmojiText}${resolvedFooter}`.slice(0, 2048);

  const embed: Record<string, any> = {
    title: embedTitle,
    description: descParts.join("\n\n").slice(0, 4096),
    color: embedColor,
    fields: fields.slice(0, 25),
    footer: { text: embedFooterText },
  };

  if (tpl.showEmbedTimestamp !== false) {
    embed.timestamp = new Date(widgetUpdatedAt).toISOString();
  }

  if (featuredImageUrl) {
    embed.image = { url: featuredImageUrl };
  }

  const actionButtons: any[] = [];
  if (tpl.showButtonsRow) {
    const resolvedSiteLabel = resolveTemplateVariables(tpl.websiteButtonLabel || "", varValues);
    if (websiteUrl && resolvedSiteLabel.trim()) {
      const btn: any = {
        type: 2,
        style: 5,
        label: resolvedSiteLabel.trim().slice(0, 80),
        url: websiteUrl,
      };
      const em = formatEmojiForDiscordComponent(tpl.websiteButtonEmoji);
      if (em) btn.emoji = em;
      actionButtons.push(btn);
    }
    const resolvedStoreLabel = resolveTemplateVariables(tpl.storeButtonLabel || "", varValues);
    if (resolvedStoreLabel.trim()) {
      const customUrl = tpl.customStoreButtonUrl?.trim()
        ? sanitizeHttpUrl(
            resolveTemplateVariables(tpl.customStoreButtonUrl, varValues, {
              escapeMentions: false,
              stripUnknownTokens: true,
              collapseEmptyTokenLines: false,
            }),
            STORE_CATEGORY_URL
          )
        : STORE_CATEGORY_URL;
      const btn: any = {
        type: 2,
        style: 5,
        label: resolvedStoreLabel.trim().slice(0, 80),
        url: customUrl,
      };
      const em = formatEmojiForDiscordComponent(tpl.storeButtonEmoji);
      if (em) btn.emoji = em;
      actionButtons.push(btn);
    }
  }

  return {
    embeds: [embed, ...galleryImages.slice(1).map<Record<string, any>>(url => ({ image: { url } }))],
    ...(actionButtons.length > 0
      ? { components: [{ type: 1, components: actionButtons }] }
      : {}),
  };
}

/**
 * Include recorded check timing so unchanged stock can still refresh its check clock.
 * Exclude render time and widgetUpdatedAt so repeating a refresh without a new check
 * does not edit Discord again.
 */
export function computeWidgetContentHash(params: {
  featuredArtworkUrl?: string | null;
  records: WidgetBuildInputListing[];
  monitorStatus?: BuildWidgetPayloadParams["monitorStatus"];
  template?: WidgetTemplateConfig;
  catalogVersion?: number;
  portalOrigin?: string;
  safeOrigin?: string;
}): string {
  const tpl = normalizeWidgetTemplateConfig(params.template, DEFAULT_WIDGET_TEMPLATE);
  const { selectedRecords, activeRecords } = selectOrderedWidgetRecords(params.records, tpl);

  const semanticSelected = selectedRecords.map((rec) => {
    const pres = resolveListingPresentation(
      {
        id: rec.id,
        name: rec.payload?.name || `Limited #${rec.id}`,
        description: rec.payload?.description || "",
        url: rec.payload?.url,
        images: rec.payload?.images,
      },
      rec.override
    );
    const feats = tpl.showFeatures
      ? sortAndFilterFeatures(pres.effective.features, "widget", {
          featureOrder: tpl.featureOrder,
          featureLabelOverrides: tpl.featureLabelOverrides,
          hiddenFeatureKeys: tpl.hiddenFeatureKeys,
          maxCount: 4,
        }).map((f) => ({
          key: f.key,
          label: f.label,
          emoji: f.emoji ? `${f.emoji.kind}:${f.emoji.id || f.emoji.name}` : "",
        }))
      : [];
    const viewUrl = resolveWidgetListingViewUrl(
      { id: rec.id, isAvailable: rec.isAvailable, url: pres.source.url },
      params.portalOrigin
    );
    return {
      id: rec.id,
      isAvailable: rec.isAvailable,
      firstSeenAt: rec.firstSeenAt,
      soldOutAt: rec.isAvailable ? null : rec.soldOutAt || null,
      name: pres.effective.name,
      shortDescription: pres.effective.shortDescription,
      fullDescription: pres.effective.fullDescription,
      trading: pres.effective.tradingRestriction || "",
      delivery: pres.effective.deliveryInfo || "",
      url: pres.source.url,
      viewUrl,
      images: Array.isArray(rec.payload?.images) ? rec.payload.images : [],
      features: feats,
    };
  });

  const activeIdsAndNames = activeRecords.slice(0, 3).map((rec) => {
    const pres = resolveListingPresentation(
      {
        id: rec.id,
        name: rec.payload?.name || `Limited #${rec.id}`,
        description: rec.payload?.description || "",
        url: rec.payload?.url,
        images: rec.payload?.images,
      },
      rec.override
    );
    return { id: rec.id, name: pres.effective.name, url: pres.source.url };
  });

  const galleryMode = getWidgetGalleryMode(tpl);
  const galleryImages = selectWidgetImages(selectedRecords, activeRecords, tpl);
  const featuredImageUrl = galleryMode === "none" ? "" :
    (galleryMode === "widget_slot" || galleryMode === "generated_banner" ? params.featuredArtworkUrl : undefined) ?? (params.featuredArtworkUrl === null ? undefined : selectWidgetImage(selectedRecords, activeRecords, tpl, params)) ?? "";

  return computeStableHash({
    renderVersion: WIDGET_RENDER_VERSION,
    monitorStatus: {
      checkedAt: params.monitorStatus?.checkedAt ?? null,
      lastSuccessAt: params.monitorStatus?.lastSuccessAt ?? null,
      authoritative: params.monitorStatus?.authoritative ?? null,
      lastSource: params.monitorStatus?.lastSource ?? null,
    },
    template: tpl,
    portalOrigin: params.portalOrigin || "",
    safeOrigin: params.safeOrigin || "",
    activeCount: activeRecords.length,
    activeSummary: activeIdsAndNames,
    selected: semanticSelected,
    featuredImageUrl,
    galleryImages,
  });
}

export function validateDiscordPayloadLimits(payload: any): {
  valid: boolean;
  errors: string[];
  warnings: string[];
} {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (Array.isArray(payload?.embeds)) {
    if (payload.embeds.length > 10) {
      errors.push("Discord allows a maximum of 10 embeds per message.");
    }
    let totalChars = 0;
    payload.embeds.forEach((emb: any, idx: number) => {
      const prefix = payload.embeds.length > 1 ? `Embed ${idx + 1}: ` : "";
      const titleLen = String(emb?.title || "").length;
      const descLen = String(emb?.description || "").length;
      const footerLen = String(emb?.footer?.text || "").length;
      totalChars += titleLen + descLen + footerLen;

      if (titleLen > 256) errors.push(`${prefix}Title exceeds Discord 256-character limit.`);
      if (descLen > 4096) errors.push(`${prefix}Description exceeds Discord 4,096-character limit.`);
      if (footerLen > 2048) errors.push(`${prefix}Footer exceeds Discord 2,048-character limit.`);

      if (Array.isArray(emb?.fields)) {
        if (emb.fields.length > 25) {
          errors.push(`${prefix}Exceeds Discord maximum of 25 fields.`);
        }
        emb.fields.forEach((f: any, fIdx: number) => {
          const nLen = String(f?.name || "").length;
          const vLen = String(f?.value || "").length;
          totalChars += nLen + vLen;
          if (nLen === 0) errors.push(`${prefix}Field ${fIdx + 1} name cannot be empty.`);
          if (nLen > 256) errors.push(`${prefix}Field ${fIdx + 1} name exceeds 256 characters.`);
          if (vLen === 0) errors.push(`${prefix}Field ${fIdx + 1} value cannot be empty.`);
          if (vLen > 1024) errors.push(`${prefix}Field ${fIdx + 1} value exceeds 1,024 characters.`);
        });
      }
    });
    if (totalChars > 6000) {
      errors.push(`Combined embed character count (${totalChars}) exceeds Discord 6,000-character limit.`);
    } else if (totalChars > 4800) {
      warnings.push(`Embed is approaching Discord's 6,000-character limit (${totalChars}/6000).`);
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
  };
}

export function computeStableHash(input: unknown): string {
  const str = typeof input === "string" ? input : JSON.stringify(input);
  let h1 = 0xdeadbeef ^ str.length;
  let h2 = 0x41c6ce57 ^ str.length;
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}

export function resolveEffectiveWidgetTemplate(
  bundle: PresentationConfigBundle,
  templateId?: string,
  guildCustomTemplateId?: string
): WidgetTemplateConfig {
  // Precedence: Global Defaults -> Server Configuration -> Widget-Specific Template
  const defaultTpl = normalizeWidgetTemplateConfig(bundle.widgetDefault, DEFAULT_WIDGET_TEMPLATE);
  const chosenId = templateId || guildCustomTemplateId || "default";
  if (!chosenId || chosenId === "default") {
    return defaultTpl;
  }
  const found = (bundle.widgetTemplates || []).find((t) => t.id === chosenId);
  return found ? normalizeWidgetTemplateConfig(found, defaultTpl) : defaultTpl;
}

export function getHeroActiveMessages(hero: HeroConfig): HeroMessageItem[] {
  const enabled = (hero.messages || []).filter((m) => m && m.enabled && m.text.trim());
  if (enabled.length > 0) return enabled;
  const fallback = (hero.messages || []).find((m) => m?.isDefault && m.text.trim());
  if (fallback) return [fallback];
  return DEFAULT_HERO_CONFIG.messages;
}

const VALID_HERO_ANIMATION_STYLES = new Set<HeroAnimationStyle>([
  "none",
  "soft_reveal",
  "float_down",
  "fade_slide",
  "character_reveal",
  "word_stagger",
  "decrypting_text",
]);

export function normalizeHeroConfig(
  incoming?: Partial<HeroConfig> | null,
  fallback: HeroConfig = DEFAULT_HERO_CONFIG
): HeroConfig {
  incoming = refreshPublicCopy(incoming);
  const base: HeroConfig = {
    ...DEFAULT_HERO_CONFIG,
    ...fallback,
    messages:
      Array.isArray(fallback.messages) && fallback.messages.length > 0
        ? fallback.messages.map((m) => ({ ...m }))
        : DEFAULT_HERO_CONFIG.messages.map((m) => ({ ...m })),
  };
  if (!incoming || typeof incoming !== "object") return base;

  const rawMessages = Array.isArray(incoming.messages)
    ? incoming.messages
        .filter((m): m is HeroMessageItem => Boolean(m && typeof m.text === "string" && m.text.trim()))
        .slice(0, 12)
        .map((m, idx) => ({
          id: String(m.id || `hero-${idx + 1}`).slice(0, 64),
          text: String(m.text).trim().slice(0, 140),
          highlightText: typeof m.highlightText === "string" ? m.highlightText.trim().slice(0, 80) : "",
          subtext: typeof m.subtext === "string" ? m.subtext.trim().slice(0, 320) : "",
          enabled: m.enabled !== false,
          isDefault: Boolean(m.isDefault),
        }))
    : base.messages;

  if (rawMessages.length > 0 && !rawMessages.some((m) => m.isDefault)) {
    rawMessages[0].isDefault = true;
  }

  return {
    version:
      typeof incoming.version === "number" && Number.isFinite(incoming.version) && incoming.version >= 1
        ? Math.floor(incoming.version)
        : base.version,
    ...((incoming.appearance || base.appearance) ? {
      appearance: normalizeHeroAppearance(incoming.appearance, normalizeHeroAppearance(base.appearance)),
    } : {}),
    autoRotate: incoming.autoRotate !== undefined ? Boolean(incoming.autoRotate) : base.autoRotate,
    intervalMs: Math.max(
      2500,
      Math.min(20000, Math.round(Number(incoming.intervalMs ?? base.intervalMs) || 5500))
    ),
    animationStyle: VALID_HERO_ANIMATION_STYLES.has(incoming.animationStyle as HeroAnimationStyle)
      ? (incoming.animationStyle as HeroAnimationStyle)
      : base.animationStyle,
    durationMs: Math.max(
      200,
      Math.min(2500, Math.round(Number(incoming.durationMs ?? base.durationMs) || 650))
    ),
    delayMs: Math.max(0, Math.min(600, Math.round(typeof incoming.delayMs === "number" && Number.isFinite(incoming.delayMs) ? incoming.delayMs : base.delayMs))),
    fontSizePreset:
      incoming.fontSizePreset === "compact" ||
      incoming.fontSizePreset === "display" ||
      incoming.fontSizePreset === "standard"
        ? incoming.fontSizePreset
        : base.fontSizePreset,
    secondaryDescription:
      String(incoming.secondaryDescription ?? base.secondaryDescription).trim().slice(0, 340) ||
      DEFAULT_HERO_CONFIG.secondaryDescription,
    messages:
      rawMessages.length > 0
        ? rawMessages
        : DEFAULT_HERO_CONFIG.messages.map((m) => ({ ...m })),
  };
}

export function sanitizePlainPageText(input: unknown, fallback: string, maxLen = 1200): string {
  if (typeof input !== "string") return fallback;
  const stripped = input
    .replace(/<[^>]*>/g, "")
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .trim();
  return stripped.slice(0, maxLen);
}

function sanitizeSpacingPreset(
  val: unknown,
  fallback: PageLayoutSpacing = "standard"
): PageLayoutSpacing {
  return val === "compact" || val === "standard" || val === "spacious" ? val : fallback;
}

function sanitizeSectionAlignment(
  val: unknown,
  fallback: PageSectionAlignment = "center"
): PageSectionAlignment {
  return val === "left" || val === "center" ? val : fallback;
}

function sanitizeSurfaceStyle(
  val: unknown,
  fallback: PageSurfaceStyle = "elevated"
): PageSurfaceStyle {
  return val === "elevated" || val === "subtle" || val === "bordered" ? val : fallback;
}

function sanitizeColumns(val: unknown, fallback: 2 | 3 = 3): 2 | 3 {
  return val === 2 || val === 3 ? val : fallback;
}

function normalizeFeatureCardsList(
  incoming: unknown,
  fallback: EditableFeatureCard[],
  maxItems = 12
): EditableFeatureCard[] {
  if (Array.isArray(incoming) && incoming.length === 0) return [];
  if (!Array.isArray(incoming)) {
    return fallback.map((item) => ({
      ...item,
      icon: sanitizeSiteIconKey(item.icon, "sparkles"),
      enabled: item.enabled !== false,
    }));
  }
  const byId = new Map(fallback.map((item) => [item.id, item]));
  const normalized: EditableFeatureCard[] = [];
  for (let i = 0; i < Math.min(incoming.length, maxItems); i++) {
    const raw = incoming[i] as Record<string, unknown> | null;
    if (!raw || typeof raw !== "object") continue;
    const rawId = sanitizePlainPageText(raw.id, "", 48);
    const defItem = (rawId && byId.get(rawId)) || fallback[i];
    const title = sanitizePlainPageText(raw.title, defItem?.title || "", 120);
    const description = sanitizePlainPageText(raw.description, defItem?.description || "", 500);
    if (!title && !description) continue;
    normalized.push({
      id: rawId || defItem?.id || `item-${i + 1}`,
      title: title || defItem?.title || `Item ${i + 1}`,
      description: description || defItem?.description || "",
      icon: sanitizeSiteIconKey(raw.icon, defItem?.icon || "sparkles"),
      enabled: raw.enabled !== false,
    });
  }
  return normalized.length > 0
    ? normalized
    : fallback.map((item) => ({
        ...item,
        icon: sanitizeSiteIconKey(item.icon, "sparkles"),
        enabled: item.enabled !== false,
      }));
}

function normalizeTextSectionsList(
  incoming: unknown,
  fallback: EditableTextSection[],
  options: { maxItems?: number; requiredIds?: readonly string[]; defaultRequiredSource?: EditableTextSection[] } = {}
): EditableTextSection[] {
  const maxItems = options.maxItems ?? 12;
  const requiredSet = new Set(options.requiredIds || []);
  const requiredSource = options.defaultRequiredSource || fallback;
  const requiredById = new Map(
    requiredSource.filter((s) => requiredSet.has(s.id)).map((s) => [s.id, s])
  );
  const byId = new Map(fallback.map((s) => [s.id, s]));

  const normalized: EditableTextSection[] = [];
  const seenIds = new Set<string>();

  if (Array.isArray(incoming) && incoming.length > 0) {
    for (let i = 0; i < Math.min(incoming.length, maxItems); i++) {
      const raw = incoming[i] as Record<string, unknown> | null;
      if (!raw || typeof raw !== "object") continue;
      const rawId = sanitizePlainPageText(raw.id, "", 48);
      if (rawId && seenIds.has(rawId)) continue;

      if (rawId && requiredById.has(rawId)) {
        const reqDef = requiredById.get(rawId)!;
        seenIds.add(reqDef.id);
        normalized.push({
          ...reqDef,
          icon: sanitizeSiteIconKey(reqDef.icon, "shield-check"),
          enabled: true,
          locked: true,
        });
        continue;
      }

      const defItem = (rawId && byId.get(rawId)) || fallback[i];
      const heading = sanitizePlainPageText(raw.heading, defItem?.heading || "", 160);
      const body = sanitizePlainPageText(raw.body, defItem?.body || "", 2400);
      if (!heading && !body) continue;
      const finalId = rawId || defItem?.id || `sec-${i + 1}`;
      seenIds.add(finalId);
      normalized.push({
        id: finalId,
        heading: heading || defItem?.heading || `Section ${i + 1}`,
        body: body || defItem?.body || "",
        icon: sanitizeSiteIconKey(raw.icon, defItem?.icon || "file-text"),
        enabled: raw.enabled !== false,
        locked: false,
      });
    }
  } else {
    for (const item of fallback) {
      seenIds.add(item.id);
      const req = requiredById.get(item.id);
      const src = req || item;
      normalized.push({
        ...src,
        icon: sanitizeSiteIconKey(src.icon, "file-text"),
        enabled: req ? true : src.enabled !== false,
        locked: Boolean(req),
      });
    }
  }

  for (const reqId of requiredSet) {
    if (!seenIds.has(reqId)) {
      const reqDef = requiredById.get(reqId);
      if (reqDef) {
        normalized.push({
          ...reqDef,
          icon: sanitizeSiteIconKey(reqDef.icon, "shield-check"),
          enabled: true,
          locked: true,
        });
      }
    }
  }

  return normalized;
}

export function normalizeSitePagesConfig(
  incoming?: Partial<SitePagesConfig> | null,
  fallback: SitePagesConfig = DEFAULT_SITE_PAGES_CONFIG
): SitePagesConfig {
  const raw = incoming && typeof incoming === "object" ? incoming : {};
  const src = { ...raw, home: refreshPublicCopy(raw.home), features: refreshPublicCopy(raw.features), about: refreshPublicCopy(raw.about) };
  const defHome = DEFAULT_SITE_PAGES_CONFIG.home;
  const defFeat = DEFAULT_SITE_PAGES_CONFIG.features;
  const defAbout = DEFAULT_SITE_PAGES_CONFIG.about;

  const homeSrc = (src.home || {}) as Partial<HomePageContentConfig>;
  const featSrc = (src.features || {}) as Partial<FeaturesPageContentConfig>;
  const aboutSrc = (src.about || {}) as Partial<AboutPageContentConfig>;
  const site = normalizeSiteContent(src.site, fallback.site || DEFAULT_SITE_CONTENT);

  return {
    site,
    home: {
      ...normalizePageExtensions(homeSrc, fallback.home),
      sectionText: { ...PUBLIC_SECTION_COPY.home, ...normalizePageExtensions(homeSrc, fallback.home).sectionText },
      showHero: homeSrc.showHero !== undefined ? Boolean(homeSrc.showHero) : fallback.home.showHero !== false,
      showTelemetry:
        homeSrc.showTelemetry !== undefined
          ? Boolean(homeSrc.showTelemetry)
          : fallback.home.showTelemetry !== false,
      showCommunity: homeSrc.showCommunity ?? fallback.home.showCommunity ?? true,
      communityCtaUrl: homeCommunityInviteOverride({
        communityCtaUrl: homeSrc.communityCtaUrl ?? (homeSrc.primaryCtaUrl === undefined ? fallback.home.communityCtaUrl : undefined),
        primaryCtaUrl: homeSrc.primaryCtaUrl ?? fallback.home.primaryCtaUrl,
      }),
      showListingsSection:
        homeSrc.showListingsSection !== undefined
          ? Boolean(homeSrc.showListingsSection)
          : fallback.home.showListingsSection !== false,
      showFeaturesSection:
        homeSrc.showFeaturesSection !== undefined
          ? Boolean(homeSrc.showFeaturesSection)
          : fallback.home.showFeaturesSection !== false,
      showSlashCommands:
        homeSrc.showSlashCommands !== undefined
          ? Boolean(homeSrc.showSlashCommands)
          : fallback.home.showSlashCommands !== false,
      showHeroBadge: homeSrc.showHeroBadge ?? fallback.home.showHeroBadge ?? true,
      heroBadgeIcon: sanitizeSiteIconKey(homeSrc.heroBadgeIcon, fallback.home.heroBadgeIcon || "none"),
      heroBadgeStyle: ["subtle", "outline", "solid"].includes(homeSrc.heroBadgeStyle || "") ? homeSrc.heroBadgeStyle : fallback.home.heroBadgeStyle || "subtle",
      showScheduledCheck: homeSrc.showScheduledCheck ?? fallback.home.showScheduledCheck ?? true,
      scheduledCheckMode: "automatic",
      scheduledCheckLabel: sanitizePlainPageText(homeSrc.scheduledCheckLabel, fallback.home.scheduledCheckLabel || "Scheduled Store Check", 80),
      scheduledCheckMinutes: site.storeCheckIntervalMinutes,
      badgeText: typeof homeSrc.badgeText === "string" && !homeSrc.badgeText.trim() ? "" : sanitizePlainPageText(homeSrc.badgeText, fallback.home.badgeText, 80),
      primaryCtaLabel: sanitizePlainPageText(
        homeSrc.primaryCtaLabel,
        fallback.home.primaryCtaLabel || defHome.primaryCtaLabel || "Add to Discord",
        50
      ),
      sectionBadge: sanitizePlainPageText(homeSrc.sectionBadge, fallback.home.sectionBadge, 80),
      sectionTitle: sanitizePlainPageText(homeSrc.sectionTitle, fallback.home.sectionTitle, 120),
      sectionSubtitle: sanitizePlainPageText(homeSrc.sectionSubtitle, fallback.home.sectionSubtitle, 340),
      featuresCtaLabel: sanitizePlainPageText(homeSrc.featuresCtaLabel, fallback.home.featuresCtaLabel, 50),
      archiveEmptyTitle: sanitizePlainPageText(homeSrc.archiveEmptyTitle, fallback.home.archiveEmptyTitle, 120),
      archiveEmptyDescription: sanitizePlainPageText(
        homeSrc.archiveEmptyDescription,
        fallback.home.archiveEmptyDescription,
        340
      ),
      featureColumns: sanitizeColumns(homeSrc.featureColumns, fallback.home.featureColumns || 3),
      spacingPreset: sanitizeSpacingPreset(homeSrc.spacingPreset, fallback.home.spacingPreset || "standard"),
      sectionAlignment: sanitizeSectionAlignment(
        homeSrc.sectionAlignment,
        fallback.home.sectionAlignment || "center"
      ),
      surfaceStyle: sanitizeSurfaceStyle(homeSrc.surfaceStyle, fallback.home.surfaceStyle || "elevated"),
      sectionOrder: normalizeHomeSectionOrder(homeSrc.sectionOrder ?? fallback.home.sectionOrder),
      featureCards: normalizeFeatureCardsList(
        homeSrc.featureCards ?? fallback.home.featureCards ?? defHome.featureCards,
        fallback.home.featureCards || defHome.featureCards || [],
        9
      ),
    },
    features: {
      ...normalizePageExtensions(featSrc, fallback.features),
      sectionText: { ...PUBLIC_SECTION_COPY.features, ...normalizePageExtensions(featSrc, fallback.features).sectionText },
      showHeader:
        featSrc.showHeader !== undefined
          ? Boolean(featSrc.showHeader)
          : fallback.features.showHeader !== false,
      showPreviews:
        featSrc.showPreviews !== undefined
          ? Boolean(featSrc.showPreviews)
          : fallback.features.showPreviews !== false,
      showWorkflow:
        featSrc.showWorkflow !== undefined
          ? Boolean(featSrc.showWorkflow)
          : fallback.features.showWorkflow !== false,
      showMetadataDemo:
        featSrc.showMetadataDemo !== undefined
          ? Boolean(featSrc.showMetadataDemo)
          : fallback.features.showMetadataDemo !== false,
      showGalleries:
        featSrc.showGalleries !== undefined
          ? Boolean(featSrc.showGalleries)
          : fallback.features.showGalleries !== false,
      showWidgetShowcase:
        featSrc.showWidgetShowcase !== undefined
          ? Boolean(featSrc.showWidgetShowcase)
          : fallback.features.showWidgetShowcase !== false,
      showArchiveShowcase:
        featSrc.showArchiveShowcase !== undefined
          ? Boolean(featSrc.showArchiveShowcase)
          : fallback.features.showArchiveShowcase !== false,
      showServerControls:
        featSrc.showServerControls !== undefined
          ? Boolean(featSrc.showServerControls)
          : fallback.features.showServerControls !== false,
      showCapabilities:
        featSrc.showCapabilities !== undefined
          ? Boolean(featSrc.showCapabilities)
          : fallback.features.showCapabilities !== false,
      showSlashCommands:
        featSrc.showSlashCommands !== undefined
          ? Boolean(featSrc.showSlashCommands)
          : fallback.features.showSlashCommands !== false,
      showCta:
        featSrc.showCta !== undefined ? Boolean(featSrc.showCta) : fallback.features.showCta !== false,
      badgeText: sanitizePlainPageText(featSrc.badgeText, fallback.features.badgeText, 80),
      heading: sanitizePlainPageText(featSrc.heading, fallback.features.heading, 160),
      subheading: sanitizePlainPageText(featSrc.subheading, fallback.features.subheading, 400),
      primaryCtaLabel: sanitizePlainPageText(featSrc.primaryCtaLabel, fallback.features.primaryCtaLabel, 50),
      secondaryCtaLabel: sanitizePlainPageText(featSrc.secondaryCtaLabel, fallback.features.secondaryCtaLabel, 50),
      primaryCtaIcon: sanitizeSiteIconKey(
        featSrc.primaryCtaIcon,
        fallback.features.primaryCtaIcon || defFeat.primaryCtaIcon || "bot"
      ),
      secondaryCtaIcon: sanitizeSiteIconKey(
        featSrc.secondaryCtaIcon,
        fallback.features.secondaryCtaIcon || defFeat.secondaryCtaIcon || "history"
      ),
      capabilitiesHeading: sanitizePlainPageText(
        featSrc.capabilitiesHeading,
        fallback.features.capabilitiesHeading,
        120
      ),
      capabilitiesSubheading: sanitizePlainPageText(
        featSrc.capabilitiesSubheading,
        fallback.features.capabilitiesSubheading,
        340
      ),
      capabilitiesColumns: sanitizeColumns(
        featSrc.capabilitiesColumns,
        fallback.features.capabilitiesColumns || 3
      ),
      capabilities: normalizeFeatureCardsList(
        featSrc.capabilities ?? fallback.features.capabilities,
        fallback.features.capabilities.length > 0 ? fallback.features.capabilities : defFeat.capabilities,
        12
      ),
      previewsHeading: sanitizePlainPageText(featSrc.previewsHeading, fallback.features.previewsHeading, 120),
      previewsSubheading: sanitizePlainPageText(
        featSrc.previewsSubheading,
        fallback.features.previewsSubheading,
        340
      ),
      workflowHeading: sanitizePlainPageText(featSrc.workflowHeading, fallback.features.workflowHeading, 120),
      workflowSubheading: sanitizePlainPageText(
        featSrc.workflowSubheading,
        fallback.features.workflowSubheading,
        340
      ),
      workflowSteps: normalizeFeatureCardsList(
        featSrc.workflowSteps ?? fallback.features.workflowSteps ?? defFeat.workflowSteps,
        fallback.features.workflowSteps || defFeat.workflowSteps || [],
        8
      ).map((step) => ({ ...step, description: refreshStoreMonitorCadenceCopy(step.description, site.storeCheckIntervalMinutes * 60_000) })),
      ctaTitle: sanitizePlainPageText(featSrc.ctaTitle, fallback.features.ctaTitle, 140),
      ctaDescription: sanitizePlainPageText(featSrc.ctaDescription, fallback.features.ctaDescription, 340),
      spacingPreset: sanitizeSpacingPreset(featSrc.spacingPreset, fallback.features.spacingPreset || "standard"),
      sectionAlignment: sanitizeSectionAlignment(
        featSrc.sectionAlignment,
        fallback.features.sectionAlignment || "center"
      ),
      surfaceStyle: sanitizeSurfaceStyle(featSrc.surfaceStyle, fallback.features.surfaceStyle || "elevated"),
      sectionOrder: normalizeSectionOrder(
        featSrc.sectionOrder ?? fallback.features.sectionOrder,
        DEFAULT_FEATURES_SECTION_ORDER
      ),
    },
    about: {
      ...normalizePageExtensions(aboutSrc, fallback.about),
      sectionText: { ...PUBLIC_SECTION_COPY.about, ...normalizePageExtensions(aboutSrc, fallback.about).sectionText },
      showHeader:
        aboutSrc.showHeader !== undefined
          ? Boolean(aboutSrc.showHeader)
          : fallback.about.showHeader !== false,
      showMission:
        aboutSrc.showMission !== undefined
          ? Boolean(aboutSrc.showMission)
          : fallback.about.showMission !== false,
      showWorkflow:
        aboutSrc.showWorkflow !== undefined
          ? Boolean(aboutSrc.showWorkflow)
          : fallback.about.showWorkflow !== false,
      showArchitecture:
        aboutSrc.showArchitecture !== undefined
          ? Boolean(aboutSrc.showArchitecture)
          : fallback.about.showArchitecture !== false,
      showDisclaimer:
        aboutSrc.showDisclaimer !== undefined
          ? Boolean(aboutSrc.showDisclaimer)
          : fallback.about.showDisclaimer !== false,
      badgeText: sanitizePlainPageText(aboutSrc.badgeText, fallback.about.badgeText, 80),
      heading: sanitizePlainPageText(aboutSrc.heading, fallback.about.heading, 160),
      subheading: sanitizePlainPageText(aboutSrc.subheading, fallback.about.subheading, 400),
      missionHeading: sanitizePlainPageText(aboutSrc.missionHeading, fallback.about.missionHeading, 120),
      missionBody: sanitizePlainPageText(aboutSrc.missionBody, fallback.about.missionBody, 1200),
      missionIcon: sanitizeSiteIconKey(
        aboutSrc.missionIcon,
        fallback.about.missionIcon || defAbout.missionIcon || "layers"
      ),
      workflowHeading: sanitizePlainPageText(aboutSrc.workflowHeading, fallback.about.workflowHeading, 120),
      workflowColumns: sanitizeColumns(
        aboutSrc.workflowColumns,
        fallback.about.workflowColumns || 2
      ),
      workflowSteps: normalizeFeatureCardsList(
        aboutSrc.workflowSteps ?? fallback.about.workflowSteps,
        fallback.about.workflowSteps.length > 0 ? fallback.about.workflowSteps : defAbout.workflowSteps,
        8
      ),
      architectureHeading: sanitizePlainPageText(
        aboutSrc.architectureHeading,
        fallback.about.architectureHeading,
        120
      ),
      architectureBody: sanitizePlainPageText(aboutSrc.architectureBody, fallback.about.architectureBody, 1200),
      architectureIcon: sanitizeSiteIconKey(
        aboutSrc.architectureIcon,
        fallback.about.architectureIcon || defAbout.architectureIcon || "database"
      ),
      disclaimerHeading: sanitizePlainPageText(aboutSrc.disclaimerHeading, fallback.about.disclaimerHeading, 120),
      disclaimerBody: sanitizePlainPageText(aboutSrc.disclaimerBody, fallback.about.disclaimerBody, 1000),
      disclaimerIcon: sanitizeSiteIconKey(
        aboutSrc.disclaimerIcon,
        fallback.about.disclaimerIcon || defAbout.disclaimerIcon || "shield-check"
      ),
      primaryCtaLabel: sanitizePlainPageText(aboutSrc.primaryCtaLabel, fallback.about.primaryCtaLabel, 50),
      secondaryCtaLabel: sanitizePlainPageText(aboutSrc.secondaryCtaLabel, fallback.about.secondaryCtaLabel, 50),
      spacingPreset: sanitizeSpacingPreset(aboutSrc.spacingPreset, fallback.about.spacingPreset || "standard"),
      sectionAlignment: sanitizeSectionAlignment(
        aboutSrc.sectionAlignment,
        fallback.about.sectionAlignment || "center"
      ),
      surfaceStyle: sanitizeSurfaceStyle(aboutSrc.surfaceStyle, fallback.about.surfaceStyle || "elevated"),
      sectionOrder: normalizeSectionOrder(
        aboutSrc.sectionOrder ?? fallback.about.sectionOrder,
        DEFAULT_ABOUT_SECTION_ORDER
      ),
    },
    privacy: normalizeLegalPageContent(src.privacy, fallback.privacy, "privacy"),
    terms: normalizeLegalPageContent(src.terms, fallback.terms, "terms"),
  };
}


import { notificationToggleRow } from "../notificationRoleClient";

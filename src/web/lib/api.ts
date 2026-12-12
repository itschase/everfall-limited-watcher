import type {
  EmojiReference,
  ExtractedVehicleMetadata,
  FeatureIconName,
  FeatureSurface,
  NormalizedListingPresentation,
  VehicleFeature,
  VehicleMetadataOverride,
} from "../../shared/features";
import type {
  AboutPageContentConfig,
  AboutSectionKey,
  AnnouncementSectionKey,
  AnnouncementTemplate,
  DiscordEmojiRef,
  EditableFeatureCard,
  EditableTextSection,
  FeaturesPageContentConfig,
  FeaturesSectionKey,
  HeroAnimationStyle,
  HeroConfig,
  HeroMessageItem,
  HomePageContentConfig,
  HomeSectionKey,
  LegalPageContentConfig,
  PageLayoutSpacing,
  PageSectionAlignment,
  PageSurfaceStyle,
  PresentationConfigBundle,
  SitePagesConfig,
  TemplateCustomSection,
  TemplateSectionCondition,
  WidgetSectionKey,
  WidgetTemplateConfig,
} from "../../shared/presentation";
import type { SiteIconDefinition, SiteIconKey } from "../../shared/icons";
import type {
  TemplateVariableCategory,
  TemplateVariableDef,
  TemplateVariableScope,
  TemplateVariableValues,
} from "../../shared/variables";
import type { RichPresenceConfig } from "../../shared/richPresence";

export type {
  AboutPageContentConfig,
  AboutSectionKey,
  EditableFeatureCard,
  EditableTextSection,
  EmojiReference,
  ExtractedVehicleMetadata,
  FeatureIconName,
  FeatureSurface,
  FeaturesPageContentConfig,
  FeaturesSectionKey,
  HomePageContentConfig,
  HomeSectionKey,
  LegalPageContentConfig,
  NormalizedListingPresentation,
  PageLayoutSpacing,
  PageSectionAlignment,
  PageSurfaceStyle,
  SiteIconDefinition,
  SiteIconKey,
  SitePagesConfig,
  VehicleFeature,
  VehicleMetadataOverride,
  AnnouncementSectionKey,
  AnnouncementTemplate,
  DiscordEmojiRef,
  HeroAnimationStyle,
  HeroConfig,
  HeroMessageItem,
  PresentationConfigBundle,
  TemplateCustomSection,
  TemplateSectionCondition,
  WidgetSectionKey,
  WidgetTemplateConfig,
  TemplateVariableCategory,
  TemplateVariableDef,
  TemplateVariableScope,
  TemplateVariableValues,
};

import type { DiscordProfileAppearance } from "../../shared/discordProfile";

export type BotStatus = "online" | "offline";

export interface BotHealthSnapshot {
  verified: boolean;
  online: boolean;
  checkedAt: number;
  appId?: string;
  botUsername?: string;
  error?: string;
}

export interface MonitorHealth {
  state: "verification_successful" | "verification_blocked" | "data_stale" | "monitoring_pending";
  label: string;
}

export interface SessionUser {
  id: string;
  username: string;
  avatarUrl: string;
  isAdmin: boolean;
  profile?: DiscordProfileAppearance | null;
}

export type MonitorLogSource = "manual" | "cron-fetch" | "scrapling" | "scheduled" | "other";

export interface MonitorStatus {
  checkedAt: number;
  lastSuccessAt?: number;
  lastFetchCronSuccessAt?: number;
  lastSource?: MonitorLogSource;
  listingCount: number;
  authoritative: boolean;
  isChecking?: boolean;
  mode?: "fast" | "reduced";
  notice?: string;
  catalogVersion?: number;
  listingSummary?: {
    total: number;
    available: number;
    soldOut: number;
  };
}

export interface MonitorLogAttempt {
  url: string;
  httpStatus: number | null;
  cloudflareChallenge: boolean;
  responseLength: number | null;
  durationMs: number;
  note?: string;
}

export interface MonitorLogEntry {
  id: string;
  timestamp: number;
  source: MonitorLogSource;
  status: "success" | "blocked" | "error";
  httpStatus: number | null;
  cloudflareChallenge: boolean;
  authoritative: boolean;
  responseLength: number | null;
  targetUrl: string;
  listingCount: number;
  newDiscoveries: number;
  durationMs: number;
  message: string;
  detectedListingIds?: string[];
  detectedListingNames?: string[];
  soldOutListingIds?: string[];
  dispatchedDrops?: number;
  preservedHistoryCount?: number;
  runner?: string;
  workflowRunUrl?: string;
  attempts?: MonitorLogAttempt[];
}

export interface CreatorProfile {
  id: string;
  username: string;
  avatarUrl: string;
  profileUrl: string;
  profile?: DiscordProfileAppearance;
}

export interface SessionResponse {
  authenticated: boolean;
  user: SessionUser | null;
  appId: string;
  inviteUrl: string;
  creatorProfile?: CreatorProfile;
  botStatus?: BotStatus;
  botHealth?: BotHealthSnapshot;
  monitorStatus: MonitorStatus | null;
  monitorHealth?: MonitorHealth;
  scheduledIntervalMs?: number;
  publicOrigin: string;
  archiveFallback?: boolean;
}

export interface ListingItem {
  id: string;
  name: string;
  description: string;
  url: string;
  images: string[];
  isAvailable: boolean;
  detectedAt: number;
  lastVerifiedAt: number;
  soldOutAt: number | null;
  lastHttpStatus: number | null;
  readiness: "ready" | "incomplete";
  coverUrl?: string;
  presentation?: NormalizedListingPresentation;
}

export interface ListingDeliveryReceipt {
  guildId: string;
  guildName: string;
  channelName: string | null;
  messageUrl: string;
  sentAt: number;
  updatedSoldOutAt: number | null;
  soldOutUpdated: boolean;
  needsSoldOutUpdate: boolean;
}

export interface SavedArchiveState {
  archiveFallback?: boolean;
  archiveSavedAt?: number;
  liveFallback?: boolean;
}

export type HomeListingsResponse = Pick<PublicListingsResponse, "listings" | "catalogVersion" | "hasMoreArchive"> & SavedArchiveState;

export interface PublicListingsResponse {
  listings: ListingItem[];
  catalogVersion?: number;
  totalCount: number;
  availableCount: number;
  soldOutCount: number;
  hasMoreArchive: boolean;
  botStatus: BotStatus;
  botHealth?: BotHealthSnapshot;
  monitorStatus: MonitorStatus | null;
  monitorHealth?: MonitorHealth;
  scheduledIntervalMs?: number;
  lastCheckedAt: number | null;
  lastSuccessAt: number | null;
  hero?: HeroConfig;
  pages?: SitePagesConfig;
}

export interface PublicStatusResponse {
  ok: boolean;
  historyPending?: boolean;
  botStatus: BotStatus;
  botHealth?: BotHealthSnapshot;
  monitorStatus: MonitorStatus | null;
  monitorHealth?: MonitorHealth;
  scheduledIntervalMs?: number;
  lastCheckedAt: number | null;
  lastSuccessAt: number | null;
  authoritative: boolean | null;
  catalogVersion: number;
  presentationVersion?: number;
  totalCount: number;
  availableCount: number;
  soldOutCount: number;
  hero?: HeroConfig;
  pages?: SitePagesConfig;
}

export async function fetchPublicHeartbeat(signal?: AbortSignal): Promise<Partial<PublicStatusResponse>> {
  const response = await fetch("/api/public/heartbeat", { credentials: "omit", signal });
  const data: Partial<PublicStatusResponse> = await response.json();
  if (response.ok || (response.status === 503 && data.monitorHealth?.state === "data_stale")) return data;
  throw new ApiError("Live store updates are temporarily unavailable.", response.status);
}

export interface PublicPresentationResponse {
  joinUrl?: string | null;

  source?: "published" | "current" | "packaged";
  ok: boolean;
  version: number;
  updatedAt: number;
  publicOrigin: string;
  announcements: {
    inStock: AnnouncementTemplate;
    soldOut: AnnouncementTemplate;
  };
  widgetDefault: WidgetTemplateConfig;
  hero?: HeroConfig;
  pages?: SitePagesConfig;
}

export interface HistoryResponse extends SavedArchiveState {
  items: ListingItem[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  counts: {
    all: number;
    inStock: number;
    soldOut: number;
  };
  botStatus: BotStatus;
  botHealth?: BotHealthSnapshot;
  monitorStatus: MonitorStatus | null;
  monitorHealth?: MonitorHealth;
}

export interface PublicHistoryDetailResponse extends SavedArchiveState {
  ok: boolean;
  listing: ListingItem;
  monitorStatus: MonitorStatus | null;
  monitorHealth?: MonitorHealth;
  publicOrigin?: string;
}

export interface GuildChannelOption {
  id: string;
  name: string;
  type: number;
  parent_id?: string | null;
  canView?: boolean;
  canSend?: boolean;
  canEmbed?: boolean;
  canReadHistory?: boolean;
  writable?: boolean;
  permissionsChecked?: boolean;
  missingPermissions?: string[];
  remediation?: string;
}

export interface GuildRoleOption {
  id: string;
  name: string;
  managed?: boolean;
}

export type ServerStatus = "active" | "setup_required" | "not_installed" | "offline";

export interface ManagedServer {
  id: string;
  name: string;
  iconUrl: string | null;
  isOwner: boolean;
  isInstalled: boolean;
  status: ServerStatus;
  statusReason: string;
  config: {
    customizations?: import("../../shared/customizations").ServerCustomizations;
    automationStatus?: { eventId?: string; error?: string; checkedAt?: number; lastSuccessAt?: number; nextStickyAt?: number; failures?: Record<string, string> } | null;
    channelId: string;
    channelName: string | null;
    channelMissing: boolean;
    channelPermissionError?: boolean;
    channelMissingPermissions?: string[];
    channelRemediation?: string | null;
    roleIds: string[];
    environment: "production" | "test";
    widgetTemplateId?: string;
  };
  widgets: WidgetDeployment[];
  channels: GuildChannelOption[];
  roles: GuildRoleOption[];
  controlsError: string | null;
  inviteUrl: string;
}

export interface DashboardServersResponse {
  servers: ManagedServer[];
  appId: string;
  publicOrigin?: string;
  widgetDefault?: WidgetTemplateConfig;
  widgetTemplates?: WidgetTemplateConfig[];
  announcements?: PublicPresentationResponse["announcements"];
  previewListings?: ListingItem[];
  monitorStatus?: MonitorStatus | null;
  refreshedAt: number;
}

export interface EmbedConfig {
  color: string;
  titlePrefix: string;
  footerText: string;
  galleryHeading: string;
  storeButtonLabel: string;
  soldOutButtonLabel: string;
  showDetectionTime: boolean;
  showLastVerified: boolean;
}

export interface DeliveryLogEntry {
  id: string;
  listingId: string;
  listingName: string;
  guildId: string;
  channelId: string;
  messageId?: string;
  method: "auto" | "manual" | "test" | "setup" | "recovery";
  environment: "production" | "test";
  status: "delivered" | "failed" | "updated";
  httpStatus?: number;
  error?: string;
  timestamp: number;
}

export interface SentListingMessageMeta {
  listingId: string;
  channelId: string;
  messageId?: string;
  sentAt: number;
  updatedAt?: number;
  updatedSoldOutAt?: number;
  isSoldOutRendered?: boolean;
}

export interface WidgetSyncHistoryEntry {
  timestamp: number;
  status: "ok" | "error" | "skipped";
  httpStatus?: number;
  error?: string;
  trigger: string;
  contentHash?: string;
}

export interface WidgetDeployment {
  id: string;
  guildId: string;
  channelId: string;
  messageId: string;
  deployedAt: number;
  deployedBy?: string;
  deployedByUsername?: string;
  lastSyncedAt?: number;
  lastAttemptedSyncAt?: number;
  lastSyncStatus?: "ok" | "error" | "skipped";
  lastSyncError?: string;
  templateId?: string;
  customTemplate?: WidgetTemplateConfig | null;
  configVersion?: number;
  lastCatalogVersion?: number;
  lastContentHash?: string;
  renderVersion?: number;
  history?: WidgetSyncHistoryEntry[];
}

export interface AdminConnectedGuild {
  id: string;
  name: string;
  iconUrl: string | null;
  memberCount: number | null;
  inBotGuilds: boolean;
  channelId: string;
  channelName?: string | null;
  channelMissing?: boolean;
  channelPermissionError?: boolean;
  channelMissingPermissions?: string[];
  channelRemediation?: string | null;
  roleIds: string[];
  environment: "production" | "test";
  configured: boolean;
  widgetTemplateId?: string;
  sentListingIds: Record<string, boolean>;
  sentMessages?: Record<string, SentListingMessageMeta>;
  widget?: WidgetDeployment | null;
  widgets?: WidgetDeployment[];
}

export interface ListingImageSlot {
  index: number;
  exists: boolean;
  storage: "r2" | "kv" | "external" | "empty";
  size: number;
  contentType: string;
  etag: string | null;
  url: string | null;
  sourceUrl: string | null;
}

export interface ListingImagesResponse {
  ok: boolean;
  listingId: string;
  listingName: string;
  isAvailable: boolean;
  slots: ListingImageSlot[];
  widgetSourceSlot?: number | null;
  widgetArtworkCustom?: boolean;
  defaultWidgetSlot?: number | null;
  artworkSync?: { widgets: number; announcements: number; failures: number };
  payloadUrls: string[];
  r2Bound: boolean;
}

export interface AdminOverviewResponse {
  botStatus: BotStatus;
  botHealth?: BotHealthSnapshot;
  catalogVersion?: number;
  monitorStatus: MonitorStatus | null;
  monitorHealth?: MonitorHealth;
  scheduledIntervalMs?: number;
  monitorLogs: MonitorLogEntry[];
  embedConfig: EmbedConfig;
  presentationConfig?: PresentationConfigBundle;
  deliveryLogs: DeliveryLogEntry[];
  connectedGuilds: AdminConnectedGuild[];
  widgets?: WidgetDeployment[];
  listings: ListingItem[];
  stats: {
    totalListings: number;
    availableListings: number;
    soldOutListings: number;
    connectedServers: number;
    configuredServers: number;
    testServers: number;
    deployedWidgets?: number;
    recentFailures: number;
  };
}

export interface AdminMonitorUpdatesResponse {
  changed: boolean;
  botStatus: BotStatus;
  botHealth?: BotHealthSnapshot;
  checkedAt?: number | null;
  catalogVersion?: number;
  monitorStatus?: MonitorStatus | null;
  monitorHealth?: MonitorHealth;
  monitorLogs?: MonitorLogEntry[];
  listings?: ListingItem[];
}

export interface BotCommandOptionDef {
  name: string;
  description: string;
  type: number;
  required?: boolean;
}

export interface BotCommandComparison {
  name: string;
  type?: number;
  description: string;
  defaultMemberPermissions: string | null;
  integrationTypes?: number[];
  contexts?: number[];
  options: BotCommandOptionDef[];
  syncState: "synced" | "outdated" | "missing";
  liveId: string | null;
  liveVersion: string | null;
  liveDescription: string | null;
  diffReason: string | null;
}

export interface BotCommandSyncRecord {
  syncedAt: number;
  syncedBy: string;
  scope: "global" | "guild";
  guildId?: string;
  ok: boolean;
  httpStatus: number;
  commandCount: number;
  commandNames: string[];
  error?: string;
}

export type BotCommandSyncMeta = BotCommandSyncRecord & {
  lastSuccess?: BotCommandSyncRecord | null;
  lastFailure?: BotCommandSyncRecord | null;
};

export interface GuildCommandAvailabilityItem {
  guildId: string;
  guildName: string;
  hasCommandsScope: boolean;
  httpStatus: number;
  guildCommandCount: number;
  widgetStatus:
    | "available_global"
    | "available_guild"
    | "duplicate_conflict"
    | "missing_scope"
    | "missing_command"
    | "error";
  detail: string;
  guildCommandNames: string[];
  hasDuplicateWidget?: boolean;
  hasStaleGuildOverrides?: boolean;
  guildWidgetOutdated?: boolean;
}

export interface BotReadinessCheck {
  id: string;
  label: string;
  category: "registration" | "execution" | "availability";
  status: "pass" | "warn" | "fail";
  summary: string;
  remediation?: string;
}

export interface RichPresenceAdminResponse {
  ok: boolean;
  config: RichPresenceConfig;
  revision: number;
  snapshot?: import("../../shared/richPresence").RichPresenceSnapshot;
  service: {
    online: boolean;
    profilePaused?: boolean;
    connected: boolean;
    lastHeartbeatAt: number | null;
    activity: string | null;
    phase?: import("../../shared/richPresence").PresencePhase | null;
    error: string | null;
    webhookConfigured: boolean;
  };
  webhookCard: {
    exists: boolean;
    pending: boolean;
    error: string | null;
  };
}

export interface AdminBotStateResponse {
  ok: boolean;
  botStatus: BotStatus;
  botHealth?: BotHealthSnapshot;
  identity: {
    ok: boolean;
    appId: string;
    envAppId?: string;
    appIdMismatch?: boolean;
    botUser: {
      id: string;
      username: string;
      globalName: string | null;
      avatarUrl: string | null;
    } | null;
    application: {
      id: string;
      name: string;
      description: string;
      interactionsEndpointUrl: string | null;
      botPublic?: boolean | null;
      installScopes?: string[];
      guildInstallScopes?: string[];
      hasGuildCommandsInstallScope?: boolean | null;
    } | null;
    error?: string;
  };
  liveCommandsOk: boolean;
  liveCommandsError: string | null;
  totalLocalCommands: number;
  totalRemoteCommands: number;
  comparisons: BotCommandComparison[];
  extraRemoteCommands: Array<{ id: string; name: string; description: string }>;
  syncedCount: number;
  missingCount: number;
  outdatedCount: number;
  allInSync: boolean;
  syncMeta: BotCommandSyncMeta | null;
  availability?: GuildCommandAvailabilityItem[] | null;
  readinessChecks?: BotReadinessCheck[];
  guilds?: Array<{
    id: string;
    name: string;
    inviteUrl: string;
  }>;
  environment: {
    botTokenConfigured: boolean;
    publicKeyConfigured: boolean;
    clientSecretConfigured: boolean;
    kvBound: boolean;
    d1Bound?: boolean;
    r2Bound: boolean;
    publicOrigin: string;
    interactionsUrl: string;
  };
  counts: {
    connectedServers: number;
    deployedWidgets: number;
  };
}

export interface BotRefreshResponse {
  ok: boolean;
  refreshedAt: number;
  error?: string | null;
  steps: {
    commands: { ran: boolean; ok: boolean; count: number; error?: string };
    guilds: { ran: boolean; count: number };
    widgets: { ran: boolean; refreshed: number; skipped?: number; failed: number };
    caches: { ran: boolean };
  };
  botState: AdminBotStateResponse;
}

export interface AdminEmojisResponse {
  ok: boolean;
  botOnline: boolean;
  appId: string;
  applicationEmojis: DiscordEmojiRef[];
  guildEmojis: DiscordEmojiRef[];
  recentEmojis: DiscordEmojiRef[];
  errors?: string[];
}

export interface PresentationBundleResponse {
  packagedVersion?: number;
  publication?: {
    revision: number; hasDraft: boolean; draftUpdatedAt: number; pageCount: number; moduleCount: number;
    operationalSyncPending: boolean; changedPages: string[];
    changes?: { field: string; before: string; after: string }[];
    active: { id: string; version: number; publishedAt: number; hash: string };
    history: { id: string; version: number; publishedAt: number; hash: string }[];
  };
  ok: boolean;
  bundle: PresentationConfigBundle;
  widgetRefresh?: { refreshed: number; skipped: number; failed: number } | null;
  savedAt?: number;
}

export interface AdminWidgetsResponse {
  ok: boolean;
  widgets: WidgetDeployment[];
  guilds: Array<{
    id: string;
    name: string;
    inBotGuilds: boolean;
    alertChannelId: string;
    widgetTemplateId: string;
    channels: GuildChannelOption[];
  }>;
  widgetDefault: WidgetTemplateConfig;
  widgetTemplates: WidgetTemplateConfig[];
  configVersion: number;
}

export interface BulkEditResultItem {
  guildId: string;
  listingId: string;
  listingName?: string;
  ok: boolean;
  skippedNotSent?: boolean;
  messageId?: string;
  channelId?: string;
  error?: string;
}

export interface DispatchEditResponse {
  ok: boolean;
  scope: "listing" | "bulk";
  results: BulkEditResultItem[];
  updatedCount: number;
  skippedCount: number;
  failedCount: number;
  deliveryLogs: DeliveryLogEntry[];
}

export interface RecoverableEmbedPreview {
  guildId: string;
  channelId: string;
  messageId: string;
  jumpUrl: string;
  authorId: string | null;
  authorUsername: string | null;
  isBotAuthor: boolean;
  createdAt: string | null;
  createdAtMs: number;
  editedAt: string | null;
  title: string;
  description: string;
  imageUrl: string | null;
  componentCount: number;
  embedCount: number;
}

export interface RecoverableEmbedConflict {
  alreadyLinkedListingId: string | null;
  alreadyLinkedGuildId: string | null;
  alreadyLinkedChannelId: string | null;
  guildAlreadyTracksDifferentMessage: {
    listingId: string;
    messageId: string;
    channelId: string;
  } | null;
}

export interface RecoverPreviewResponse {
  ok: boolean;
  httpStatus: number;
  preview: RecoverableEmbedPreview;
  conflicts: RecoverableEmbedConflict;
  listingName: string;
  listingIsAvailable: boolean;
}

export interface RecoverExecuteResponse {
  ok: boolean;
  preview: RecoverableEmbedPreview;
  updatedInPlace: boolean;
  recoveredMeta: {
    guildId: string;
    channelId: string;
    messageId: string;
    listingId: string;
    sentAt: number;
  };
  deliveryLogs: DeliveryLogEntry[];
}

export class ApiError extends Error {
  status: number;
  missingPermissions?: string[];
  remediation?: string;
  constructor(
    message: string,
    status: number,
    details?: { missingPermissions?: string[]; remediation?: string }
  ) {
    super(message);
    this.status = status;
    this.missingPermissions = details?.missingPermissions;
    this.remediation = details?.remediation;
  }
}

export async function apiFetch<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    credentials: "same-origin",
    cache: "no-store",
    ...init,
    headers: {
      ...(init?.body ? { "Content-Type": "application/json" } : {}),
      ...(init?.headers || {}),
    },
  });

  const text = await res.text();
  let parsed: any = null;
  try {
    parsed = text ? JSON.parse(text) : null;
  } catch {
    parsed = null;
  }

  if (!res.ok) {
    const message = parsed?.error || parsed?.message || `Request failed (${res.status})`;
    throw new ApiError(message, res.status, {
      missingPermissions: Array.isArray(parsed?.missingPermissions)
        ? parsed.missingPermissions
        : undefined,
      remediation: typeof parsed?.remediation === "string" ? parsed.remediation : undefined,
    });
  }

  return parsed as T;
}

import { neutralizeDiscordMentions } from "./variables";
import { formatStoreCheckEastern, type StoreCheckTiming, type StoreMonitoringState } from "./storeMonitoring";

export type RichPresenceActivityType =
  | "playing"
  | "streaming"
  | "listening"
  | "watching"
  | "competing"
  | "custom";

export type RichPresenceStatus = "online" | "idle" | "dnd" | "invisible";
export type RichPresenceTimestampMode = "none" | "last-check" | "next-check" | "last-check-time";
export type PresenceTimeZone = "America/New_York" | "UTC" | "Etc/GMT+5";

export interface RichPresenceConfig {
  enabled: boolean;
  automaticStoreStatus: boolean;
  status: RichPresenceStatus;
  activityType: RichPresenceActivityType;
  activityName: string;
  activityState: string;
  timeZone: PresenceTimeZone;
  timeFormat: "12h" | "24h";
  showSeconds: boolean;
  streamUrl: string;
  webhookCardEnabled: boolean;
  webhookTitle: string;
  webhookDescription: string;
  webhookTimestampMode: RichPresenceTimestampMode;
  webhookButtonLabel: string;
  webhookButtonUrl: string;
}

export interface RichPresenceSnapshot {
  storeCheckTiming?: StoreCheckTiming;
  storeMonitoringState?: StoreMonitoringState;
  now?: number;
  lastCheckedAt?: number | null;
  lastSuccessAt?: number | null;
  lastCheckSource?: string | null;
  scheduledIntervalMs?: number | null;
  totalCount?: number;
  availableCount?: number;
  soldOutCount?: number;
  monitorStatus?: string | null;
  latestListing?: {
    id?: string;
    name?: string;
    isAvailable?: boolean;
    detectedAt?: number | null;
  } | null;
  siteUrl?: string;
}

export interface RichPresenceActivity {
  name: string;
  type: RichPresenceActivityType;
  state?: string;
  url?: string;
}

export const DEFAULT_RICH_PRESENCE_CONFIG: RichPresenceConfig = {
  enabled: false,
  automaticStoreStatus: true,
  status: "online",
  activityType: "watching",
  activityName: "Everfall Limited Watcher",
  activityState: "Monitoring {available_count} in-stock listings",
  timeZone: "America/New_York",
  timeFormat: "12h",
  showSeconds: false,
  streamUrl: "",
  webhookCardEnabled: false,
  webhookTitle: "Everfall Limited Watcher",
  webhookDescription: "Latest listing: {latest_listing} ({latest_listing_status})",
  webhookTimestampMode: "last-check",
  webhookButtonLabel: "Visit Everfall Limited Watcher",
  webhookButtonUrl: "https://everfall-limited-watcher.itschase.workers.dev/",
};

export const RICH_PRESENCE_VARIABLES = [
  { token: "{latest_listing}", description: "Name of the newest listing." },
  { token: "{latest_listing_id}", description: "ID of the newest listing." },
  { token: "{latest_listing_status}", description: "In Stock or Sold Out for the newest listing." },
  { token: "{last_checked_at}", description: "Latest store-check time using your time zone and clock format." },
  { token: "{last_checked_et}", description: "Latest store-check time in Eastern Time (EST/EDT)." },
  { token: "{last_checked_utc}", description: "Latest store-check time in UTC." },
  { token: "{last_checked_date}", description: "Date of the latest check in your selected time zone." },
  { token: "{check_source}", description: "Source of the latest check, including Scrapling or manual." },
  { token: "{check_interval}", description: "Expected interval saved in Pages → Shared content." },
  { token: "{next_check_at}", description: "Next expected check time using your selected clock." },
  { token: "{last_checked_relative}", description: "Discord relative timestamp for the latest check." },
  { token: "{time_since_check}", description: "Elapsed time since the latest store check." },
  { token: "{next_check_in}", description: "Time until the next expected store check." },
  { token: "{last_success_at}", description: "Latest successful check time using your selected clock." },
  { token: "{available_count}", description: "Current in-stock listing count." },
  { token: "{sold_out_count}", description: "Current sold-out listing count." },
  { token: "{total_count}", description: "Total listing count." },
  { token: "{monitor_status}", description: "Current monitor health." },
  { token: "{activity_name}", description: "The rendered activity name." },
  { token: "{activity_state}", description: "The rendered activity state." },
  { token: "{site_url}", description: "The public site URL." },
] as const;

const VALID_ACTIVITY_TYPES = new Set<RichPresenceActivityType>([
  "playing",
  "streaming",
  "listening",
  "watching",
  "competing",
  "custom",
]);
const VALID_STATUSES = new Set<RichPresenceStatus>(["online", "idle", "dnd", "invisible"]);
const VALID_TIMESTAMP_MODES = new Set<RichPresenceTimestampMode>([
  "none",
  "last-check",
  "next-check",
  "last-check-time",
]);
const VALID_TIME_ZONES = new Set<PresenceTimeZone>(["America/New_York", "UTC", "Etc/GMT+5"]);
const KNOWN_TOKENS = new Set(
  RICH_PRESENCE_VARIABLES.map(({ token }) => token.slice(1, -1))
);

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function normalizeText(value: unknown, fallback: string, maxLength: number): string {
  return typeof value === "string" ? value.trim().slice(0, maxLength) : fallback;
}

function getHttpsUrl(value: unknown): string {
  if (typeof value !== "string" || !value.trim()) return "";
  try {
    const url = new URL(value.trim());
    if (url.protocol !== "https:") return "";
    return url.toString();
  } catch {
    return "";
  }
}

function isSupportedStreamUrl(value: string): boolean {
  if (!value) return false;
  try {
    const host = new URL(value).hostname.toLowerCase().replace(/^www\./, "");
    return (
      host === "twitch.tv" ||
      host.endsWith(".twitch.tv") ||
      host === "youtube.com" ||
      host.endsWith(".youtube.com") ||
      host === "youtu.be"
    );
  } catch {
    return false;
  }
}

export function normalizeRichPresenceConfig(value: unknown): RichPresenceConfig {
  const raw = asRecord(value);
  const activityType = raw.activityType as RichPresenceActivityType;
  const status = raw.status as RichPresenceStatus;
  const timestampMode = raw.webhookTimestampMode as RichPresenceTimestampMode;

  return {
    enabled: raw.enabled === true,
    automaticStoreStatus: raw.automaticStoreStatus !== false,
    status: VALID_STATUSES.has(status) ? status : DEFAULT_RICH_PRESENCE_CONFIG.status,
    activityType: VALID_ACTIVITY_TYPES.has(activityType)
      ? activityType
      : DEFAULT_RICH_PRESENCE_CONFIG.activityType,
    activityName: normalizeText(
      raw.activityName,
      DEFAULT_RICH_PRESENCE_CONFIG.activityName,
      128
    ),
    activityState: normalizeText(raw.activityState, DEFAULT_RICH_PRESENCE_CONFIG.activityState, 128),
    timeZone: VALID_TIME_ZONES.has(raw.timeZone as PresenceTimeZone) ? raw.timeZone as PresenceTimeZone : DEFAULT_RICH_PRESENCE_CONFIG.timeZone,
    timeFormat: raw.timeFormat === "24h" ? "24h" : "12h",
    showSeconds: raw.showSeconds === true,
    streamUrl: getHttpsUrl(raw.streamUrl),
    webhookCardEnabled: raw.webhookCardEnabled === true,
    webhookTitle: normalizeText(raw.webhookTitle, DEFAULT_RICH_PRESENCE_CONFIG.webhookTitle, 256),
    webhookDescription: normalizeText(
      raw.webhookDescription,
      DEFAULT_RICH_PRESENCE_CONFIG.webhookDescription,
      4096
    ),
    webhookTimestampMode: VALID_TIMESTAMP_MODES.has(timestampMode)
      ? timestampMode
      : DEFAULT_RICH_PRESENCE_CONFIG.webhookTimestampMode,
    webhookButtonLabel: normalizeText(
      raw.webhookButtonLabel,
      DEFAULT_RICH_PRESENCE_CONFIG.webhookButtonLabel,
      80
    ),
    webhookButtonUrl: getHttpsUrl(raw.webhookButtonUrl),
  };
}

export function validateRichPresenceConfig(value: unknown): string[] {
  const raw = asRecord(value);
  const config = normalizeRichPresenceConfig(raw);
  const errors: string[] = [];
  if (raw.timeZone !== undefined && !VALID_TIME_ZONES.has(raw.timeZone as PresenceTimeZone)) errors.push("Choose a supported time zone.");
  if (raw.timeFormat !== undefined && raw.timeFormat !== "12h" && raw.timeFormat !== "24h") errors.push("Choose a 12-hour or 24-hour clock.");
  if (raw.showSeconds !== undefined && typeof raw.showSeconds !== "boolean") errors.push("Show seconds must be a boolean.");

  if (typeof raw.enabled !== "boolean") errors.push("Enabled must be a boolean.");
  if (raw.automaticStoreStatus !== undefined && typeof raw.automaticStoreStatus !== "boolean") {
    errors.push("Automatic store status must be a boolean.");
  }
  if (!VALID_STATUSES.has(raw.status as RichPresenceStatus)) errors.push("Choose a valid bot status.");
  if (!VALID_ACTIVITY_TYPES.has(raw.activityType as RichPresenceActivityType)) {
    errors.push("Choose a valid activity type.");
  }
  if (typeof raw.activityName !== "string" || !raw.activityName.trim()) {
    errors.push("Activity name is required.");
  } else if (raw.activityName.trim().length > 128) {
    errors.push("Activity name must be 128 characters or fewer.");
  }
  if (typeof raw.activityState !== "string" || raw.activityState.length > 128) {
    errors.push("Activity state must be 128 characters or fewer.");
  }
  if (config.activityType === "streaming" && !isSupportedStreamUrl(config.streamUrl)) {
    errors.push("Streaming requires a valid Twitch or YouTube HTTPS URL.");
  } else if (raw.streamUrl && !config.streamUrl) {
    errors.push("Stream URL must be a valid HTTPS URL.");
  }
  if (typeof raw.webhookCardEnabled !== "boolean") {
    errors.push("Webhook card enabled must be a boolean.");
  }
  if (typeof raw.webhookTitle !== "string" || raw.webhookTitle.length > 256) {
    errors.push("Webhook title must be 256 characters or fewer.");
  }
  if (typeof raw.webhookDescription !== "string" || raw.webhookDescription.length > 4096) {
    errors.push("Webhook description must be 4,096 characters or fewer.");
  }
  if (!VALID_TIMESTAMP_MODES.has(raw.webhookTimestampMode as RichPresenceTimestampMode)) {
    errors.push("Choose a valid webhook timestamp mode.");
  }
  if (typeof raw.webhookButtonLabel !== "string" || raw.webhookButtonLabel.length > 80) {
    errors.push("Webhook button label must be 80 characters or fewer.");
  }
  if (raw.webhookButtonUrl && !config.webhookButtonUrl) {
    errors.push("Webhook button URL must be a valid HTTPS URL.");
  }
  const hasButtonLabel =
    typeof raw.webhookButtonLabel === "string" && Boolean(raw.webhookButtonLabel.trim());
  const hasButtonUrl = typeof raw.webhookButtonUrl === "string" && Boolean(raw.webhookButtonUrl.trim());
  if (hasButtonLabel !== hasButtonUrl) {
    errors.push("Set both a webhook button label and HTTPS URL, or clear both.");
  }

  const templates = [
    config.activityName,
    config.activityState,
    config.webhookTitle,
    config.webhookDescription,
  ];
  const unknownTokens = [...new Set(
    templates.flatMap((template) =>
      [...template.matchAll(/\{([a-zA-Z0-9_]+)\}/g)]
        .map((match) => match[1].toLowerCase())
        .filter((token) => !KNOWN_TOKENS.has(token))
    )
  )];
  if (unknownTokens.length) {
    errors.push(`Unknown template variable${unknownTokens.length === 1 ? "" : "s"}: ${unknownTokens.join(", ")}.`);
  }

  return [...new Set(errors)];
}

function formatDuration(milliseconds: number): string {
  const seconds = Math.max(0, Math.floor(milliseconds / 1000));
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const remainder = seconds % 60;
  if (hours) return `${hours}h ${minutes}m`;
  if (minutes) return `${minutes}m ${remainder}s`;
  return `${remainder}s`;
}

function formatCheckTime(timestamp: number | null | undefined, config: RichPresenceConfig, timeZone = config.timeZone): string {
  if (!timestamp || !Number.isFinite(timestamp)) return "Not checked";
  const time = new Intl.DateTimeFormat("en-US", {
    hour: "numeric",
    minute: "2-digit",
    ...(config.showSeconds ? { second: "2-digit" as const } : {}),
    hourCycle: config.timeFormat === "24h" ? "h23" : "h12",
    timeZone,
    timeZoneName: "short",
  }).format(new Date(timestamp));
  return time.replace("GMT-5", "EST");
}

function templateValues(snapshot: RichPresenceSnapshot, config: RichPresenceConfig): Record<string, string> {
  const now = snapshot.now ?? Date.now();
  const checkedAt = snapshot.lastCheckedAt ?? null;
  const nextCheckAt =
    checkedAt && snapshot.scheduledIntervalMs
      ? checkedAt + snapshot.scheduledIntervalMs
      : null;
  const latest = snapshot.latestListing;
  const values: Record<string, string> = {
    latest_listing: latest?.name?.trim() || "No recent listing",
    latest_listing_id: latest?.id || "",
    latest_listing_status: latest
      ? latest.isAvailable
        ? "In Stock"
        : "Sold Out"
      : "Unknown",
    last_checked_at: formatCheckTime(checkedAt, config),
    last_checked_et: formatCheckTime(checkedAt, config, "America/New_York"),
    last_checked_utc: formatCheckTime(checkedAt, config, "UTC"),
    last_checked_date: checkedAt ? new Intl.DateTimeFormat("en-US", { timeZone: config.timeZone, year: "numeric", month: "short", day: "numeric" }).format(new Date(checkedAt)) : "Not checked",
    check_source: ({ scrapling: "Scrapling", "cron-fetch": "Store monitor", manual: "Manual", scheduled: "Scheduled", "slash-check": "Discord /check" } as Record<string, string>)[snapshot.lastCheckSource || ""] || "Unknown",
    check_interval: snapshot.scheduledIntervalMs ? `${Math.round(snapshot.scheduledIntervalMs / 60_000)}m` : "Unknown",
    next_check_at: nextCheckAt ? formatCheckTime(nextCheckAt, config) : "Unknown",
    last_checked_relative: checkedAt
      ? `<t:${Math.floor(checkedAt / 1000)}:R>`
      : "Not checked",
    time_since_check: checkedAt ? formatDuration(now - checkedAt) : "Not checked",
    next_check_in: nextCheckAt
      ? nextCheckAt > now
        ? formatDuration(nextCheckAt - now)
        : "Due now"
      : "Unknown",
    last_success_at: formatCheckTime(snapshot.lastSuccessAt, config),
    available_count: String(Math.max(0, snapshot.availableCount ?? 0)),
    sold_out_count: String(Math.max(0, snapshot.soldOutCount ?? 0)),
    total_count: String(Math.max(0, snapshot.totalCount ?? 0)),
    monitor_status: snapshot.monitorStatus?.trim() || "Unknown",
    site_url: snapshot.siteUrl || "",
    activity_name: "",
    activity_state: "",
  };
  return values;
}

export function resolveRichPresenceTemplate(
  template: string,
  values: Record<string, string>
): string {
  const rendered = template.replace(/\{([a-zA-Z0-9_]+)\}/g, (_match, rawKey: string) => {
    return values[rawKey.toLowerCase()] ?? "";
  });
  return neutralizeDiscordMentions(rendered).replace(/[ \t]{2,}/g, " ").trim();
}

export function buildRichPresenceActivity(
  configValue: unknown,
  snapshot: RichPresenceSnapshot
): RichPresenceActivity | null {
  const config = normalizeRichPresenceConfig(configValue);
  if (!config.enabled) return null;

  const values = templateValues(snapshot, config);
  const name = resolveRichPresenceTemplate(config.activityName, values).slice(0, 128);
  const state = resolveRichPresenceTemplate(config.activityState, values).slice(0, 128);
  if (!name) return null;

  return {
    name,
    type: config.activityType,
    ...(state ? { state } : {}),
    ...(config.activityType === "streaming" ? { url: config.streamUrl } : {}),
  };
}

export function buildDiscordStorePresence(config: RichPresenceConfig, snapshot: RichPresenceSnapshot): {
  status: RichPresenceStatus;
  activity: RichPresenceActivity | null;
} {
  if (!config.enabled || !config.automaticStoreStatus) {
    return { status: config.status, activity: buildRichPresenceActivity(config, snapshot) };
  }

  const available = snapshot.storeMonitoringState === "verification_successful";
  const waiting = snapshot.storeMonitoringState === "monitoring_pending";
  const checkedAt = snapshot.lastCheckedAt;
  const lastCheck = checkedAt
    ? `Last check ${formatStoreCheckEastern(checkedAt, config.showSeconds, config.timeFormat)}`
    : "No check time available";
  const state = available ? `Watching Everfall Store · ${lastCheck}`
    : waiting ? "Awaiting first store check"
    : `Live updates unavailable · ${lastCheck}`;
  return {
    status: available ? "online" : "idle",
    activity: { name: "Everfall Limited Watcher", type: "custom", state },
  };
}

export function buildRichPresenceWebhookPayload(
  configValue: unknown,
  snapshot: RichPresenceSnapshot
): Record<string, unknown> | null {
  const config = normalizeRichPresenceConfig(configValue);
  if (!config.webhookCardEnabled) return null;

  const values = templateValues(snapshot, config);
  const activity = buildRichPresenceActivity({ ...config, enabled: true }, snapshot);
  values.activity_name = activity?.name || config.activityName;
  values.activity_state = activity?.state || config.activityState;

  const description =
    resolveRichPresenceTemplate(config.webhookDescription, values).slice(0, 4096) ||
    "Store monitoring status is available on the website.";
  const fields: Array<{ name: string; value: string; inline: boolean }> = [];
  if (config.webhookTimestampMode === "last-check-time" && snapshot.lastCheckedAt) {
    fields.push({ name: "Last store check", value: formatCheckTime(snapshot.lastCheckedAt, config), inline: true });
  } else if (config.webhookTimestampMode === "last-check" && snapshot.lastCheckedAt) {
    fields.push({
      name: "Last store check",
      value: `<t:${Math.floor(snapshot.lastCheckedAt / 1000)}:R>`,
      inline: true,
    });
  } else if (
    config.webhookTimestampMode === "next-check" &&
    snapshot.lastCheckedAt &&
    snapshot.scheduledIntervalMs
  ) {
    fields.push({
      name: "Next expected check",
      value: `<t:${Math.floor((snapshot.lastCheckedAt + snapshot.scheduledIntervalMs) / 1000)}:R>`,
      inline: true,
    });
  }

  const components =
    config.webhookButtonLabel && config.webhookButtonUrl
      ? [
          {
            type: 1,
            components: [
              {
                type: 2,
                style: 5,
                label: config.webhookButtonLabel,
                url: config.webhookButtonUrl,
              },
            ],
          },
        ]
      : [];

  return {
    allowed_mentions: { parse: [] },
    embeds: [
      {
        title: resolveRichPresenceTemplate(config.webhookTitle, values).slice(0, 256),
        description,
        color: 0x27272a,
        fields,
        footer: { text: "Everfall Limited Watcher" },
      },
    ],
    components,
  };
}

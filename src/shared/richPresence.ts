import { neutralizeDiscordMentions } from "./variables";
import { formatStoreCheckEastern, type StoreCheckTiming, type StoreMonitoringState } from "./storeMonitoring";

// Keep an optional outbound socket off if the deployment flag is missing or invalid.
export function isDiscordProfileActivityPaused(value: unknown): boolean {
  return value !== "false";
}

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

export const CONTEXTUAL_PRESENCE_PHASES = ["sending_alerts", "release_announced", "alert_delivery_issue", "history_pending", "check_due"] as const;
export const PRESENCE_PHASES = [
  { id: "verified", label: "Store verified", description: "The latest store check succeeded." },
  { id: "sending_alerts", label: "Sending release alerts", description: "Discord deliveries for a newly detected vehicle are pending." },
  { id: "release_announced", label: "Release announced", description: "The bot delivered the release alerts." },
  { id: "alert_delivery_issue", label: "Alert delivery issue", description: "At least one release alert could not be confirmed." },
  { id: "history_pending", label: "History updating", description: "Monitoring is active while vehicle history catches up." },
  { id: "check_due", label: "Store check due", description: "The next check is expected and is still within the grace period." },
  { id: "verification_failed", label: "Check could not verify stock", description: "The latest check could not verify the storefront." },
  { id: "check_overdue", label: "Store check overdue", description: "A successful store check has not arrived within the expected window." },
  { id: "unavailable", label: "Monitoring unavailable", description: "The monitor cannot read or verify its live status." },
  { id: "awaiting_first_check", label: "Waiting for first check", description: "No store check has been recorded yet." },
] as const;
export type PresencePhase = typeof PRESENCE_PHASES[number]["id"];
export type ContextualPresencePhase = typeof CONTEXTUAL_PRESENCE_PHASES[number];

export interface PresencePhaseLayout {
  mode: "inherit" | "default" | "custom" | "hidden";
  status: RichPresenceStatus;
  activityType: RichPresenceActivityType;
  activityName: string;
  activityState: string;
  streamUrl: string;
}

export interface PresenceRelease {
  phase: "sending_alerts" | "release_announced" | "alert_delivery_issue";
  updatedAt: number;
  listingId: string;
  listingName: string;
  sent: number;
  total: number;
}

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
  phaseLayouts: Partial<Record<PresencePhase, PresencePhaseLayout>>;
  phaseOrder: ContextualPresencePhase[];
  releaseDisplayMinutes: number;
  activitySettingsLocked: boolean;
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
  monitoringUnavailable?: boolean;
  historyPending?: boolean;
  release?: PresenceRelease | null;
  now?: number;
  lastCheckedAt?: number | null;
  lastSuccessAt?: number | null;
  lastCheckSource?: string | null;
  scheduledIntervalMs?: number | null;
  totalCount?: number;
  availableCount?: number;
  verifiedDropCount?: number | null;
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
  phaseLayouts: {},
  phaseOrder: [...CONTEXTUAL_PRESENCE_PHASES],
  releaseDisplayMinutes: 10,
  activitySettingsLocked: false,
  webhookCardEnabled: false,
  webhookTitle: "Everfall Limited Watcher",
  webhookDescription: "Latest listing: {latest_listing} ({latest_listing_status})",
  webhookTimestampMode: "last-check",
  webhookButtonLabel: "Visit Everfall Limited Watcher",
  webhookButtonUrl: "https://everfall-limited-watcher.itschase.workers.dev/",
};

export const RICH_PRESENCE_VARIABLES = [
  { token: "{phase}", description: "Name of the active activity phase." },
  { token: "{last_check_line}", description: "Last check with date, time and time zone, or an unavailable label." },
  { token: "{release_name}", description: "Vehicle name from the latest alert delivery." },
  { token: "{release_id}", description: "Package ID from the latest alert delivery." },
  { token: "{alerts_sent}", description: "Number of confirmed Discord deliveries for the latest release." },
  { token: "{alert_destinations}", description: "Number of configured destinations for the latest release." },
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
const CONTEXTUAL_PHASE_SET = new Set<PresencePhase>(CONTEXTUAL_PRESENCE_PHASES);
const PHASE_STATE_TEXT: Record<PresencePhase, string> = {
  verified: "Watching Everfall Store · {last_check_line}",
  sending_alerts: "Sending alerts for {release_name} · {alerts_sent}/{alert_destinations}",
  release_announced: "{release_name} announced · {alerts_sent} sent",
  alert_delivery_issue: "Alert delivery delayed · {alerts_sent}/{alert_destinations} sent",
  history_pending: "History update pending · {last_check_line}",
  check_due: "Store check due · {last_check_line}",
  verification_failed: "Live updates unavailable · {last_check_line}",
  check_overdue: "Live updates unavailable · {last_check_line}",
  unavailable: "Live updates unavailable · {last_check_line}",
  awaiting_first_check: "Awaiting first store check",
};

export function defaultPresencePhaseLayout(phase: PresencePhase): PresencePhaseLayout {
  const contextual = CONTEXTUAL_PHASE_SET.has(phase);
  return {
    mode: contextual ? "inherit" : "default",
    status: phase === "verified" || contextual ? "online" : "idle",
    activityType: "custom",
    activityName: "Everfall Limited Watcher",
    activityState: PHASE_STATE_TEXT[phase],
    streamUrl: "",
  };
}

export function getPresencePhaseLayout(config: RichPresenceConfig, phase: PresencePhase): PresencePhaseLayout {
  return config.phaseLayouts?.[phase] ?? defaultPresencePhaseLayout(phase);
}

export function presenceActivitySettings(config: RichPresenceConfig) {
  const {
    enabled, automaticStoreStatus, status, activityType, activityName, activityState, streamUrl,
    timeZone, timeFormat, showSeconds, phaseLayouts, phaseOrder, releaseDisplayMinutes,
  } = config;
  return {
    enabled, automaticStoreStatus, status, activityType, activityName, activityState, streamUrl,
    timeZone, timeFormat, showSeconds, phaseLayouts, phaseOrder, releaseDisplayMinutes,
  };
}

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

function normalizePresencePhases(value: unknown): RichPresenceConfig["phaseLayouts"] {
  const raw = asRecord(value);
  const result: RichPresenceConfig["phaseLayouts"] = {};
  for (const { id } of PRESENCE_PHASES) {
    if (!raw[id]) continue;
    const fallback = defaultPresencePhaseLayout(id);
    const layout = asRecord(raw[id]);
    const mode = layout.mode;
    result[id] = {
      mode: mode === "custom" || mode === "hidden" || mode === "default" || (mode === "inherit" && CONTEXTUAL_PHASE_SET.has(id))
        ? mode : fallback.mode,
      status: VALID_STATUSES.has(layout.status as RichPresenceStatus) ? layout.status as RichPresenceStatus : fallback.status,
      activityType: VALID_ACTIVITY_TYPES.has(layout.activityType as RichPresenceActivityType) ? layout.activityType as RichPresenceActivityType : fallback.activityType,
      activityName: normalizeText(layout.activityName, fallback.activityName, 128),
      activityState: normalizeText(layout.activityState, fallback.activityState, 128),
      streamUrl: getHttpsUrl(layout.streamUrl),
    };
  }
  return result;
}

function normalizePhaseOrder(value: unknown): ContextualPresencePhase[] {
  const allowed = new Set<string>(CONTEXTUAL_PRESENCE_PHASES);
  const order = Array.isArray(value) ? value.filter((id): id is ContextualPresencePhase => allowed.has(id)) : [];
  return [...new Set([...order, ...CONTEXTUAL_PRESENCE_PHASES])];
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
    phaseLayouts: normalizePresencePhases(raw.phaseLayouts),
    phaseOrder: normalizePhaseOrder(raw.phaseOrder),
    releaseDisplayMinutes: typeof raw.releaseDisplayMinutes === "number" && Number.isInteger(raw.releaseDisplayMinutes)
      ? Math.min(120, Math.max(0, raw.releaseDisplayMinutes)) : DEFAULT_RICH_PRESENCE_CONFIG.releaseDisplayMinutes,
    activitySettingsLocked: raw.activitySettingsLocked === true,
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
  if (raw.activitySettingsLocked !== undefined && typeof raw.activitySettingsLocked !== "boolean") errors.push("Activity lock must be a boolean.");
  if (raw.releaseDisplayMinutes !== undefined && (!Number.isInteger(raw.releaseDisplayMinutes) || Number(raw.releaseDisplayMinutes) < 0 || Number(raw.releaseDisplayMinutes) > 120)) {
    errors.push("Release display time must be 0–120 minutes.");
  }
  if (raw.phaseOrder !== undefined && (!Array.isArray(raw.phaseOrder) || JSON.stringify(raw.phaseOrder) !== JSON.stringify(config.phaseOrder))) {
    errors.push("Choose a priority for each optional activity phase.");
  }
  if (raw.phaseLayouts !== undefined && (!raw.phaseLayouts || typeof raw.phaseLayouts !== "object" || Array.isArray(raw.phaseLayouts))) {
    errors.push("Activity layouts must be saved by phase.");
  }
  for (const [phase, value] of Object.entries(asRecord(raw.phaseLayouts))) {
    const definition = PRESENCE_PHASES.find(item => item.id === phase);
    if (!definition) { errors.push("Unknown activity phase."); continue; }
    const layout = asRecord(value);
    const label = definition.label;
    if (!(["default", "custom", "hidden"].includes(String(layout.mode)) ||
      (layout.mode === "inherit" && CONTEXTUAL_PHASE_SET.has(definition.id)))) errors.push(`${label} needs a valid display setting.`);
    if (!VALID_STATUSES.has(layout.status as RichPresenceStatus)) errors.push(`${label} needs a valid Discord status.`);
    if (!VALID_ACTIVITY_TYPES.has(layout.activityType as RichPresenceActivityType)) errors.push(`${label} needs a valid activity type.`);
    if (typeof layout.activityName !== "string" || layout.activityName.length > 128 ||
      (layout.mode === "custom" && !layout.activityName.trim())) errors.push(`${label} needs an activity name of up to 128 characters.`);
    if (typeof layout.activityState !== "string" || layout.activityState.length > 128) errors.push(`${label} activity text must be 128 characters or fewer.`);
    if (layout.mode === "custom" && layout.activityType === "streaming" && !isSupportedStreamUrl(getHttpsUrl(layout.streamUrl))) {
      errors.push(`${label} needs a valid Twitch or YouTube HTTPS URL.`);
    }
  }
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
    ...Object.values(config.phaseLayouts).flatMap(layout => [layout.activityName, layout.activityState]),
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

function templateValues(snapshot: RichPresenceSnapshot, config: RichPresenceConfig, phase?: PresencePhase): Record<string, string> {
  const now = snapshot.now ?? Date.now();
  const checkedAt = snapshot.lastCheckedAt ?? null;
  const nextCheckAt =
    checkedAt && snapshot.scheduledIntervalMs
      ? checkedAt + snapshot.scheduledIntervalMs
      : null;
  const latest = snapshot.latestListing;
  const phaseLabel = PRESENCE_PHASES.find(item => item.id === phase)?.label ?? "";
  const checkDate = checkedAt ? new Intl.DateTimeFormat("en-US", { timeZone: config.timeZone, month: "short", day: "numeric" }).format(checkedAt) : "";
  const checkTime = checkedAt && (config.timeZone === "America/New_York"
    ? formatStoreCheckEastern(checkedAt, config.showSeconds, config.timeFormat)
    : `${checkDate}, ${formatCheckTime(checkedAt, config)}`);
  const values: Record<string, string> = {
    phase: phaseLabel,
    last_check_line: checkTime ? `Last check ${checkTime}` : "No check time available",
    release_name: snapshot.release?.listingName || "No recent release",
    release_id: snapshot.release?.listingId || "",
    alerts_sent: snapshot.release ? String(snapshot.release.sent) : "0",
    alert_destinations: snapshot.release ? String(snapshot.release.total) : "0",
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

export function resolvePresencePhase(config: RichPresenceConfig, snapshot: RichPresenceSnapshot): PresencePhase {
  const health = snapshot.storeMonitoringState;
  if (snapshot.monitoringUnavailable) return "unavailable";
  if (health === "monitoring_pending") return "awaiting_first_check";
  if (health === "verification_blocked") return "verification_failed";
  if (health === "data_stale") return "check_overdue";
  if (health !== "verification_successful") return "unavailable";
  const now = snapshot.now ?? Date.now();
  const release = snapshot.release;
  const releasePhase = release && (
    release.phase === "sending_alerts" ||
    (config.releaseDisplayMinutes > 0 && now - release.updatedAt < config.releaseDisplayMinutes * 60_000)
  ) ? release.phase : null;
  const checkDue = Boolean(snapshot.lastCheckedAt && snapshot.scheduledIntervalMs &&
    now >= snapshot.lastCheckedAt + snapshot.scheduledIntervalMs);
  const phase = config.phaseOrder.find(id => getPresencePhaseLayout(config, id).mode !== "inherit" &&
    (id === releasePhase || (id === "history_pending" && snapshot.historyPending) || (id === "check_due" && checkDue)));
  return phase ?? "verified";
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

export function buildDiscordStorePresence(config: RichPresenceConfig, snapshot: RichPresenceSnapshot, previewPhase?: PresencePhase): {
  status: RichPresenceStatus;
  activity: RichPresenceActivity | null;
  phase?: PresencePhase;
} {
  if (!config.enabled || !config.automaticStoreStatus) {
    return { status: config.status, activity: buildRichPresenceActivity(config, snapshot) };
  }

  const phase = previewPhase ?? resolvePresencePhase(config, snapshot);
  const layoutPhase = getPresencePhaseLayout(config, phase).mode === "inherit" ? "verified" : phase;
  let layout = getPresencePhaseLayout(config, layoutPhase);
  if (layout.mode === "hidden") return { status: layout.status, activity: null, phase };
  const count = snapshot.verifiedDropCount;
  if (!previewPhase && snapshot.storeMonitoringState === "verification_successful" &&
      !snapshot.monitoringUnavailable && typeof count === "number" && Number.isInteger(count) && count > 0 && count <= 1000) {
    return { status: "online", phase, activity: { type: "watching", name: "🔥 " + count + (count === 1 ? " NEW LIMITED" : " NEW LIMITEDS"), state: "store.everfallcommunity.com" } };
  }
  if (layout.mode === "default") layout = defaultPresencePhaseLayout(layoutPhase);
  const values = templateValues(snapshot, config, phase);
  const name = resolveRichPresenceTemplate(layout.activityName, values).slice(0, 128);
  const state = resolveRichPresenceTemplate(layout.activityState, values).slice(0, 128);
  return {
    status: layout.status,
    activity: name || state ? {
      name: name || "Everfall Limited Watcher", type: layout.activityType,
      ...(state ? { state } : {}),
      ...(layout.activityType === "streaming" ? { url: layout.streamUrl } : {}),
    } : null,
    phase,
  };
}

const DISCORD_ACTIVITY_TYPES: Record<RichPresenceActivityType, number> = {
  playing: 0, streaming: 1, listening: 2, watching: 3, custom: 4, competing: 5,
};

export function buildDiscordPresencePacket(config: RichPresenceConfig, snapshot: RichPresenceSnapshot) {
  const { activity, status, phase } = buildDiscordStorePresence(config, snapshot);
  const activities = activity ? [{
    name: activity.name,
    type: DISCORD_ACTIVITY_TYPES[activity.type],
    ...(activity.state ? { state: activity.state } : {}),
    ...(activity.url ? { url: activity.url } : {}),
  }] : [];
  return { activity, phase, presence: { status, activities, since: null, afk: false } };
}

export function activityUsesCatalog(config: RichPresenceConfig): boolean {
  const catalog = /\{(?:latest_listing(?:_id|_status)?|available_count|sold_out_count|total_count)\}/i;
  const templates = config.automaticStoreStatus
    ? Object.values(config.phaseLayouts).filter(layout => layout.mode === "custom")
    : [config];
  return templates.some(layout => catalog.test(`${layout.activityName} ${layout.activityState}`));
}

export function buildRichPresenceWebhookPayload(
  configValue: unknown,
  snapshot: RichPresenceSnapshot
): Record<string, unknown> | null {
  const config = normalizeRichPresenceConfig(configValue);
  if (!config.webhookCardEnabled) return null;

  const values = templateValues(snapshot, config, config.automaticStoreStatus ? resolvePresencePhase(config, snapshot) : undefined);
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

import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Activity, ExternalLink, Loader2, Lock, Radio, Save, Trash2, Unlock } from "lucide-react";
import { toast } from "sonner";
import {
  apiFetch,
  RichPresenceAdminResponse,
} from "@/lib/api";
import { formatLocalDateTime } from "@/lib/utils";
import { SCHEDULED_CRON_INTERVAL_MS } from "../../../shared/appConfig";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import {
  buildDiscordStorePresence,
  DEFAULT_RICH_PRESENCE_CONFIG,
  getPresencePhaseLayout,
  PRESENCE_PHASES,
  RICH_PRESENCE_VARIABLES,
  RichPresenceActivityType,
  RichPresenceConfig,
  RichPresenceStatus,
  RichPresenceTimestampMode,
  PresenceTimeZone,
  type PresencePhase,
  type PresencePhaseLayout,
  type RichPresenceSnapshot,
} from "../../../shared/richPresence";
import { ACTIVITY_OPTIONS, PresencePhaseEditor, STATUS_OPTIONS } from "./PresencePhaseEditor";

const RICH_PRESENCE_KEY = ["admin-rich-presence"] as const;

const TIMESTAMP_OPTIONS: Array<{ value: RichPresenceTimestampMode; label: string }> = [
  { value: "none", label: "No timestamp" },
  { value: "last-check", label: "Relative time since last check" },
  { value: "next-check", label: "Relative time until next expected check" },
  { value: "last-check-time", label: "Last check clock time (selected time zone)" },
];

const PRESETS: Array<{
  id: string;
  label: string;
  values: Partial<RichPresenceConfig>;
}> = [
  {
    id: "monitoring",
    label: "Monitoring overview",
    values: {
      enabled: true,
      activityType: "playing",
      activityName: "Everfall Limited Watcher",
      activityState: "Monitoring {available_count} listings • checked {time_since_check} ago",
    },
  },
  {
    id: "latest",
    label: "Latest listing",
    values: {
      enabled: true,
      activityType: "watching",
      activityName: "Watching {latest_listing}",
      activityState: "{latest_listing_status} • checked {time_since_check} ago",
    },
  },
  {
    id: "stock",
    label: "Stock summary",
    values: {
      enabled: true,
      activityType: "listening",
      activityName: "Everfall store updates",
      activityState: "{available_count} in stock • {sold_out_count} sold out",
    },
  },
  {
    id: "next-check",
    label: "Next check countdown",
    values: {
      enabled: true,
      activityType: "watching",
      activityName: "The Everfall Limited store",
      activityState: "Next check in {next_check_in}",
    },
  },
  {
    id: "last-checked",
    label: "Last checked time (Eastern)",
    values: {
      enabled: true,
      activityType: "watching",
      activityName: "Last Checked: {last_checked_at}",
      activityState: "{monitor_status} · {check_source}",
      timeZone: "America/New_York",
    },
  },
  {
    id: "disabled",
    label: "Disabled",
    values: { enabled: false },
  },
];

const PREVIEW_SNAPSHOT: RichPresenceSnapshot = {
  now: Date.now(),
  lastCheckedAt: Date.now() - 3 * 60 * 1000,
  lastSuccessAt: Date.now() - 3 * 60 * 1000,
  scheduledIntervalMs: SCHEDULED_CRON_INTERVAL_MS,
  totalCount: 18,
  availableCount: 7,
  soldOutCount: 11,
  monitorStatus: "Online",
  storeMonitoringState: "verification_successful" as const,
  latestListing: {
    id: "7815819",
    name: "Seraph GTS",
    isAvailable: true,
  },
  siteUrl: "https://everfall-limited-watcher.itschase.workers.dev/",
};

function isActivityType(value: string): value is RichPresenceActivityType {
  return ACTIVITY_OPTIONS.some((option) => option.value === value);
}

function isStatus(value: string): value is RichPresenceStatus {
  return STATUS_OPTIONS.some((option) => option.value === value);
}

function isTimestampMode(value: string): value is RichPresenceTimestampMode {
  return TIMESTAMP_OPTIONS.some((option) => option.value === value);
}

export function RichPresenceControls() {
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState<RichPresenceConfig>(DEFAULT_RICH_PRESENCE_CONFIG);
  const [initialized, setInitialized] = useState(false);
  const [revision, setRevision] = useState(0);
  const [selectedPhase, setSelectedPhase] = useState<PresencePhase>("verified");
  const [variableTarget, setVariableTarget] = useState<"activityName" | "activityState" | "webhookTitle" | "webhookDescription">("activityName");

  const { data, isLoading } = useQuery<RichPresenceAdminResponse>({
    queryKey: RICH_PRESENCE_KEY,
    queryFn: () => apiFetch<RichPresenceAdminResponse>("/api/admin/bot/presence"),
    refetchInterval: 30_000,
  });

  useEffect(() => {
    if (data && !initialized) {
      setDraft(data.config);
      setRevision(data.revision ?? 0);
      setInitialized(true);
    }
  }, [data, initialized]);

  const applySaved = (response: { config: RichPresenceConfig; revision: number }) => {
    setDraft(response.config);
    setRevision(response.revision);
    queryClient.setQueryData<RichPresenceAdminResponse>(RICH_PRESENCE_KEY, current =>
      current ? { ...current, config: response.config, revision: response.revision } : current,
    );
    void queryClient.invalidateQueries({ queryKey: RICH_PRESENCE_KEY });
  };

  const saveMutation = useMutation({
    mutationFn: (config: RichPresenceConfig) =>
      apiFetch<{ ok: boolean; config: RichPresenceConfig; revision: number; warning?: string | null }>(
        "/api/admin/bot/presence",
        {
          method: "PUT",
          body: JSON.stringify({ ...config, revision }),
        }
      ),
    onSuccess: (response) => {
      applySaved(response);
      if (response.warning) toast.warning(response.warning);
      else toast.success(response.config.activitySettingsLocked ? "Activity settings saved and locked." : "Rich Presence settings saved.");
    },
    onError: (error: Error) => {
      toast.error(error.message || "Failed to save Rich Presence settings.");
      void queryClient.invalidateQueries({ queryKey: RICH_PRESENCE_KEY });
    },
  });

  const unlockMutation = useMutation({
    mutationFn: () => apiFetch<{ config: RichPresenceConfig; revision: number }>("/api/admin/bot/presence/unlock", { method: "POST" }),
    onSuccess: response => { applySaved(response); toast.success("Activity settings unlocked."); },
    onError: (error: Error) => toast.error(error.message || "Failed to unlock activity settings."),
  });

  const webhookActionMutation = useMutation({
    mutationFn: (action: "sync" | "delete") =>
      apiFetch<{ ok: boolean; action: string; warning?: string | null }>(
        "/api/admin/bot/presence/webhook-card",
        {
          method: "POST",
          body: JSON.stringify({ action }),
        }
      ),
    onSuccess: (response, action) => {
      if (response.warning) {
        toast.warning(response.warning);
      } else {
        toast.success(
          action === "sync" ? "Status card update queued." : "Status card removal queued."
        );
      }
      void queryClient.invalidateQueries({ queryKey: RICH_PRESENCE_KEY });
    },
    onError: (error: Error) => toast.error(error.message || "Failed to queue the webhook action."),
  });

  const updateDraft = (patch: Partial<RichPresenceConfig>) => {
    setDraft((current) => ({ ...current, ...patch }));
  };

  const updatePhase = (patch: Partial<PresencePhaseLayout>) => {
    setDraft(current => current.activitySettingsLocked ? current : {
      ...current,
      phaseLayouts: {
        ...current.phaseLayouts,
        [selectedPhase]: { ...getPresencePhaseLayout(current, selectedPhase), ...patch },
      },
    });
  };

  const applyPreset = (presetId: string) => {
    const preset = PRESETS.find((item) => item.id === presetId);
    if (preset) updateDraft(preset.values);
  };

  const locked = draft.activitySettingsLocked;
  const currentLayout = getPresencePhaseLayout(draft, selectedPhase);
  const sample = data?.snapshot ?? PREVIEW_SNAPSHOT;
  const phaseHasDelivery = selectedPhase === "sending_alerts" || selectedPhase === "release_announced" || selectedPhase === "alert_delivery_issue";
  const sampleDelivery = phaseHasDelivery && sample.release?.phase !== selectedPhase;
  const previewSnapshot: RichPresenceSnapshot = {
    ...sample,
    now: Date.now(),
    release: sampleDelivery ? {
      phase: selectedPhase, updatedAt: Date.now(), listingId: "7815819",
      listingName: "Seraph GTS", sent: selectedPhase === "release_announced" ? 2 : 1, total: 2,
    } : sample.release,
  };
  const { activity: previewActivity, status: previewStatus } = buildDiscordStorePresence({ ...draft, enabled: true }, previewSnapshot, selectedPhase);
  const variableIsActivity = variableTarget === "activityName" || variableTarget === "activityState";
  const variableDisabled = variableIsActivity && (locked || (draft.automaticStoreStatus && currentLayout.mode !== "custom"));
  const presenceBusy = saveMutation.isPending || unlockMutation.isPending || webhookActionMutation.isPending;
  const serviceOnline = data?.service.online === true;
  const profilePaused = data?.service.profilePaused === true;
  const serviceConnected = serviceOnline && data?.service.connected === true;
  const webhookReady = serviceOnline && data?.service.webhookConfigured === true;
  const presenceEnabled = data?.config.enabled === true || data?.config.webhookCardEnabled === true;
  const connectionLabel = !presenceEnabled
    ? "Disabled"
    : profilePaused
      ? "Profile activity paused"
      : serviceConnected
      ? "Gateway connected"
      : serviceOnline
        ? "Connecting"
        : "Offline";
  return (
    <Card>
      <CardHeader className="flex flex-col gap-3 @2xl/main:flex-row @2xl/main:items-start @2xl/main:justify-between">
        <div>
          <CardTitle className="flex items-center gap-2">
            <Activity className="h-4 w-4 text-zinc-300" />
            Rich Presence &amp; Status Card
          </CardTitle>
          <CardDescription className="mt-1 max-w-3xl">
            Configure the bot-wide Discord activity and an optional status card. Activity updates
            do not post messages; the card is separate and only publishes when requested.
            Templates can use current listings and store-check timing.
          </CardDescription>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge
            variant={
              !presenceEnabled || profilePaused
                ? "outline"
                : serviceConnected
                  ? "success"
                  : serviceOnline
                    ? "warning"
                    : "destructive"
            }
          >
            {connectionLabel}
          </Badge>
          {data?.service.lastHeartbeatAt && (
            <span className="text-[11px] text-muted-foreground">
              Heartbeat {formatLocalDateTime(data.service.lastHeartbeatAt)}
            </span>
          )}
          {data?.config.enabled && !profilePaused && (
            <span className="text-[11px] text-muted-foreground">
              Last activity sent: {data.service.activity || "None yet"}
            </span>
          )}
        </div>
      </CardHeader>
      <CardContent className="space-y-6">
        {profilePaused && data?.config.enabled && (
          <p className="text-sm text-muted-foreground">Profile activity is paused. Release alerts are separate and keep their settings.</p>
        )}
        {!profilePaused && presenceEnabled && !serviceConnected && (
          <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-100">
            <p className="font-medium">The Cloudflare Gateway is not connected.</p>
            <p className="mt-1 text-amber-100/80">
              The Gateway runs automatically in Cloudflare when Rich Presence is enabled. Check
              that <code>DISCORD_BOT_TOKEN</code> is configured as a Worker secret and that the
              Durable Object binding is deployed. No separate process, sync secret, or webhook is
              needed for profile activity.
            </p>
          </div>
        )}

        {data?.service.error && (
          <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-100">
            Last service error: {data.service.error}
          </div>
        )}

        <div className="rounded-lg border border-border bg-zinc-950/60 p-3 text-xs text-muted-foreground">
          Discord bot accounts support activity name, activity type, state text, and a streaming
          URL. Native activity details, elapsed-time fields, and Rich Presence buttons are not
          available to bots. Use timing placeholders in Activity name or Activity state; the optional
          webhook card can display details, Discord-relative timestamps, and a site-link button.
          A heartbeat confirms the Gateway connection, not that Discord acknowledged a presence
          update.
        </div>

        <div className="grid gap-6 @4xl/main:grid-cols-2">
          <section className="space-y-4 rounded-lg border border-border bg-zinc-950/50 p-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-white">Bot profile activity</h3>
                <p className="mt-1 text-xs text-muted-foreground">
                  Show a Discord activity for the bot.
                </p>
              </div>
              <Switch
                disabled={locked || presenceBusy}
                checked={draft.enabled}
                onCheckedChange={(enabled) => updateDraft({ enabled })}
                aria-label="Enable Discord Rich Presence"
              />
            </div>

            <div className="flex items-center justify-between gap-3">
              <div>
                <Label htmlFor="automatic-store-status">Automatic store status</Label>
                <p className="mt-1 text-xs text-muted-foreground">Use the activity you saved for each monitoring phase.</p>
              </div>
              <Switch disabled={locked || presenceBusy} id="automatic-store-status" checked={draft.automaticStoreStatus} onCheckedChange={(automaticStoreStatus) => updateDraft({ automaticStoreStatus })} />
            </div>

            {locked && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border p-3">
                <p className="flex items-center gap-2 text-sm text-zinc-200"><Lock className="size-4" aria-hidden="true" />Activity settings locked</p>
                <Button type="button" size="sm" variant="outline" disabled={presenceBusy} onClick={() => unlockMutation.mutate()}>
                  <Unlock className="size-4" aria-hidden="true" /> Unlock activity settings
                </Button>
              </div>
            )}

            {draft.automaticStoreStatus && (
              <PresencePhaseEditor draft={draft} phase={selectedPhase} onPhaseChange={setSelectedPhase}
                onLayoutChange={updatePhase} onSettingsChange={updateDraft} />
            )}

            <div className="grid gap-4 @xl/card:grid-cols-2">
              {!draft.automaticStoreStatus && <>
              <div className="space-y-2">
                <Label htmlFor="presence-preset">Starting preset</Label>
                <Select disabled={locked} onValueChange={applyPreset}>
                  <SelectTrigger id="presence-preset" aria-label="Starting preset">
                    <SelectValue placeholder="Choose a pre-filled option" />
                  </SelectTrigger>
                  <SelectContent>
                    {PRESETS.map((preset) => (
                      <SelectItem key={preset.id} value={preset.id}>
                        {preset.label}
                      </SelectItem>
                    ))}
                    <SelectItem value="custom">Custom (keep current fields)</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label htmlFor="presence-status">Discord status</Label>
                <Select
                  disabled={locked}
                  value={draft.status}
                  onValueChange={(value) => {
                    if (isStatus(value)) updateDraft({ status: value });
                  }}
                >
                  <SelectTrigger id="presence-status" aria-label="Discord status">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {STATUS_OPTIONS.map((option) => (
                      <SelectItem key={option.value} value={option.value}>
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label htmlFor="presence-type">Activity type</Label>
                <Select
                  disabled={locked}
                  value={draft.activityType}
                  onValueChange={(value) => {
                    if (isActivityType(value)) updateDraft({ activityType: value });
                  }}
                >
                  <SelectTrigger id="presence-type" aria-label="Activity type">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {ACTIVITY_OPTIONS.map((option) => (
                      <SelectItem key={option.value} value={option.value}>
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label htmlFor="rich-presence-name">Activity name</Label>
                <Input
                  disabled={locked}
                  id="rich-presence-name"
                  maxLength={128}
                  value={draft.activityName}
                  onChange={(event) => updateDraft({ activityName: event.target.value })}
                  placeholder="Everfall Limited Watcher"
                />
                <p className="text-right text-[10px] text-muted-foreground">
                  {draft.activityName.length}/128
                </p>
              </div>

              <div className="space-y-2 @xl/card:col-span-2">
                <Label htmlFor="rich-presence-state">Activity state</Label>
                <Input
                  disabled={locked}
                  id="rich-presence-state"
                  maxLength={128}
                  value={draft.activityState}
                  onChange={(event) => updateDraft({ activityState: event.target.value })}
                  placeholder="Watching {latest_listing}"
                />
                <p className="text-right text-[10px] text-muted-foreground">
                  {draft.activityState.length}/128
                </p>
              </div>
              </>}

              <div className="space-y-2">
                <Label htmlFor="presence-time-zone">Time zone</Label>
                <Select disabled={locked} value={draft.timeZone} onValueChange={value => updateDraft({ timeZone: value as PresenceTimeZone })}>
                  <SelectTrigger id="presence-time-zone" aria-label="Time zone"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="America/New_York">Eastern Time (EST / EDT)</SelectItem>
                    <SelectItem value="Etc/GMT+5">Fixed EST (UTC−5, no daylight saving)</SelectItem>
                    <SelectItem value="UTC">UTC</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="presence-time-format">Clock format</Label>
                <Select disabled={locked} value={draft.timeFormat} onValueChange={value => updateDraft({ timeFormat: value === "24h" ? "24h" : "12h" })}>
                  <SelectTrigger id="presence-time-format" aria-label="Clock format"><SelectValue /></SelectTrigger>
                  <SelectContent><SelectItem value="12h">12-hour (AM / PM)</SelectItem><SelectItem value="24h">24-hour</SelectItem></SelectContent>
                </Select>
              </div>
              <div className="flex items-center justify-between gap-3 @xl/card:col-span-2">
                <Label htmlFor="presence-seconds">Show seconds in clock times</Label>
                <Switch disabled={locked} id="presence-seconds" aria-label="Show seconds in clock times" checked={draft.showSeconds} onCheckedChange={showSeconds => updateDraft({ showSeconds })} />
              </div>

              {!draft.automaticStoreStatus && draft.activityType === "streaming" && (
                <div className="space-y-2 @xl/card:col-span-2">
                  <Label htmlFor="rich-presence-stream-url">Twitch or YouTube URL</Label>
                  <Input
                    disabled={locked}
                    id="rich-presence-stream-url"
                    type="url"
                    value={draft.streamUrl}
                    onChange={(event) => updateDraft({ streamUrl: event.target.value })}
                    placeholder="https://www.twitch.tv/..."
                  />
                </div>
              )}
            </div>

            <div className="rounded-md border border-border/70 bg-zinc-950 p-3">
              <p className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                {draft.automaticStoreStatus ? `Preview · ${PRESENCE_PHASES.find(item => item.id === selectedPhase)?.label}` : "Manual activity preview"}
                {(!data?.snapshot || sampleDelivery) && " · Sample data"}
              </p>
              <p className="mt-1 text-xs text-zinc-400">{STATUS_OPTIONS.find(option => option.value === previewStatus)?.label}</p>
              <p className="mt-1 break-words text-sm font-medium text-zinc-100">
                {previewActivity?.type === "custom" ? previewActivity.state || "No custom status text"
                  : previewActivity ? `${ACTIVITY_OPTIONS.find(option => option.value === previewActivity.type)?.label} ${previewActivity.name}` : "No activity"}
              </p>
              {previewActivity?.state && previewActivity.type !== "custom" && <p className="mt-0.5 break-words text-xs text-zinc-400">{previewActivity.state}</p>}
              {draft.automaticStoreStatus && currentLayout.mode === "inherit" &&
                <p className="mt-2 text-xs text-muted-foreground">This phase uses the next active activity.</p>}
            </div>
          </section>

          <section className="space-y-4 rounded-lg border border-border bg-zinc-950/50 p-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-white">Optional webhook status card</h3>
                <p className="mt-1 text-xs text-muted-foreground">
                  Adds the details and custom link button Discord does not support in bot profile
                  activity.
                </p>
              </div>
              <Switch
                checked={draft.webhookCardEnabled}
                onCheckedChange={(webhookCardEnabled) => updateDraft({ webhookCardEnabled })}
                aria-label="Enable webhook status card"
              />
            </div>

            <div className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="presence-webhook-title">Card title</Label>
                <Input
                  id="presence-webhook-title"
                  maxLength={256}
                  value={draft.webhookTitle}
                  onChange={(event) => updateDraft({ webhookTitle: event.target.value })}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="presence-webhook-description">Card details</Label>
                <textarea
                  id="presence-webhook-description"
                  rows={3}
                  maxLength={4096}
                  value={draft.webhookDescription}
                  onChange={(event) => updateDraft({ webhookDescription: event.target.value })}
                  className="w-full resize-y rounded-lg border border-border bg-zinc-950/70 px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                />
                <p className="text-right text-[10px] text-muted-foreground">
                  {draft.webhookDescription.length}/4096
                </p>
              </div>

              <div className="grid gap-4 @xl/card:grid-cols-2">
                <div className="space-y-2">
                  <Label>Card timestamp</Label>
                  <Select
                    value={draft.webhookTimestampMode}
                    onValueChange={(value) => {
                      if (isTimestampMode(value)) {
                        updateDraft({ webhookTimestampMode: value });
                      }
                    }}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {TIMESTAMP_OPTIONS.map((option) => (
                        <SelectItem key={option.value} value={option.value}>
                          {option.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="presence-webhook-button-label">Link button label</Label>
                  <Input
                    id="presence-webhook-button-label"
                    maxLength={80}
                    value={draft.webhookButtonLabel}
                    onChange={(event) => updateDraft({ webhookButtonLabel: event.target.value })}
                    placeholder="Visit the site"
                  />
                </div>
                <div className="space-y-2 @xl/card:col-span-2">
                  <Label htmlFor="presence-webhook-button-url">Link button HTTPS URL</Label>
                  <Input
                    id="presence-webhook-button-url"
                    type="url"
                    value={draft.webhookButtonUrl}
                    onChange={(event) => updateDraft({ webhookButtonUrl: event.target.value })}
                    placeholder="https://example.com/"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Badge variant={webhookReady ? "success" : "outline"}>
                  {webhookReady
                    ? "Optional webhook configured"
                    : "Optional webhook not configured"}
                </Badge>
                {data?.webhookCard.exists && (
                  <Badge variant="secondary">
                    {data.webhookCard.pending ? "Card action pending" : "Card published"}
                  </Badge>
                )}
              </div>

              <div className="flex flex-wrap gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={
                    !(profilePaused || serviceConnected) ||
                    !webhookReady ||
                    !draft.webhookCardEnabled ||
                    webhookActionMutation.isPending
                  }
                  onClick={() => webhookActionMutation.mutate("sync")}
                >
                  {webhookActionMutation.isPending ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <ExternalLink className="h-3.5 w-3.5" />
                  )}
                  Publish / Sync Card
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={
                    !(profilePaused || serviceConnected) ||
                    !webhookReady ||
                    !data?.webhookCard.exists ||
                    webhookActionMutation.isPending
                  }
                  onClick={() => webhookActionMutation.mutate("delete")}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Remove Card
                </Button>
              </div>
              <p className="text-[11px] leading-relaxed text-muted-foreground">
                Configure <code>DISCORD_STATUS_WEBHOOK_URL</code> as an optional Cloudflare Worker secret.
                This sends a single card to its configured channel and is not needed for profile
                activity. Publishing is an explicit action; after creation, the Gateway edits that
                same message as its live values change. Saving settings alone never posts a message.
              </p>
              {data?.webhookCard.error && (
                <p className="text-xs text-amber-300">
                  Last webhook action failed: {data.webhookCard.error}
                </p>
              )}
            </div>
          </section>
        </div>

        <div className="space-y-3 rounded-lg border border-border bg-zinc-950/50 p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-white">Dynamic template variables</h3>
              <p className="mt-1 text-xs text-muted-foreground">
                Insert live values into the selected phase or the status card.
              </p>
            </div>
            <Badge variant="outline">
              <Radio className="mr-1 h-3 w-3" />
              Refreshes on checks and about once per minute
            </Badge>
          </div>
          <div className="max-w-sm space-y-2"><Label htmlFor="presence-variable-target">Insert variable into</Label>
            <Select value={variableTarget} onValueChange={value => setVariableTarget(value as typeof variableTarget)}>
              <SelectTrigger id="presence-variable-target" aria-label="Insert variable into"><SelectValue /></SelectTrigger>
              <SelectContent><SelectItem value="activityName">Activity name</SelectItem><SelectItem value="activityState">Activity state</SelectItem><SelectItem value="webhookTitle">Status card title</SelectItem><SelectItem value="webhookDescription">Status card description</SelectItem></SelectContent>
            </Select>
          </div>
          <div className="flex flex-wrap gap-2">
            {RICH_PRESENCE_VARIABLES.map(({ token, description }) => (
              <button type="button" title={description} aria-label={`Insert ${token}: ${description}`} disabled={variableDisabled}
                key={token}
                className="rounded border border-border bg-zinc-950 px-2 py-2 font-mono text-xs text-zinc-300 hover:bg-zinc-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-50"
                onClick={() => {
                  const target = variableTarget;
                  const currentText = (target === "activityName" || target === "activityState") && draft.automaticStoreStatus
                    ? currentLayout[target] : draft[target];
                  const value = [currentText.trimEnd(), token].filter(Boolean).join(" ");
                  const limit = variableTarget === "webhookDescription" ? 4096 : variableTarget === "webhookTitle" ? 256 : 128;
                  if (value.length > limit) { toast.error(`This field has a ${limit}-character limit.`); return; }
                  if (draft.automaticStoreStatus && (target === "activityName" || target === "activityState")) updatePhase({ [target]: value });
                  else updateDraft({ [target]: value });
                }}
              >
                {token}
              </button>
            ))}
          </div>
          <p className="text-[11px] text-muted-foreground">
            {variableDisabled ? "Choose an unlocked custom activity to insert variables into its fields." : "Activity fields support up to 128 characters."}
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
          <div className="text-xs text-muted-foreground">
            {data?.service.phase && <p>{PRESENCE_PHASES.find(item => item.id === data.service.phase)?.label}</p>}
            {data?.service.activity ? `Current activity: ${data.service.activity}` : "No activity reported"}
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={!data || presenceBusy}
              onClick={() => { if (data) applySaved(data); }}
            >
              Reset draft
            </Button>
            <Button
              variant={locked ? "default" : "outline"}
              size="sm"
              disabled={!initialized || isLoading || presenceBusy}
              onClick={() => saveMutation.mutate(draft)}
            >
              {saveMutation.isPending ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Save className="h-3.5 w-3.5" />
              )}
              Save Rich Presence
            </Button>
            {!locked && <Button size="sm" disabled={!initialized || isLoading || presenceBusy}
              onClick={() => saveMutation.mutate({ ...draft, activitySettingsLocked: true })}>
              <Lock className="size-4" aria-hidden="true" /> Save and lock
            </Button>}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

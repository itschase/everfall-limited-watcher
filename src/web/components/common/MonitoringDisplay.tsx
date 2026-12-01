import { Activity, Clock } from "lucide-react";
import {
  fillWebsiteValues,
  type MonitoringAppearance,
} from "../../../shared/website";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { formatScheduledCadence } from "../../../shared/appConfig";

export function websiteTime(
  value: number | null | undefined,
  settings: MonitoringAppearance,
) {
  if (!value) return "—";
  return new Intl.DateTimeFormat("en-US", {
    ...(settings.timeZone === "local" ? {} : { timeZone: settings.timeZone }),
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
    hourCycle: settings.timeFormat === "24h" ? "h23" : "h12",
  }).format(value);
}
export function MonitoringDisplay({
  settings,
  state,
  intervalMs,
  lastCheckedAt,
  lastSuccessAt,
  pending,
  refreshing,
  showScheduled = true,
  scheduledLabel = "Scheduled Store Check",
  mode = "both",
}: {
  settings: MonitoringAppearance;
  state: string;
  intervalMs: number;
  lastCheckedAt?: number | null;
  lastSuccessAt?: number | null;
  pending?: boolean;
  refreshing?: boolean;
  showScheduled?: boolean;
  scheduledLabel?: string;
  mode?: "both" | "status" | "cadence";
}) {
  const copy = settings.copy;
  const values = {
    site_title: "Everfall Limited Watcher",
    check_interval: `${Math.round(intervalMs / 60_000)} minutes`,
    last_checked_at: websiteTime(lastCheckedAt, settings),
    last_verified_at: websiteTime(lastSuccessAt, settings),
  };
  const text = (value: string) => fillWebsiteValues(value, values);
  const healthy = state === "verification_successful";
  const unavailable =
    state === "data_stale" || state === "verification_blocked";
  const label =
    state === "loading"
      ? copy.loading
      : healthy
        ? copy.healthy
        : state === "verification_blocked"
          ? copy.blocked
          : state === "data_stale"
            ? copy.stale
            : copy.waiting;
  const paired = settings.layout === "cards" && showScheduled && settings.showStatus && mode === "both";
  const surface =
    settings.layout === "inline"
      ? "flex flex-wrap items-center gap-x-4 gap-y-1 p-3"
      : "grid min-w-0 content-start justify-items-center gap-1.5 p-2.5 text-center [overflow-wrap:anywhere] sm:p-4";
  return (
    <div
      className={cn(
        "grid gap-2.5 sm:gap-3",
        paired && "grid-cols-2",
      )}
    >
      {showScheduled && mode !== "status" && (
        <Card className={surface}>
          <div className="flex min-w-0 items-center justify-center gap-1.5 text-xs text-muted-foreground">
            <Clock aria-hidden="true" className="h-4 w-4 shrink-0" />
            {scheduledLabel}
          </div>
          <p className="text-sm font-semibold tabular-nums">
            {formatScheduledCadence(intervalMs, true)}
          </p>
          {settings.showLastCheck && (
            <p className="text-xs text-muted-foreground">
              {lastCheckedAt ? text(copy.lastCheck) : copy.noCheck}
            </p>
          )}
        </Card>
      )}
      {settings.showStatus && mode !== "cadence" && (
        <Card className={surface}>
          <div className="flex min-w-0 items-center justify-center gap-1.5 text-xs text-muted-foreground">
            <Activity aria-hidden="true" className="h-4 w-4 shrink-0" />
            {copy.title}
          </div>
          <div role="status" className="space-y-1">
            <p className="flex items-center justify-center gap-1.5 text-sm font-semibold">
              {healthy && (
                <span
                  aria-hidden="true"
                  className="h-2 w-2 shrink-0 rounded-full bg-emerald-400"
                />
              )}
              {label}
            </p>
            {refreshing && (
              <p className="text-xs text-muted-foreground">{copy.refreshing}</p>
            )}
            {settings.showLastCheck && (
              <p className="text-xs text-muted-foreground">
                {lastCheckedAt ? text(copy.lastCheck) : copy.noCheck}
              </p>
            )}
            {settings.showLastVerified && lastSuccessAt && unavailable ? (
              <p className="text-xs text-muted-foreground">
                {text(copy.lastVerified)}
              </p>
            ) : null}
            {settings.showCadence && healthy && (
              <p className="text-xs text-muted-foreground">
                {text(copy.cadence)}
              </p>
            )}
            {settings.showPending && pending && (
              <p className="text-xs text-amber-300">{copy.pending}</p>
            )}
          </div>
        </Card>
      )}
    </div>
  );
}

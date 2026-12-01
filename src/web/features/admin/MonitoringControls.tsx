import { useState } from "react";
import type {
  MonitoringAppearance,
  MonitorCopy,
} from "../../../shared/website";
import { WEBSITE_VALUES } from "../../../shared/website";
import { MonitoringDisplay } from "@/components/common/MonitoringDisplay";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";

export const EDITOR_SELECT =
  "min-h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm";
export function InsertWebsiteValue({
  onInsert,
}: {
  onInsert: (token: string) => void;
}) {
  return (
    <select
      aria-label="Insert a live value"
      className={EDITOR_SELECT}
      value=""
      onChange={(event) => {
        onInsert(event.target.value);
      }}
    >
      <option value="">Insert value…</option>
      {WEBSITE_VALUES.map(([token, label]) => (
        <option key={token} value={token}>
          {label}
        </option>
      ))}
    </select>
  );
}
const copyLabels: Record<keyof MonitorCopy, string> = {
  title: "Module heading",
  lastCheck: "Last check line",
  lastVerified: "Successful check line",
  cadence: "Check frequency line",
  waiting: "Awaiting first check",
  healthy: "Verified status",
  blocked: "Verification blocked",
  stale: "Stale data",
  loading: "Loading status",
  refreshing: "Refreshing status",
  pending: "History pending",
  noCheck: "No check time",
  botOnline: "Bot online label",
  botOffline: "Bot offline label",
  all: "All filter",
  inStock: "In-stock filter",
  soldOut: "Sold-out filter",
  viewHistory: "History button",
  retry: "Retry button",
  retrying: "Retrying label",
  loadError: "Load error",
  refreshError: "Refresh error",
  noMatches: "No matches heading",
  noStock: "No stock message",
  noSoldOut: "No sold-out results",
  archiveLimit: "Public archive limit note",
};
export function MonitoringControls({
  value,
  onChange,
  interval,
}: {
  value: MonitoringAppearance;
  onChange: (value: MonitoringAppearance) => void;
  interval: number;
}) {
  const [state, setState] = useState("verification_successful");
  const [field, setField] = useState<keyof MonitorCopy>("title");
  return (
    <Card>
      <CardHeader>
        <CardTitle>Monitoring modules & states</CardTitle>
      </CardHeader>
      <CardContent className="space-y-5">
        <div className="grid gap-4 sm:grid-cols-2">
          {(
            [
              ["showStatus", "Show monitoring module"],
              ["showLastCheck", "Show last attempt"],
              ["showLastVerified", "Show last successful check"],
              ["showCadence", "Show expected frequency"],
              ["showBot", "Show bot badge"],
              ["showPending", "Show history-pending notice"],
            ] as const
          ).map(([key, label]) => (
            <div key={key} className="flex items-center justify-between gap-3">
              <Label htmlFor={`monitor-${key}`}>{label}</Label>
              <Switch
                id={`monitor-${key}`}
                checked={value[key]}
                onCheckedChange={(checked) =>
                  onChange({ ...value, [key]: checked })
                }
              />
            </div>
          ))}
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <label className="space-y-2 text-sm">
            Layout
            <select
              className={EDITOR_SELECT}
              value={value.layout}
              onChange={(e) =>
                onChange({
                  ...value,
                  layout: e.target.value as MonitoringAppearance["layout"],
                })
              }
            >
              <option value="cards">Cards</option>
              <option value="inline">Compact row</option>
              <option value="stacked">Stacked</option>
            </select>
          </label>
          <label className="space-y-2 text-sm">
            Time zone
            <select
              className={EDITOR_SELECT}
              value={value.timeZone}
              onChange={(e) =>
                onChange({
                  ...value,
                  timeZone: e.target.value as MonitoringAppearance["timeZone"],
                })
              }
            >
              <option value="America/New_York">Eastern Time</option>
              <option value="local">Visitor's time zone</option>
              <option value="UTC">UTC</option>
            </select>
          </label>
          <label className="space-y-2 text-sm">
            Time format
            <select
              className={EDITOR_SELECT}
              value={value.timeFormat}
              onChange={(e) =>
                onChange({
                  ...value,
                  timeFormat: e.target
                    .value as MonitoringAppearance["timeFormat"],
                })
              }
            >
              <option value="12h">12 hour</option>
              <option value="24h">24 hour</option>
            </select>
          </label>
        </div>
        <div className="space-y-3 border-t border-border pt-4">
          <Label htmlFor="monitor-copy-field">Text to edit</Label>
          <select
            id="monitor-copy-field"
            className={EDITOR_SELECT}
            value={field}
            onChange={(event) =>
              setField(event.target.value as keyof MonitorCopy)
            }
          >
            {Object.entries(copyLabels).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
          <Input
            aria-label={copyLabels[field]}
            maxLength={500}
            value={value.copy[field]}
            onChange={(event) =>
              onChange({
                ...value,
                copy: { ...value.copy, [field]: event.target.value },
              })
            }
          />
          <InsertWebsiteValue
            onInsert={(token) =>
              onChange({
                ...value,
                copy: { ...value.copy, [field]: value.copy[field] + token },
              })
            }
          />
        </div>
        <div className="space-y-3 border-t border-border pt-4">
          <Label htmlFor="monitor-preview-state">Preview state</Label>
          <select
            id="monitor-preview-state"
            className={EDITOR_SELECT}
            value={state}
            onChange={(e) => setState(e.target.value)}
          >
            <option value="verification_successful">Verified</option>
            <option value="monitoring_pending">First check pending</option>
            <option value="verification_blocked">Verification blocked</option>
            <option value="data_stale">Data unavailable / stale</option>
            <option value="loading">Loading</option>
          </select>
          <p className="text-xs text-muted-foreground">
            Example timestamps. This preview does not run a check.
          </p>
          <MonitoringDisplay
            settings={value}
            state={state}
            intervalMs={interval * 60_000}
            lastCheckedAt={
              state === "monitoring_pending" ? null : Date.now() - 60_000
            }
            lastSuccessAt={Date.now() - 20 * 60_000}
            pending={state === "data_stale"}
          />
        </div>
      </CardContent>
    </Card>
  );
}

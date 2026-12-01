import { ArrowDown, ArrowUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  CONTEXTUAL_PRESENCE_PHASES, getPresencePhaseLayout, PRESENCE_PHASES,
  type ContextualPresencePhase, type PresencePhase, type PresencePhaseLayout, type RichPresenceConfig,
} from "../../../shared/richPresence";

export const ACTIVITY_OPTIONS: { value: PresencePhaseLayout["activityType"]; label: string }[] = [
  { value: "playing", label: "Playing" },
  { value: "streaming", label: "Streaming" },
  { value: "listening", label: "Listening" },
  { value: "watching", label: "Watching" },
  { value: "competing", label: "Competing" },
  { value: "custom", label: "Custom status" },
];

export const STATUS_OPTIONS: { value: PresencePhaseLayout["status"]; label: string }[] = [
  { value: "online", label: "Online" },
  { value: "idle", label: "Idle" },
  { value: "dnd", label: "Do Not Disturb" },
  { value: "invisible", label: "Invisible" },
];

interface Props {
  draft: RichPresenceConfig;
  phase: PresencePhase;
  onPhaseChange: (value: PresencePhase) => void;
  onLayoutChange: (patch: Partial<PresencePhaseLayout>) => void;
  onSettingsChange: (patch: Partial<RichPresenceConfig>) => void;
}

export function PresencePhaseEditor({ draft, phase, onPhaseChange, onLayoutChange, onSettingsChange }: Props) {
  const locked = draft.activitySettingsLocked;
  const definition = PRESENCE_PHASES.find(item => item.id === phase)!;
  const layout = getPresencePhaseLayout(draft, phase);
  const optional = CONTEXTUAL_PRESENCE_PHASES.some(id => id === phase);
  const move = (id: ContextualPresencePhase, offset: number) => {
    const order = [...draft.phaseOrder];
    const index = order.indexOf(id);
    const next = index + offset;
    if (index < 0 || next < 0 || next >= order.length) return;
    [order[index], order[next]] = [order[next], order[index]];
    onSettingsChange({ phaseOrder: order });
  };
  return (
    <div className="space-y-4 rounded-lg border border-border p-3 sm:p-4">
      <div className="space-y-2">
        <Label htmlFor="bot-presence-phase">Monitoring phase</Label>
        <Select value={phase} onValueChange={value => onPhaseChange(value as PresencePhase)}>
          <SelectTrigger id="bot-presence-phase" aria-describedby="bot-presence-phase-description"><SelectValue /></SelectTrigger>
          <SelectContent>
            {PRESENCE_PHASES.map(item => <SelectItem key={item.id} value={item.id}>{item.label}</SelectItem>)}
          </SelectContent>
        </Select>
        <p id="bot-presence-phase-description" className="text-xs text-muted-foreground">{definition.description}</p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="bot-phase-mode">Display</Label>
          <Select disabled={locked} value={layout.mode} onValueChange={value => onLayoutChange({ mode: value as PresencePhaseLayout["mode"] })}>
            <SelectTrigger id="bot-phase-mode"><SelectValue /></SelectTrigger>
            <SelectContent>
              {optional && <SelectItem value="inherit">Skip this phase</SelectItem>}
              <SelectItem value="default">Use default activity</SelectItem>
              <SelectItem value="custom">Custom activity</SelectItem>
              <SelectItem value="hidden">Hide activity</SelectItem>
            </SelectContent>
          </Select>
        </div>
        {(layout.mode === "custom" || layout.mode === "hidden") && (
          <div className="space-y-2">
            <Label htmlFor="bot-phase-status">Discord status</Label>
            <Select disabled={locked} value={layout.status} onValueChange={value => onLayoutChange({ status: value as PresencePhaseLayout["status"] })}>
              <SelectTrigger id="bot-phase-status"><SelectValue /></SelectTrigger>
              <SelectContent>{STATUS_OPTIONS.map(item => <SelectItem key={item.value} value={item.value}>{item.label}</SelectItem>)}</SelectContent>
            </Select>
          </div>
        )}
        {layout.mode === "custom" && (
          <>
            <div className="space-y-2">
              <Label htmlFor="bot-phase-type">Activity type</Label>
              <Select disabled={locked} value={layout.activityType} onValueChange={value => onLayoutChange({ activityType: value as PresencePhaseLayout["activityType"] })}>
                <SelectTrigger id="bot-phase-type"><SelectValue /></SelectTrigger>
                <SelectContent>{ACTIVITY_OPTIONS.map(item => <SelectItem key={item.value} value={item.value}>{item.label}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="bot-phase-name">Activity name</Label>
              <Input disabled={locked} id="bot-phase-name" maxLength={128} value={layout.activityName} onChange={event => onLayoutChange({ activityName: event.target.value })} />
            </div>
            <div className="space-y-2 sm:col-span-2">
              <Label htmlFor="bot-phase-state">{layout.activityType === "custom" ? "Custom status text" : "Activity state"}</Label>
              <Input disabled={locked} id="bot-phase-state" maxLength={128} value={layout.activityState} onChange={event => onLayoutChange({ activityState: event.target.value })} />
              <p className="text-right text-xs text-muted-foreground">{layout.activityState.length}/128</p>
            </div>
            {layout.activityType === "streaming" && (
              <div className="space-y-2 sm:col-span-2">
                <Label htmlFor="bot-phase-stream">Twitch or YouTube URL</Label>
                <Input disabled={locked} id="bot-phase-stream" type="url" value={layout.streamUrl} onChange={event => onLayoutChange({ streamUrl: event.target.value })} />
              </div>
            )}
          </>
        )}
      </div>

      <details className="space-y-3 border-t border-border pt-3">
        <summary className="cursor-pointer text-sm font-medium focus-visible:outline-ring">Optional phase priority</summary>
        <p className="text-xs text-muted-foreground">The first active phase in this list is used. Failed, overdue, and unavailable checks always take priority.</p>
        <ol className="space-y-1">
          {draft.phaseOrder.map((id, index) => {
            const label = PRESENCE_PHASES.find(item => item.id === id)!.label;
            return (
              <li key={id} className="flex min-w-0 items-center justify-between gap-2 rounded-md bg-muted/40 py-1 pl-2 pr-1 text-xs">
                <span>{label}</span>
                <span className="flex shrink-0">
                  <Button type="button" variant="ghost" size="icon" className="size-8" aria-label={`Move ${label} up`} disabled={locked || index === 0} onClick={() => move(id, -1)}><ArrowUp aria-hidden="true" /></Button>
                  <Button type="button" variant="ghost" size="icon" className="size-8" aria-label={`Move ${label} down`} disabled={locked || index === draft.phaseOrder.length - 1} onClick={() => move(id, 1)}><ArrowDown aria-hidden="true" /></Button>
                </span>
              </li>
            );
          })}
        </ol>
        <div className="space-y-2">
          <Label htmlFor="bot-release-minutes">Keep release result visible for (minutes)</Label>
          <Input disabled={locked} id="bot-release-minutes" className="max-w-32" type="number" min={0} max={120} value={draft.releaseDisplayMinutes}
            aria-describedby="bot-release-minutes-help"
            onChange={event => onSettingsChange({ releaseDisplayMinutes: Math.min(120, Math.max(0, Number(event.target.value) || 0)) })} />
          <p id="bot-release-minutes-help" className="text-xs text-muted-foreground">Use 0 to skip the announced and delivery issue phases.</p>
        </div>
      </details>
    </div>
  );
}

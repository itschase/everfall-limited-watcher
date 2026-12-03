import { useId, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { apiFetch } from "@/lib/api";
import { Checkbox } from "@/components/ui/checkbox";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { NotificationRoleStatus } from "../../../notificationRoleClient";

export function NotificationRoleControl({ guildId, scope, onSaved, disabled = false }: {
  guildId: string; scope: "admin" | "dashboard"; onSaved?: () => void; disabled?: boolean;
}) {
  const id = useId();
  const restyleButton = useRef<HTMLButtonElement>(null);
  const queryClient = useQueryClient();
  const endpoint = `/api/${scope}/servers/${guildId}/notification-role`;
  const queryKey = ["notification-role", scope, guildId];
  const { data, error, isPending } = useQuery({ queryKey, queryFn: () => apiFetch<NotificationRoleStatus>(endpoint), retry: false });
  const [confirmation, setConfirmation] = useState<NotificationRoleStatus["roles"] | null>(null);
  const save = useMutation({
    mutationFn: (body: Record<string, unknown>) => apiFetch<NotificationRoleStatus>(endpoint, { method: "POST", body: JSON.stringify(body) }),
    onSuccess(result) {
      queryClient.setQueryData(queryKey, result);
      void queryClient.invalidateQueries({ queryKey: ["notification-role"] });
      setConfirmation(null);
      onSaved?.();
      toast.success("Notification role settings updated");
    },
    onError(err: Error) { toast.error(err.message); void queryClient.invalidateQueries({ queryKey }); },
  });
  const customRolesSelected = data?.roleIds.some(roleId => roleId !== data.managedRoleId);
  const mode = data?.mode ?? (customRolesSelected ? "existing" : "managed");
  const unavailable = disabled || isPending || !!error || save.isPending;
  return <div className="space-y-3 rounded-lg border border-border p-4">
    <div className="space-y-2">
      <Label id={`${id}-source-label`} htmlFor={`${id}-source`}>Notification role source</Label>
      <Select value={mode} disabled={unavailable} onValueChange={nextMode => { if (nextMode !== mode) save.mutate({ mode: nextMode, enabled: false }); }}>
        <SelectTrigger id={`${id}-source`} aria-labelledby={`${id}-source-label`} aria-describedby={`${id}-source-hint`}><SelectValue /></SelectTrigger>
        <SelectContent><SelectItem value="existing">Use existing mention roles</SelectItem><SelectItem value="managed">Create and manage EF Limited</SelectItem></SelectContent>
      </Select>
      <p id={`${id}-source-hint`} className="text-xs leading-relaxed text-muted-foreground">{mode === "existing"
        ? "Use the server’s saved mention roles without creating or renaming roles. This choice can be saved even when those roles are above the bot. Changing the source turns member notification toggles off."
        : "Create and manage the notification role for me: use a silver role named EF Limited for new listing announcements. No role is created until member notification toggles are enabled. Changing the source turns those toggles off."}</p>
      {mode === "managed" && customRolesSelected && <p className="text-xs text-muted-foreground">Clear and save the server’s mention-role selections before enabling managed role creation.</p>}
    </div>
    <div className="flex items-start gap-3">
      <Checkbox id={id} checked={data?.enabled || false} disabled={unavailable || (!data?.enabled && !data?.canEnable)} aria-labelledby={`${id}-label`} aria-describedby={`${id}-hint ${id}-status`} onCheckedChange={enabled => save.mutate({ enabled: enabled === true, mode })} />
      <div className="min-w-0 space-y-1">
        <Label id={`${id}-label`} htmlFor={id} className="leading-5">Allow members to toggle notification pings</Label>
        <p id={`${id}-hint`} className="text-xs leading-relaxed text-muted-foreground">Members can add or remove the notification roles for themselves with “Toggle Notification Ping (for me)” on its own row below each listing. Confirmation is visible only to that member. The bot must be able to assign every role.</p>
      </div>
    </div>
    {data?.roles.length ? <ul className="space-y-1 break-words text-xs text-zinc-300">{data.roles.map(role => <li key={role.id}>@{role.name} <span className="text-muted-foreground">({role.id})</span></li>)}</ul> : null}
    <p id={`${id}-status`} className="text-xs text-muted-foreground" role="status">{disabled ? "Save your channel and role selections before changing this setting." : error ? error.message : data?.reason || (isPending ? "Checking role permissions…" : "New installations request Manage Roles; existing server permissions stay unchanged. The bot must sit above every notification role. Self-service roles cannot grant server permissions.")}</p>
    {save.error && <p className="text-xs text-red-300" role="alert">{save.error.message}</p>}
    <div className="flex flex-wrap gap-2">
      {data?.enabled && !data.roleIds.length && <Button variant="secondary" size="sm" disabled={save.isPending || disabled || !data.canEnable} onClick={() => save.mutate({ enabled: true, mode })}>Retry role setup</Button>}
      {!!data?.roles.length && <Button ref={restyleButton} variant="secondary" size="sm" className="h-auto min-h-9 whitespace-normal text-left" disabled={disabled || !data.canRestyle || save.isPending} onClick={() => setConfirmation(data.roles)}>Apply EF Limited name and silver color</Button>}
    </div>
    <Dialog open={confirmation !== null} onOpenChange={open => { if (!save.isPending && !open) setConfirmation(null); }}>
      <DialogContent onCloseAutoFocus={event => { event.preventDefault(); restyleButton.current?.focus(); }}><DialogHeader><DialogTitle>Confirm notification role styling</DialogTitle><DialogDescription>Rename each role below to EF Limited and set its color to silver (#C0C0C0). Permissions and membership stay the same. This does not enable member notification toggles.</DialogDescription></DialogHeader>
        <ul className="space-y-2 break-words text-sm">{confirmation?.map(role => <li key={role.id}>@{role.name} <span className="text-muted-foreground">({role.id}, #{role.color.toString(16).padStart(6, "0").toUpperCase()})</span> → EF Limited, silver</li>)}</ul>
        <DialogFooter><Button variant="secondary" disabled={save.isPending} onClick={() => setConfirmation(null)}>Cancel</Button><Button className="h-auto min-h-10 whitespace-normal" disabled={save.isPending} onClick={() => save.mutate({ action: "restyle", confirmation })}>{save.isPending ? "Applying…" : "Confirm role name and color"}</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  </div>;
}

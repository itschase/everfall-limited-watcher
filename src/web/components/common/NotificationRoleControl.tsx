import { useId, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { apiFetch } from "@/lib/api";
import { Checkbox } from "@/components/ui/checkbox";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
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
  const existing = data?.roleIds.some(roleId => roleId !== data.managedRoleId);
  return <div className="space-y-3 rounded-lg border border-border p-4">
    <div className="flex items-start gap-3">
      <Checkbox id={id} checked={data?.enabled || false} disabled={disabled || isPending || !!error || save.isPending || (!data?.enabled && !data?.canEnable)} aria-labelledby={`${id}-label`} aria-describedby={`${id}-hint ${id}-status`} onCheckedChange={enabled => save.mutate({ enabled: enabled === true })} />
      <div className="min-w-0 space-y-1">
        <Label id={`${id}-label`} htmlFor={id} className="leading-5">{existing ? "Let members toggle their notification roles" : "Create and manage the notification role for me"}</Label>
        <p id={`${id}-hint`} className="text-xs leading-relaxed text-muted-foreground">{existing
          ? "Use the selected mention roles. Members can add or remove these roles for themselves with “Toggle Notification Ping (for me)” below listing announcements. No new role is created."
          : "Create a silver role named EF Limited and mention it on new listing announcements. Members can subscribe or unsubscribe with “Toggle Notification Ping (for me)” below each listing."}</p>
      </div>
    </div>
    {data?.roles.length ? <ul className="space-y-1 break-words text-xs text-zinc-300">{data.roles.map(role => <li key={role.id}>@{role.name} <span className="text-muted-foreground">({role.id})</span></li>)}</ul> : null}
    <p id={`${id}-status`} className="text-xs text-muted-foreground" role="status">{disabled ? "Save your channel and role selections before changing this setting." : error ? error.message : data?.reason || (isPending ? "Checking role permissions…" : "New installations request Manage Roles; existing server permissions stay unchanged. The bot must sit above every notification role. Self-service roles cannot grant server permissions.")}</p>
    {save.error && <p className="text-xs text-red-300" role="alert">{save.error.message}</p>}
    <div className="flex flex-wrap gap-2">
      {data?.enabled && !data.roleIds.length && <Button variant="secondary" size="sm" disabled={save.isPending || disabled || !data.canEnable} onClick={() => save.mutate({ enabled: true })}>Retry role setup</Button>}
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

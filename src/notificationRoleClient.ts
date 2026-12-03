import type { GuildConfig } from "./kv";

export const NOTIFICATION_TOGGLE_ID = "ef_notification_toggle";
export const NOTIFICATION_ROLE_NAME = "EF Limited";
export const NOTIFICATION_ROLE_COLOR = 0xc0c0c0;
export function notificationToggleRow() { return { type: 1, components: [{ type: 2, style: 2, custom_id: NOTIFICATION_TOGGLE_ID, label: "Toggle Notification Ping (for me)" }] }; }
export type NotificationRoleMode = "managed" | "existing";
export interface NotificationRoleSetting { enabled: boolean; managedRoleId?: string; mode?: NotificationRoleMode }
export interface NotificationRoleStatus {
  enabled: boolean;
  mode: NotificationRoleMode;
  managedRoleId?: string;
  roleIds: string[];
  canEnable: boolean;
  reason?: string;
  canRestyle: boolean;
  roles: Array<{ id: string; name: string; color: number }>;
}
export function notificationRoleMode(config: GuildConfig | null): NotificationRoleMode {
  if (config?.notificationRole?.mode) return config.notificationRole.mode;
  return config?.roleIds.some(id => id !== config.notificationRole?.managedRoleId) ? "existing" : "managed";
}
export function notificationToggleEnabled(config: GuildConfig | null): boolean {
  return config?.notificationRole?.enabled === true && config.roleIds.length > 0;
}
export async function listingNotificationToggle(env: any, guildId: string, config: GuildConfig | null): Promise<boolean> {
  if (!notificationToggleEnabled(config)) return false;
  try { const status = await notificationRoleRequest<NotificationRoleStatus>(env, guildId, "status"); return status.enabled && status.canEnable; }
  catch { return false; }
}
export async function notificationRoleRequest<T>(env: any, guildId: string, action: string, body: Record<string, unknown> = {}): Promise<T> {
  if (!env.NOTIFICATION_ROLES) throw new Error("Notification role management is unavailable. Try again shortly.");
  const binding = env.NOTIFICATION_ROLES;
  const response = await binding.get(binding.idFromName(guildId)).fetch(new Request(`https://notification-roles.internal/${action}`, {
    method: "POST", body: JSON.stringify({ ...body, guildId }),
  }));
  const result = await response.json() as T & { error?: string };
  if (!response.ok) throw new Error(result.error || "Notification roles could not be updated.");
  return result;
}

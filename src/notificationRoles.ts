import { fetchDiscordWithRetry } from "./discord";
import { getGuildConfig, setGuildConfig, type GuildConfig } from "./kv";
import { NOTIFICATION_ROLE_COLOR, NOTIFICATION_ROLE_NAME, notificationRoleRequest, notificationRoleMode, type NotificationRoleStatus, type NotificationRoleMode } from "./notificationRoleClient";
import { refreshGuildListingNotificationButtons } from "./scraper";

export interface NotificationRoleStorage {
  get<T>(key: string): Promise<T | undefined>;
  put<T>(key: string, value: T): Promise<void>;
  delete(key: string): Promise<unknown>;
}
interface Role { id: string; name: string; color: number; position: number; permissions: string; managed?: boolean }
interface CreationIntent { before: string[]; startedAt: number }
interface Cohort { guildIds: string[]; cursor: number; retry?: string[] }
const SILVER_COLORS = { primary_color: NOTIFICATION_ROLE_COLOR, secondary_color: null, tertiary_color: null };

// Discord breaks equal numeric positions by snowflake: the older (smaller) ID
// ranks higher. @everyone remains the lowest role regardless of its ID.
function roleIsAbove(role: Role, other: Role, guildId: string): boolean {
  if (role.id === other.id || role.id === guildId) return false;
  if (other.id === guildId) return true;
  return role.position > other.position || (role.position === other.position && BigInt(role.id) < BigInt(other.id));
}

// One coordinator per server serializes creation and member toggles. The separately
// named rollout coordinator snapshots existing servers once, then processes that cohort.
export class NotificationRoles {
  private pending: Promise<unknown> = Promise.resolve();
  constructor(private readonly state: { storage: NotificationRoleStorage; waitUntil(task: Promise<unknown>): void }, private readonly env: any) {}

  private async discord(path: string, init: RequestInit = {}) {
    const token = this.env.DISCORD_BOT_TOKEN;
    if (!token) throw new Error("The Discord bot is unavailable.");
    const response = await fetchDiscordWithRetry(`https://discord.com/api/v10${path}`, {
      ...init, headers: { Authorization: `Bot ${token}`, "Content-Type": "application/json", ...init.headers },
    });
    if (!response.ok) {
      await response.body?.cancel();
      throw new Error(`Discord returned HTTP ${response.status}. Check Manage Roles and the bot's role position.`);
    }
    return response.status === 204 ? null : response.json();
  }

  private async roles(guildId: string, requireManageRoles = true): Promise<{ roles: Role[]; highest: Role | null; canManage: boolean }> {
    const botId = this.env.DISCORD_APPLICATION_ID || this.env.DISCORD_CLIENT_ID;
    const [roles, member] = await Promise.all([
      this.discord(`/guilds/${guildId}/roles`) as Promise<Role[]>,
      this.discord(`/guilds/${guildId}/members/${botId}`).catch(error => { if (requireManageRoles) throw error; return null; }),
    ]);
    const own = roles.filter(role => role.id === guildId || member?.roles?.includes(role.id));
    const permissions = own.reduce((bits, role) => bits | BigInt(role.permissions), 0n);
    const canManage = Boolean(permissions & (0x10000000n | 8n));
    if (requireManageRoles && !canManage) throw new Error("Grant the bot Manage Roles in Discord before enabling member notification toggles.");
    const highest = own.reduce<Role | null>((top, role) => !top || roleIsAbove(role, top, guildId) ? role : top, null);
    return { roles, highest, canManage };
  }

  private validateTargets(guildId: string, ids: string[], roles: Role[], highest: Role | null, selfService = true) {
    for (const id of ids) {
      const role = roles.find(item => item.id === id);
      if (!role || !highest || role.id === guildId || role.managed || !roleIsAbove(highest, role, guildId)) {
        throw new Error("Every notification mention role must exist below the bot's highest role and be assignable by the bot.");
      }
      if (selfService && BigInt(role.permissions) !== 0n) throw new Error("Self-service notification roles must not grant server permissions. Use a dedicated notification role.");
    }
  }

  private async status(guildId: string): Promise<NotificationRoleStatus> {
    const config = await getGuildConfig(this.env, guildId);
    const result: NotificationRoleStatus = { enabled: config?.notificationRole?.enabled === true, mode: notificationRoleMode(config), managedRoleId: config?.notificationRole?.managedRoleId, roleIds: config?.roleIds || [], canEnable: false, canRestyle: false, roles: [] };
    try {
      const { roles, highest, canManage } = await this.roles(guildId, false);
      // Reading names and choosing an existing mention source do not require
      // assignment permission. Keep names visible when a role is above the bot.
      result.roles = roles.filter(role => result.roleIds.includes(role.id)).map(({ id, name, color }) => ({ id, name, color }));
      if (!canManage) throw new Error("Grant the bot Manage Roles in Discord before enabling member notification toggles.");
      if (!highest || highest.id === guildId) throw new Error("Move the bot's role above the notification roles in Discord.");
      this.validateTargets(guildId, result.roleIds, roles, highest, false);
      result.canRestyle = result.roles.length > 0;
      this.validateTargets(guildId, result.roleIds, roles, highest);
      if (result.mode === "managed" && result.roleIds.some(id => id !== result.managedRoleId)) throw new Error("Existing mention roles are selected. Choose existing roles or clear the mention roles before enabling managed EF Limited setup.");
      if (result.mode === "existing" && !result.roleIds.length) throw new Error("Select at least one existing mention role before enabling member notification toggles.");
      result.canEnable = true;
    } catch (error) { result.reason = error instanceof Error ? error.message : "Notification roles are unavailable."; }
    return result;
  }

  private async ensure(guildId: string, config: GuildConfig): Promise<GuildConfig> {
    const { roles, highest } = await this.roles(guildId);
    if (!highest || highest.id === guildId) throw new Error("Move the bot's role above the notification roles in Discord.");
    if (config.roleIds.length === 1 && config.roleIds[0] === config.notificationRole?.managedRoleId && !roles.some(role => role.id === config.roleIds[0])) config = { ...config, roleIds: [] };
    if (config.roleIds.length) {
      this.validateTargets(guildId, config.roleIds, roles, highest);
      return config;
    }
    // Never adopt an operator's same-named role. Reuse only our recorded role or a
    // uniquely identified result of an interrupted creation attempt.
    let role = roles.find(item => item.id === config.notificationRole?.managedRoleId);
    const intent = await this.state.storage.get<CreationIntent>("creation");
    if (!role && intent) {
      const candidates = roles.filter(item => !intent.before.includes(item.id) && item.name === NOTIFICATION_ROLE_NAME && item.color === NOTIFICATION_ROLE_COLOR && item.permissions === "0" && !item.managed);
      if (candidates.length !== 1) throw new Error("A previous EF Limited role creation could not be confirmed. Contact the administrator before retrying; no duplicate role was created.");
      role = candidates[0];
    }
    if (!role) {
      await this.state.storage.put("creation", { before: roles.map(item => item.id), startedAt: Date.now() });
      try {
        role = await this.discord(`/guilds/${guildId}/roles`, { method: "POST", body: JSON.stringify({ name: NOTIFICATION_ROLE_NAME, colors: SILVER_COLORS, permissions: "0", mentionable: true, hoist: false }) });
      } catch (error) {
        // Keep intent on ambiguous network failures to prevent duplicate creation.
        if (error instanceof Error && /HTTP (400|401|403|404|429)/.test(error.message)) await this.state.storage.delete("creation");
        throw error;
      }
      if (!role?.id) throw new Error("Discord did not confirm the created notification role.");
    }
    if (BigInt(role.permissions) !== 0n || role.managed) throw new Error("The managed notification role has server permissions and cannot be offered for self-assignment.");
    // Creating a role may shift positions. Re-read before enabling so neither a
    // recovered role nor a previously managed role can bypass the hierarchy gate.
    const current = await this.roles(guildId);
    this.validateTargets(guildId, [role.id], current.roles, current.highest);
    // Persist the ID before any further work, including in-place message edits.
    const next = { ...config, roleIds: [role.id], notificationRole: { enabled: true, managedRoleId: role.id, mode: "managed" as const } };
    await setGuildConfig(this.env, guildId, next);
    await this.state.storage.delete("creation");
    return next;
  }

  private refresh(guildId: string) {
    this.state.waitUntil(refreshGuildListingNotificationButtons(this.env, guildId).catch(() => console.warn("Notification button refresh will retry on the next listing update.")));
  }

  private async configure(guildId: string, options: { enabled?: boolean; mode?: NotificationRoleMode }) {
    let config = await getGuildConfig(this.env, guildId) || { channelId: "", roleIds: [] };
    const mode = options.mode ?? notificationRoleMode(config);
    const sourceChanged = mode !== notificationRoleMode(config);
    if (sourceChanged && options.enabled === true) throw new Error("Save the role source before enabling member notification toggles.");
    const enabled = options.enabled ?? (!sourceChanged && config.notificationRole?.enabled === true);
    if (enabled) {
      if (mode === "managed") {
        if (config.roleIds.some(id => id !== config.notificationRole?.managedRoleId)) throw new Error("Existing mention roles are selected. Choose existing roles or clear the mention roles before enabling managed EF Limited setup.");
        config = await this.ensure(guildId, config);
      } else {
        if (!config.roleIds.length) throw new Error("Select at least one existing mention role before enabling member notification toggles.");
        const { roles, highest } = await this.roles(guildId);
        this.validateTargets(guildId, config.roleIds, roles, highest);
      }
      config = { ...config, notificationRole: { ...config.notificationRole, enabled: true, mode } };
    } else {
      const managedId = config.notificationRole?.managedRoleId;
      config = { ...config, roleIds: mode === "managed" && options.enabled === false ? config.roleIds.filter(id => id !== managedId) : config.roleIds, notificationRole: { ...config.notificationRole, enabled: false, mode } };
    }
    await setGuildConfig(this.env, guildId, config);
    this.refresh(guildId);
    return this.status(guildId);
  }

  private async toggle(guildId: string, userId: string, interactionId: string) {
    const receiptKey = `interaction:${interactionId}`;
    const prior = await this.state.storage.get<{ content?: string; enabled: boolean; roleIds: string[] }>(receiptKey);
    if (prior?.content) return { content: prior.content };
    const config = await getGuildConfig(this.env, guildId);
    if (!config?.notificationRole?.enabled || !config.roleIds.length) throw new Error("Personal notification toggles are disabled for this server.");
    const { roles, highest } = await this.roles(guildId);
    this.validateTargets(guildId, config.roleIds, roles, highest);
    const member = await this.discord(`/guilds/${guildId}/members/${userId}`);
    if (prior && JSON.stringify(prior.roleIds) !== JSON.stringify(config.roleIds)) throw new Error("Notification settings changed. Click the button again to use the current roles.");
    const enabled = prior?.enabled ?? !config.roleIds.every(id => member.roles?.includes(id));
    if (!prior) {
      const recent = await this.state.storage.get<string[]>("recent") || [];
      recent.push(receiptKey);
      while (recent.length > 100) await this.state.storage.delete(recent.shift()!);
      await this.state.storage.put("recent", recent);
    }
    await this.state.storage.put(receiptKey, { enabled, roleIds: config.roleIds });
    const changed: string[] = [];
    try {
      for (const id of config.roleIds) {
        if (Boolean(member.roles?.includes(id)) === enabled) continue;
        // Record before the request: a disconnected response can still mean
        // Discord applied the mutation, so compensation must include this role.
        changed.push(id);
        await this.discord(`/guilds/${guildId}/members/${userId}/roles/${id}`, { method: enabled ? "PUT" : "DELETE" });
      }
    } catch (error) {
      let restored = true;
      for (const id of changed.reverse()) {
        try { await this.discord(`/guilds/${guildId}/members/${userId}/roles/${id}`, { method: member.roles?.includes(id) ? "PUT" : "DELETE" }); }
        catch { restored = false; }
      }
      if (!restored) throw new Error("Discord could not finish updating every notification role. Some roles may have changed; ask a server operator to check your notification roles.");
      throw new Error("Discord could not update all notification roles. Your previous roles were restored; try again.");
    }
    const result = { content: enabled ? "Listing notification pings are now ON for you in this server." : "Listing notification pings are now OFF for you in this server." };
    await this.state.storage.put(receiptKey, { ...result, enabled, roleIds: config.roleIds });
    // At most 100 recent interaction IDs and results are kept, without member IDs.
    return result;
  }

  private async rollout() {
    let cohort = await this.state.storage.get<Cohort>("rollout-v1");
    if (!cohort) {
      const guildIds: string[] = [];
      let after = "";
      for (;;) {
        const guilds = await this.discord(`/users/@me/guilds?limit=200${after ? `&after=${after}` : ""}`) as Array<{ id: string }>;
        guildIds.push(...guilds.map(item => item.id));
        if (guilds.length < 200) break;
        after = guilds.at(-1)!.id;
      }
      cohort = { guildIds: [...new Set(guildIds)], cursor: 0 };
      await this.state.storage.put("rollout-v1", cohort);
    }
    for (let count = 0; cohort.cursor < cohort.guildIds.length && count < 3; count++) {
      const guildId = cohort.guildIds[cohort.cursor];
      const result = await notificationRoleRequest<{ ready: boolean }>(this.env, guildId, "migrate");
      if (!result.ready) cohort.retry = [...new Set([...(cohort.retry || []), guildId])];
      cohort.cursor++;
      await this.state.storage.put("rollout-v1", cohort);
    }
    if (cohort.cursor === cohort.guildIds.length) {
      const pending = cohort.retry || [];
      for (const guildId of pending.slice(0, 3)) {
        const result = await notificationRoleRequest<{ ready: boolean }>(this.env, guildId, "migrate");
        cohort.retry = (cohort.retry || []).filter(id => id !== guildId);
        if (!result.ready) cohort.retry.push(guildId);
      }
      await this.state.storage.put("rollout-v1", cohort);
    }
    return { complete: cohort.cursor === cohort.guildIds.length, processed: cohort.cursor, total: cohort.guildIds.length };
  }

  private async handle(request: Request) {
    if (request.method !== "POST") return new Response(null, { status: 405 });
    const path = new URL(request.url).pathname;
    if (path === "/rollout") return Response.json(await this.rollout());
    const body = await request.json() as { guildId: string; enabled?: boolean; mode?: NotificationRoleMode; userId?: string; interactionId?: string; channelId?: string; roleIds?: string[]; confirmation?: Array<{ id: string; name: string; color: number }> };
    const { guildId } = body;
    if (!/^\d{17,22}$/.test(guildId)) throw new Error("Invalid server.");
    if (path === "/status") return Response.json(await this.status(guildId));
    if (path === "/restyle") {
      const config = await getGuildConfig(this.env, guildId);
      if (!config?.roleIds.length) throw new Error("No notification mention roles are selected.");
      const { roles, highest } = await this.roles(guildId);
      this.validateTargets(guildId, config.roleIds, roles, highest, false);
      const targets = roles.filter(role => config.roleIds.includes(role.id));
      const expected = targets.map(({ id, name, color }) => ({ id, name, color }));
      if (JSON.stringify(body.confirmation) !== JSON.stringify(expected)) throw new Error("Review the current role names and confirm the styling change again.");
      for (const role of targets) await this.discord(`/guilds/${guildId}/roles/${role.id}`, { method: "PATCH", body: JSON.stringify({ name: NOTIFICATION_ROLE_NAME, colors: SILVER_COLORS }) });
      return Response.json(await this.status(guildId));
    }
    if (path === "/save") {
      const config = await getGuildConfig(this.env, guildId) || { channelId: "", roleIds: [] };
      const roleIds = body.roleIds || [];
      const changed = [...config.roleIds].sort().join() !== [...roleIds].sort().join();
      const mode = changed && roleIds.some(id => id !== config.notificationRole?.managedRoleId) ? "existing" : notificationRoleMode(config);
      await setGuildConfig(this.env, guildId, { ...config, channelId: body.channelId || "", roleIds, embedConfig: undefined, notificationRole: { ...config.notificationRole, mode, enabled: changed ? false : config.notificationRole?.enabled === true } });
      if (changed) this.refresh(guildId);
      return Response.json({ ok: true });
    }
    if (path === "/configure") {
      if ((body.enabled !== undefined && typeof body.enabled !== "boolean") || (body.mode !== undefined && body.mode !== "managed" && body.mode !== "existing") || (body.enabled === undefined && body.mode === undefined)) throw new Error("Choose a notification role source or whether member notification toggles are enabled.");
      return Response.json(await this.configure(guildId, { enabled: body.enabled, mode: body.mode }));
    }
    if (path === "/migrate") {
      const config = await getGuildConfig(this.env, guildId);
      if (!config?.notificationRole) {
        const eligible = !config?.roleIds.length;
        await setGuildConfig(this.env, guildId, { ...config, channelId: config?.channelId || "", roleIds: config?.roleIds || [], notificationRole: { enabled: eligible, mode: eligible ? "managed" : "existing" } });
        if (!eligible) this.refresh(guildId);
      }
      const current = await getGuildConfig(this.env, guildId);
      if (current?.notificationRole?.enabled && notificationRoleMode(current) === "managed" && !current.roleIds.length) {
        try { await this.ensure(guildId, current); this.refresh(guildId); }
        catch (error) { console.warn("Notification role setup needs attention for server", guildId); return Response.json({ ready: false }); }
      }
      return Response.json({ ready: true });
    }
    if (path === "/toggle" && /^\d{17,22}$/.test(body.userId || "") && /^\d{17,22}$/.test(body.interactionId || "")) {
      return Response.json(await this.toggle(guildId, body.userId!, body.interactionId!));
    }
    return new Response(null, { status: 404 });
  }

  fetch(request: Request): Promise<Response> {
    const task = this.pending.then(() => this.handle(request));
    this.pending = task.catch(() => {});
    return task.catch(error => Response.json({ error: error instanceof Error ? error.message : "Notification roles are unavailable." }, { status: 400 }));
  }
}

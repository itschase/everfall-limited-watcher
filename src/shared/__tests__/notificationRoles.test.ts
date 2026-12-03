import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { createLocalD1 } from "../../localD1";
import { getGuildConfig, setGuildConfig, markListingSentToGuild } from "../../kv";
import { NotificationRoles } from "../../notificationRoles";
import { notificationRoleRequest, NOTIFICATION_ROLE_COLOR, NOTIFICATION_TOGGLE_ID, type NotificationRoleStatus, listingNotificationToggle } from "../../notificationRoleClient";
import { buildCarDropPayload } from "../presentation";
import { handleInteraction } from "../../commands";
import { createSessionToken, BOT_PERMISSIONS } from "../../admin";
import { handleApiRequest } from "../../api";
import { getReleaseDestination } from "../../releaseQueueClient";

const guild = "111111111111111111";
const other = "222222222222222222";
const future = "777777777777777777";
const bot = "333333333333333333";
const member = "444444444444444444";
const roleId = "555555555555555555";
const secondRole = "666666666666666666";

test("new bot invites request Manage Roles without requesting Administrator", () => {
  const permissions = BigInt(BOT_PERMISSIONS);
  assert.notEqual(permissions & (1n << 28n), 0n);
  assert.equal(permissions & 8n, 0n);
});

function fixture(t: any) {
  const db = createLocalD1(":memory:");
  t.after(() => db.close());
  const env: any = { DB: db, DISCORD_BOT_TOKEN: "fixture", DISCORD_APPLICATION_ID: bot, DISCORD_CLIENT_SECRET: "fixture", PUBLIC_ORIGIN: "https://watcher.example.test" };
  const stores = new Map<string, Map<string, unknown>>();
  const instances = new Map<string, NotificationRoles>();
  const work: Promise<unknown>[] = [];
  env.NOTIFICATION_ROLES = { idFromName: (name: string) => name, get(name: string) {
    if (!stores.has(name)) stores.set(name, new Map());
    const values = stores.get(name)!;
    if (!instances.has(name)) instances.set(name, new NotificationRoles({ waitUntil: task => work.push(task), storage: {
      async get<T>(key: string) { return structuredClone(values.get(key)) as T | undefined; },
      async put<T>(key: string, value: T) { values.set(key, structuredClone(value)); },
      async delete(key: string) { values.delete(key); },
    } }, env));
    return instances.get(name)!;
  } };
  const roles = [
    { id: guild, name: "@everyone", color: 0, permissions: "0", position: 0 },
    { id: bot, name: "Bot", color: 0, permissions: "268435456", position: 10 },
    { id: roleId, name: "Existing pings", color: 123, permissions: "0", position: 1 },
    { id: secondRole, name: "Other pings", color: 456, permissions: "0", position: 2 },
  ];
  const memberRoles = new Map<string, string[]>();
  let guilds = [guild, other];
  let creates = 0;
  let ambiguousCreation = false;
  let failedMemberRole: string | null = null;
  const mutations: Array<{ url: string; method: string; body?: any }> = [];
  const replies: any[] = [];
  const messages = new Map<string, any>();
  t.mock.method(globalThis, "fetch", async (input: any, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method || "GET";
    if (url.includes("webhooks/") && method === "PATCH") { replies.push(JSON.parse(String(init?.body))); return Response.json({ id: "reply" }); }
    if (url.includes("/users/@me/guilds")) return Response.json(guilds.map(id => ({ id })));
    if (method !== "GET") mutations.push({ url, method, body: init?.body ? JSON.parse(String(init.body)) : undefined });
    const messageMatch = url.match(/\/channels\/\d+\/messages\/(\d+)$/);
    if (messageMatch) {
      const message = messages.get(messageMatch[1]);
      if (!message) return new Response("{}", { status: 404 });
      if (method === "PATCH") Object.assign(message, JSON.parse(String(init?.body)));
      return Response.json(message);
    }
    if (/\/roles$/.test(url) && method === "GET") return Response.json(roles);
    if (/\/roles$/.test(url) && method === "POST") {
      const data = JSON.parse(String(init?.body));
      const role = { ...data, color: data.colors.primary_color, id: String(888888888888888880n + BigInt(++creates)), position: 1 };
      roles.push(role);
      if (ambiguousCreation) { ambiguousCreation = false; throw new Error("Disconnected after creation"); }
      return Response.json(role);
    }
    if (url.includes(`/members/${bot}`)) return Response.json({ roles: [bot] });
    const memberMatch = url.match(/\/members\/(\d+)(?:\/roles\/(\d+))?$/);
    if (memberMatch) {
      const [, userId, target] = memberMatch;
      const ids = memberRoles.get(userId) || [];
      if (method === "GET") return Response.json({ roles: ids });
      if (failedMemberRole === target) { failedMemberRole = null; return new Response("{}", { status: 403 }); }
      memberRoles.set(userId, method === "PUT" ? [...new Set([...ids, target])] : ids.filter(id => id !== target));
      return new Response(null, { status: 204 });
    }
    const styleMatch = url.match(/\/roles\/(\d+)$/);
    if (styleMatch && method === "PATCH") { const role = roles.find(item => item.id === styleMatch[1])!; const data = JSON.parse(String(init?.body)); Object.assign(role, data, { color: data.colors.primary_color }); return Response.json(role); }
    return new Response("{}", { status: 404 });
  });
  return { db, env, stores, instances, roles, memberRoles, mutations, replies, messages,
    get creates() { return creates; }, setAmbiguous() { ambiguousCreation = true; }, setGuilds(ids: string[]) { guilds = ids; },
    failMemberRole(id: string) { failedMemberRole = id; },
    async flush() { while (work.length) await Promise.all(work.splice(0)); },
  };
}

test("one-time rollout preserves existing mention roles, creates only roleless roles, and excludes future servers", async t => {
  const f = fixture(t);
  // Insert a legacy configuration without the new default field.
  await setGuildConfig(f.env, guild, { channelId: "", roleIds: [] });
  await f.db.prepare("UPDATE guilds SET config_json = ? WHERE guild_id = ?").bind(JSON.stringify({ channelId: "", roleIds: [] }), guild).run();
  await setGuildConfig(f.env, other, { channelId: "", roleIds: [roleId] });
  await f.db.prepare("UPDATE guilds SET config_json = ? WHERE guild_id = ?").bind(JSON.stringify({ channelId: "", roleIds: [roleId] }), other).run();
  await notificationRoleRequest(f.env, "rollout", "rollout");
  assert.equal(f.creates, 1);
  const config = await getGuildConfig(f.env, guild);
  assert.equal(config?.notificationRole?.enabled, true);
  assert.equal(config?.roleIds[0], config?.notificationRole?.managedRoleId);
  assert.equal(getReleaseDestination({ ...config!, channelId: other })?.notificationToggle, true);
  assert.deepEqual((await getGuildConfig(f.env, other))?.roleIds, [roleId]);
  assert.equal((await getGuildConfig(f.env, other))?.notificationRole?.enabled, false);
  const creation = f.mutations.find(item => item.method === "POST")!;
  assert.deepEqual(creation.body, { name: "EF Limited", colors: { primary_color: NOTIFICATION_ROLE_COLOR, secondary_color: null, tertiary_color: null }, permissions: "0", mentionable: true, hoist: false });
  f.setGuilds([guild, other, future]);
  await notificationRoleRequest(f.env, "rollout", "rollout");
  assert.equal(await getGuildConfig(f.env, future), null);
  await setGuildConfig(f.env, future, { channelId: "", roleIds: [] });
  assert.equal((await getGuildConfig(f.env, future))?.notificationRole?.enabled, false);
  await f.flush();
});

test("manual enable reuses all existing mention roles; confirmed styling preserves permissions and membership", async t => {
  const f = fixture(t);
  await setGuildConfig(f.env, guild, { channelId: "", roleIds: [roleId, secondRole] });
  await notificationRoleRequest(f.env, guild, "configure", { enabled: true });
  assert.equal(f.creates, 0);
  assert.equal((await getGuildConfig(f.env, guild))?.notificationRole?.enabled, true);
  await assert.rejects(notificationRoleRequest(f.env, guild, "restyle"), /confirm/i);
  const before = f.roles.filter(role => [roleId, secondRole].includes(role.id)).map(({ id, name, color }) => ({ id, name, color }));
  await notificationRoleRequest(f.env, guild, "restyle", { confirmation: before });
  const edits = f.mutations.filter(item => item.method === "PATCH");
  assert.equal(edits.length, 2);
  assert.ok(edits.every(item => Object.keys(item.body).sort().join() === "colors,name"));
  assert.ok(edits.every(item => item.body.colors.primary_color === NOTIFICATION_ROLE_COLOR && item.body.colors.secondary_color === null && item.body.colors.tertiary_color === null), "Silver styling clears gradient and holographic colors");
  assert.ok(f.roles.filter(role => [roleId, secondRole].includes(role.id)).every(role => role.name === "EF Limited" && role.color === NOTIFICATION_ROLE_COLOR && role.permissions === "0"));
  assert.equal(f.memberRoles.size, 0);
  await notificationRoleRequest(f.env, guild, "configure", { enabled: false });
  assert.deepEqual((await getGuildConfig(f.env, guild))?.roleIds, [roleId, secondRole]);
  await f.flush();
});

test("existing role source can be saved and read above the bot without enabling assignment or changing Discord roles", async t => {
  const f = fixture(t);
  const selected = f.roles.find(role => role.id === roleId)!;
  selected.position = 11;
  f.roles.find(role => role.id === bot)!.permissions = "0";
  await setGuildConfig(f.env, guild, { channelId: other, roleIds: [roleId] });
  const status = await notificationRoleRequest<NotificationRoleStatus>(f.env, guild, "configure", { mode: "existing", enabled: false });
  assert.equal(status.mode, "existing");
  assert.equal(status.enabled, false);
  assert.equal(status.canEnable, false);
  assert.equal(status.canRestyle, false);
  assert.equal(status.roles[0].name, "Existing pings", "Role names remain readable without assignment permission");
  assert.deepEqual((await getGuildConfig(f.env, guild))?.roleIds, [roleId], "Normal announcement mentions are preserved");
  assert.equal(await listingNotificationToggle(f.env, guild, await getGuildConfig(f.env, guild)), false);
  await assert.rejects(notificationRoleRequest(f.env, guild, "configure", { enabled: true, mode: "existing" }), /Manage Roles/);
  assert.equal(f.mutations.length, 0);
  assert.equal(f.creates, 0);
  await f.flush();
});

test("managed source with custom mentions remains disabled without creating roles and selecting new custom roles restores existing mode", async t => {
  const f = fixture(t);
  await setGuildConfig(f.env, guild, { channelId: other, roleIds: [roleId] });
  await notificationRoleRequest(f.env, guild, "configure", { mode: "existing", enabled: true });
  const status = await notificationRoleRequest<NotificationRoleStatus>(f.env, guild, "configure", { mode: "managed" });
  assert.equal(status.mode, "managed");
  assert.equal(status.enabled, false, "Changing a role source cannot silently carry enabled self-service into the new source");
  assert.equal(status.canEnable, false);
  assert.deepEqual((await getGuildConfig(f.env, guild))?.roleIds, [roleId]);
  await assert.rejects(notificationRoleRequest(f.env, guild, "configure", { enabled: true }), /Existing mention roles/);
  assert.equal(f.creates, 0);
  await notificationRoleRequest(f.env, guild, "save", { channelId: other, roleIds: [secondRole] });
  const saved = await getGuildConfig(f.env, guild);
  assert.equal(saved?.notificationRole?.mode, "existing");
  assert.equal(saved?.notificationRole?.enabled, false);
  assert.deepEqual(saved?.roleIds, [secondRole]);
  assert.equal(f.mutations.length, 0);
  await f.flush();
});

test("existing mode never creates a role and retains a managed role selected as the existing mention source", async t => {
  const f = fixture(t);
  await setGuildConfig(f.env, guild, { channelId: other, roleIds: [] });
  const empty = await notificationRoleRequest<NotificationRoleStatus>(f.env, guild, "configure", { mode: "existing", enabled: false });
  assert.equal(empty.canEnable, false);
  await assert.rejects(notificationRoleRequest(f.env, guild, "configure", { enabled: true }), /Select at least one/);
  assert.equal(f.creates, 0);
  await assert.rejects(notificationRoleRequest(f.env, guild, "configure", { mode: "managed", enabled: true }), /Save the role source/);
  assert.equal(f.creates, 0, "A combined request cannot create a role while switching the source");
  await notificationRoleRequest(f.env, guild, "configure", { mode: "managed" });
  await notificationRoleRequest(f.env, guild, "configure", { enabled: true });
  const managedId = (await getGuildConfig(f.env, guild))!.notificationRole!.managedRoleId!;
  await notificationRoleRequest(f.env, guild, "configure", { mode: "existing", enabled: false });
  const saved = await getGuildConfig(f.env, guild);
  assert.equal(saved?.notificationRole?.mode, "existing");
  assert.equal(saved?.notificationRole?.enabled, false);
  assert.deepEqual(saved?.roleIds, [managedId], "Disabling member toggles must preserve an existing-mode announcement target");
  assert.equal(f.creates, 1);
  await f.flush();
});

test("role hierarchy and permissions are rechecked for enable, assignment and confirmed restyling", async t => {
  const f = fixture(t);
  await setGuildConfig(f.env, guild, { channelId: "", roleIds: [roleId] });
  const role = f.roles.find(item => item.id === roleId)!;
  role.position = 11;
  await assert.rejects(notificationRoleRequest(f.env, guild, "configure", { enabled: true }), /below/i);
  await assert.rejects(notificationRoleRequest(f.env, guild, "restyle", { confirmation: [{ id: role.id, name: role.name, color: role.color }] }), /below/i);
  role.position = 1;
  role.permissions = "8";
  await assert.rejects(notificationRoleRequest(f.env, guild, "configure", { enabled: true }), /permissions/i);
  role.permissions = "0";
  await notificationRoleRequest(f.env, guild, "configure", { enabled: true });
  role.position = 11;
  await assert.rejects(notificationRoleRequest(f.env, guild, "toggle", { userId: member, interactionId: future }), /below/i);
  assert.equal(f.mutations.length, 0);
  await f.flush();
});

test("creation is serialized and an ambiguous creation is recovered without duplicate roles", async t => {
  const f = fixture(t);
  await setGuildConfig(f.env, guild, { channelId: "", roleIds: [] });
  f.setAmbiguous();
  await assert.rejects(notificationRoleRequest(f.env, guild, "configure", { enabled: true }), /Disconnected/);
  await Promise.all([notificationRoleRequest(f.env, guild, "configure", { enabled: true }), notificationRoleRequest(f.env, guild, "configure", { enabled: true })]);
  assert.equal(f.creates, 1);
  await notificationRoleRequest(f.env, guild, "configure", { enabled: false });
  assert.deepEqual((await getGuildConfig(f.env, guild))?.roleIds, []);
  await notificationRoleRequest(f.env, guild, "configure", { enabled: true });
  assert.equal(f.creates, 1, "Re-enabling reuses the managed role and its existing members");
  await f.flush();
});

test("equal role positions use Discord's snowflake order for enable, toggle, and confirmed styling", async t => {
  const f = fixture(t);
  f.roles.find(role => role.id === bot)!.position = 1;
  const selected = f.roles.find(role => role.id === roleId)!;
  selected.position = 1;
  await setGuildConfig(f.env, guild, { channelId: "", roleIds: [roleId] });
  await notificationRoleRequest(f.env, guild, "configure", { enabled: true });
  const status = await notificationRoleRequest<{ canEnable: boolean; canRestyle: boolean; roles: Array<{ id: string; name: string; color: number }> }>(f.env, guild, "status");
  assert.equal(status.canEnable, true, "A newer role at the same numeric position is below the bot");
  assert.equal(status.canRestyle, true);
  await notificationRoleRequest(f.env, guild, "toggle", { userId: member, interactionId: future });
  assert.deepEqual(f.memberRoles.get(member), [roleId]);
  await notificationRoleRequest(f.env, guild, "restyle", { confirmation: status.roles });
  assert.equal(selected.name, "EF Limited");
  await notificationRoleRequest(f.env, guild, "configure", { enabled: false });
  selected.id = other; // This older ID outranks the bot at the same numeric position.
  await setGuildConfig(f.env, guild, { channelId: "", roleIds: [other] });
  await assert.rejects(notificationRoleRequest(f.env, guild, "configure", { enabled: true }), /below/i);
  await assert.rejects(notificationRoleRequest(f.env, guild, "restyle", { confirmation: [{ id: selected.id, name: selected.name, color: selected.color }] }), /below/i);
  await f.flush();
});

test("role provisioning and recovery accept a new role below the bot at an equal numeric position", async t => {
  const f = fixture(t);
  f.roles.find(role => role.id === bot)!.position = 1;
  await setGuildConfig(f.env, guild, { channelId: "", roleIds: [] });
  f.setAmbiguous();
  await assert.rejects(notificationRoleRequest(f.env, guild, "configure", { enabled: true }), /Disconnected/);
  await notificationRoleRequest(f.env, guild, "configure", { enabled: true });
  const config = await getGuildConfig(f.env, guild);
  assert.equal(config?.notificationRole?.enabled, true);
  assert.equal(config?.roleIds[0], config?.notificationRole?.managedRoleId);
  assert.equal(f.creates, 1, "The pending role is recovered without creating a duplicate");
  await f.flush();
});

test("re-enabling a managed role cannot bypass a later hierarchy change", async t => {
  const f = fixture(t);
  await setGuildConfig(f.env, guild, { channelId: "", roleIds: [] });
  await notificationRoleRequest(f.env, guild, "configure", { enabled: true });
  const managedId = (await getGuildConfig(f.env, guild))!.notificationRole!.managedRoleId!;
  await notificationRoleRequest(f.env, guild, "configure", { enabled: false });
  f.roles.find(role => role.id === managedId)!.position = 11;
  await assert.rejects(notificationRoleRequest(f.env, guild, "configure", { enabled: true }), /below/i);
  assert.equal((await getGuildConfig(f.env, guild))?.notificationRole?.enabled, false);
  assert.deepEqual((await getGuildConfig(f.env, guild))?.roleIds, []);
  assert.equal(f.creates, 1);
  await f.flush();
});

test("a failed multi-role update restores previous membership and retries its original intent", async t => {
  const f = fixture(t);
  await setGuildConfig(f.env, guild, { channelId: "", roleIds: [roleId, secondRole] });
  await notificationRoleRequest(f.env, guild, "configure", { enabled: true });
  f.failMemberRole(secondRole);
  await assert.rejects(notificationRoleRequest(f.env, guild, "toggle", { userId: member, interactionId: future }), /previous roles were restored/i);
  assert.deepEqual(f.memberRoles.get(member), []);
  const result = await notificationRoleRequest<{ content: string }>(f.env, guild, "toggle", { userId: member, interactionId: future });
  assert.match(result.content, /ON/);
  assert.deepEqual(f.memberRoles.get(member), [roleId, secondRole]);
  await f.flush();
});

test("signed member button responses are ephemeral, toggle only that member, and deduplicate delivery", async t => {
  const f = fixture(t);
  await setGuildConfig(f.env, guild, { channelId: "", roleIds: [roleId, secondRole] });
  await notificationRoleRequest(f.env, guild, "configure", { enabled: true });
  const { privateKey, publicKey } = crypto.generateKeyPairSync("ed25519");
  f.env.DISCORD_PUBLIC_KEY = publicKey.export({ format: "der", type: "spki" }).subarray(-32).toString("hex");
  async function click(id: string) {
    const body = JSON.stringify({ id, type: 3, application_id: bot, token: "fixture-token", guild_id: guild, member: { user: { id: member } }, message: { author: { id: bot } }, data: { custom_id: NOTIFICATION_TOGGLE_ID } });
    const timestamp = String(Math.floor(Date.now() / 1000));
    return handleInteraction(new Request("https://watcher.example.test/interactions", { method: "POST", body, headers: { "x-signature-timestamp": timestamp, "x-signature-ed25519": crypto.sign(null, Buffer.from(timestamp + body), privateKey).toString("hex") } }), f.env, { waitUntil(task: Promise<unknown>) { work.push(task); } } as any);
  }
  const work: Promise<unknown>[] = [];
  const response = await click(future);
  assert.deepEqual(await response.json(), { type: 5, data: { flags: 64 } });
  await Promise.all(work.splice(0));
  assert.deepEqual(f.memberRoles.get(member), [roleId, secondRole]);
  assert.match(f.replies.at(-1).content, /ON/);
  await click(future);
  await Promise.all(work.splice(0));
  assert.deepEqual(f.memberRoles.get(member), [roleId, secondRole]);
  await click("777777777777777778");
  await Promise.all(work.splice(0));
  assert.deepEqual(f.memberRoles.get(member), []);
  assert.match(f.replies.at(-1).content, /OFF/);
  assert.ok(f.mutations.every(item => !item.url.includes("/channels/")), "No public channel message is posted");
  await f.flush();
});

test("notification button is outside the listing container and absent for tests or disabled servers", () => {
  const car = { id: "9000001", name: "Vehicle", description: "Limited vehicle", images: [] };
  const payload = buildCarDropPayload({ car, notificationToggle: true });
  assert.equal(payload.components.at(-2).type, 17);
  assert.equal(payload.components.at(-1).type, 1);
  assert.equal(payload.components.at(-1).components[0].label, "Toggle Notification Ping (for me)");
  assert.equal(payload.components.at(-1).components[0].custom_id, NOTIFICATION_TOGGLE_ID);
  assert.ok(!JSON.stringify(buildCarDropPayload({ car })).includes(NOTIFICATION_TOGGLE_ID));
  assert.ok(!JSON.stringify(buildCarDropPayload({ car, notificationToggle: true, isTest: true })).includes(NOTIFICATION_TOGGLE_ID));
});

test("enabling and disabling edits only the listing button row and never changes its timestamp or posts a message", async t => {
  const f = fixture(t);
  await setGuildConfig(f.env, guild, { channelId: other, roleIds: [roleId] });
  const original = buildCarDropPayload({ car: { id: "9000001", name: "Car", description: "Limited vehicle", images: [], lastVerifiedAt: 1_800_000_000_000 } });
  const container = structuredClone(original.components[0]);
  f.messages.set(future, { ...original, id: future, author: { id: bot } });
  await markListingSentToGuild(f.env, guild, "9000001", { channelId: other, messageId: future });
  await notificationRoleRequest(f.env, guild, "configure", { enabled: true });
  await f.flush();
  assert.equal(f.messages.get(future).components[0].content, `<@&${roleId}>`);
  assert.deepEqual(f.messages.get(future).components[1], container);
  assert.equal(f.messages.get(future).components.at(-1).components[0].custom_id, NOTIFICATION_TOGGLE_ID);
  await notificationRoleRequest(f.env, guild, "configure", { enabled: false });
  await f.flush();
  assert.deepEqual(f.messages.get(future).components, [{ type: 10, content: `<@&${roleId}>` }, container]);
  const edits = f.mutations.filter(item => item.url.includes("/messages/"));
  assert.equal(edits.length, 2);
  assert.ok(edits.every(item => item.method === "PATCH" && Object.keys(item.body).sort().join() === "allowed_mentions,components"));
  assert.ok(edits.every(item => item.body.allowed_mentions.parse.length === 0 && item.body.allowed_mentions.roles.length === 0));
});

test("admin can explicitly enable existing roles and inspect their live names without creating or renaming roles", async t => {
  const f = fixture(t);
  f.env.DISCORD_PRIMARY_ADMINISTRATOR = member;
  await setGuildConfig(f.env, guild, { channelId: "", roleIds: [roleId] });
  const token = await createSessionToken(member, "admin", "", f.env.DISCORD_CLIENT_SECRET);
  const url = `https://watcher.example.test/api/admin/servers/${guild}/notification-role`;
  const headers = { Cookie: `everfall_session=${token}`, Origin: f.env.PUBLIC_ORIGIN, "Content-Type": "application/json" };
  const response = await handleApiRequest(new Request(url, { method: "POST", headers, body: JSON.stringify({ enabled: true }) }), f.env, new URL(url));
  assert.equal(response?.status, 200);
  const status: any = await response!.json();
  assert.equal(status.enabled, true);
  assert.equal(status.roles[0].name, "Existing pings");
  assert.equal(f.creates, 0);
  assert.equal(f.mutations.length, 0);
  await f.flush();
});

test("admin notification-role controls reject ordinary signed-in users and cross-origin saves", async t => {
  const f = fixture(t);
  const token = await createSessionToken(member, "member", "", f.env.DISCORD_CLIENT_SECRET);
  for (const action of ["configure", "restyle"]) {
    const response = await handleApiRequest(new Request(`https://watcher.example.test/api/admin/servers/${guild}/notification-role`, { method: "POST", headers: { Cookie: `everfall_session=${token}`, Origin: f.env.PUBLIC_ORIGIN, "Content-Type": "application/json" }, body: JSON.stringify({ action, enabled: true, confirmation: [] }) }), f.env, new URL(`https://watcher.example.test/api/admin/servers/${guild}/notification-role`));
    assert.equal(response?.status, 403);
  }
  const response = await handleApiRequest(new Request(`https://watcher.example.test/api/admin/servers/${guild}/notification-role`, { method: "POST", headers: { Cookie: `everfall_session=${token}`, Origin: "https://unrelated.example", "Content-Type": "application/json" }, body: JSON.stringify({ enabled: true }) }), f.env, new URL(`https://watcher.example.test/api/admin/servers/${guild}/notification-role`));
  assert.equal(response?.status, 403);
  assert.equal(f.mutations.length, 0);
});

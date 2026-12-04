import assert from "node:assert/strict";
import test from "node:test";
import { createSessionToken } from "../../admin";
import { handleApiRequest } from "../../api";
import { createLocalD1 } from "../../localD1";

const adminId = "571111111111111111";
const guildId = "572222222222222222";
const channelId = "573333333333333333";
const messageId = "574444444444444444";
const otherGuild = "575555555555555555";
const route = "/api/admin/platform-server";

async function setup() {
  const db = createLocalD1(":memory:");
  const secret = "platform-server-test";
  const env = {
    DB: db,
    DISCORD_CLIENT_SECRET: secret,
    DISCORD_PRIMARY_ADMINISTRATOR: adminId,
    DISCORD_BOT_TOKEN: "fixture",
    DISCORD_APPLICATION_ID: "576666666666666666",
  };
  const cookie = async (id: string) =>
    `everfall_session=${await createSessionToken(id, "fixture", "", secret)}`;
  const admin = await cookie(adminId);
  const member = await cookie("577777777777777777");
  const request = async (path: string, method = "GET", body?: unknown, session = admin) => {
    const url = new URL(path, "https://watcher.example.test");
    const response = await handleApiRequest(new Request(url, {
      method,
      headers: { cookie: session, "content-type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    }), env, url);
    assert.ok(response, `${method} ${path} must be handled`);
    return response;
  };
  return { db, env, request, member };
}

test("only the platform administrator can read, configure, invite or publish", async (t) => {
  const { db, request, member } = await setup();
  t.after(() => db.close());
  for (const [path, method] of [
    [route, "GET"], [route, "PUT"], [route + "/publish", "POST"],
    [route + "/invite", "POST"], [route + "/channels?guildId=" + guildId, "GET"],
  ]) {
    assert.equal((await request(path, method, undefined, "")).status, 401);
    assert.equal((await request(path, method, undefined, member)).status, 403);
  }
});

test("saving a platform server creates its public invite; publishing edits one scoped message", async (t) => {
  const { db, request, env } = await setup();
  t.after(() => db.close());
  let actualGuild = guildId;
  const sends: { path: string; method: string; body: any }[] = [];
  const channel = () => ({ id: channelId, guild_id: actualGuild, type: 0, name: "welcome" });
  t.mock.method(globalThis, "fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const path = new URL(String(input)).pathname.replace(/^\/api\/v10/, "");
    const method = init?.method || "GET";
    if (method === "GET" && path === `/channels/${channelId}`) return Response.json(channel());
    if (method === "GET" && path === `/guilds/${guildId}/channels`) return Response.json([channel()]);
    sends.push({ path, method, body: init?.body ? JSON.parse(String(init.body)) : null });
    if (path === `/channels/${channelId}/invites` && method === "POST") {
      return Response.json({ code: "previewCode", guild: { id: actualGuild }, channel: channel() });
    }
    if (path === `/channels/${channelId}/messages` && method === "POST" ||
        path === `/channels/${channelId}/messages/${messageId}` && method === "PATCH") {
      return Response.json({ id: messageId, channel_id: channelId });
    }
    throw new Error(`Unexpected Discord call: ${method} ${path}`);
  });
  const initial = await (await request(route)).json() as any;
  const embed = { ...initial.embed, title: "Our live showcase", buttonLabel: "Add to My Server" };
  const save = await request(route, "PUT", { guildId, channelId, embed });
  assert.equal(save.status, 200, await save.clone().text());
  const saved = await save.json() as any;
  assert.equal(saved.joinUrl, "https://discord.gg/previewCode");
  assert.equal(sends.length, 1, "configuration must never send a promotional message");
  assert.equal(sends[0].body.max_age, 0);
  assert.equal(sends[0].body.max_uses, 0);

  const publicResponse = await request("/api/public/presentation", "GET", undefined, "");
  assert.equal(publicResponse.status, 200);
  const publicConfig = await publicResponse.json() as any;
  assert.equal(publicConfig.joinUrl, saved.joinUrl);
  assert.equal(publicConfig.channelId, undefined);
  assert.equal(publicConfig.embed, undefined);
  const beforeInvalidDraft = sends.length;
  const invalidDraft = await request(route, "PUT", { guildId, channelId, embed: { ...embed, imageUrl: "javascript:alert(1)" } });
  assert.equal(invalidDraft.status, 400);
  assert.equal(sends.length, beforeInvalidDraft, "invalid drafts must never reach Discord");

  for (const method of ["POST", "PATCH"]) {
    const response = await request(route + "/publish", "POST", {});
    assert.equal(response.status, 200, await response.clone().text());
    assert.equal((await response.json() as any).messageId, messageId);
    const last = sends.at(-1)!;
    assert.equal(last.method, method);
    assert.equal(last.body.embeds[0].title, embed.title);
    assert.deepEqual(last.body.allowed_mentions.parse, []);
    const button = last.body.components[0].components[0];
    assert.equal(button.label, embed.buttonLabel);
    const install = new URL(button.url);
    assert.equal(install.searchParams.get("client_id"), env.DISCORD_APPLICATION_ID);
    assert.equal(install.searchParams.get("integration_type"), "0");
    assert.equal(install.searchParams.has("guild_id"), false);
  }

  actualGuild = otherGuild;
  const before = sends.length;
  assert.equal((await request(route, "PUT", { guildId, channelId, embed })).status, 400);
  for (const operation of ["invite", "publish"]) {
    const result = await request(route + "/" + operation, "POST", {});
    assert.ok(result.status >= 400, "reject a channel that no longer belongs to the platform guild");
  }
  assert.equal(sends.length, before, "cross-guild channels must receive no invite or message");
});

import { getD1Database, getMonitorStateValue, setMonitorStateValue } from "./d1";
import { fetchDiscordWithRetry } from "./discord";
import { buildGuildInstallUrl } from "./shared/discordInstall";
import { DEFAULT_PLATFORM_EMBED, type PlatformServerConfig, type PlatformEmbed } from "./shared/platformServer";

const KEY = "platform-server";
type Environment = Parameters<typeof getD1Database>[0] & { DISCORD_BOT_TOKEN?: string; DISCORD_APPLICATION_ID?: string; DISCORD_CLIENT_ID?: string };
export async function readPlatformServer(env: Environment): Promise<PlatformServerConfig> {
  const db = getD1Database(env);
  return (db && await getMonitorStateValue<PlatformServerConfig>(db, KEY)) || {
    guildId: null, channelId: null, joinUrl: null, messageId: null, embed: structuredClone(DEFAULT_PLATFORM_EMBED),
  };
}

function cleanEmbed(value: unknown): PlatformEmbed {
  const input = value as PlatformEmbed;
  if (!input || typeof input !== "object") throw new Error("Provide an embed draft.");
  const text = (value: unknown, max: number) => typeof value === "string" ? value.trim().slice(0, max) : "";
  const link = (value: unknown) => {
    const result = text(value, 2048);
    if (result && !/^https:\/\//i.test(result)) throw new Error("Embed links must use HTTPS.");
    if (result) new URL(result);
    return result;
  };
  const embed: PlatformEmbed = {
    title: text(input.title, 256), description: text(input.description, 4096), url: link(input.url),
    color: /^#[0-9a-f]{6}$/i.test(input.color) ? input.color : "#18181B",
    author: { name: text(input.author?.name, 256), url: link(input.author?.url), iconUrl: link(input.author?.iconUrl) },
    thumbnailUrl: link(input.thumbnailUrl), imageUrl: link(input.imageUrl),
    footer: { text: text(input.footer?.text, 2048), iconUrl: link(input.footer?.iconUrl) },
    fields: Array.isArray(input.fields) ? input.fields.slice(0, 25).map(field => ({ name: text(field.name, 256), value: text(field.value, 1024), inline: field.inline === true })) : [],
    timestamp: input.timestamp === true, buttonLabel: text(input.buttonLabel, 80) || "Add to My Server",
  };
  if (!embed.title && !embed.description) throw new Error("Provide an embed title or description.");
  if (embed.fields.some(field => !field.name || !field.value)) throw new Error("Every field needs a name and value.");
  const length = embed.title.length + embed.description.length + embed.author.name.length + embed.footer.text.length + embed.fields.reduce((sum, field) => sum + field.name.length + field.value.length, 0);
  if (length > 6000) throw new Error("Embed text must total at most 6,000 characters.");
  return embed;
}

// Invoked only after the shared administrator and mutation-origin checks.
export async function handlePlatformServer(request: Request, env: Environment, url: URL): Promise<Response> {
  const db = getD1Database(env);
  if (!db) return Response.json({ error: "Configuration storage is unavailable." }, { status: 503 });
  try {
    const config = await readPlatformServer(env);
    const discord = async (path: string, method = "GET", body?: unknown): Promise<any> => {
      if (!env.DISCORD_BOT_TOKEN) throw new Error("The bot token is not configured.");
      const response = await fetchDiscordWithRetry(`https://discord.com/api/v10${path}`, {
        method, headers: { Authorization: `Bot ${env.DISCORD_BOT_TOKEN}`, "Content-Type": "application/json" },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      if (!response.ok) throw new Error(`Discord rejected the request (${response.status}).`);
      return response.json();
    };
    const validId = (id: unknown): id is string => typeof id === "string" && /^\d{17,20}$/.test(id);
    const verify = async (guildId: string | null, channelId: string | null) => {
      if (!validId(guildId) || !validId(channelId)) throw new Error("Choose a server and channel.");
      const channel = await discord(`/channels/${channelId}`);
      if (channel.guild_id !== guildId || ![0, 5].includes(channel.type)) throw new Error("Choose a text channel in the selected server.");
    };
    const invite = async (draft: PlatformServerConfig) => {
      await verify(draft.guildId, draft.channelId);
      const result = await discord(`/channels/${draft.channelId}/invites`, "POST", { max_age: 0, max_uses: 0, unique: false });
      if (!/^[\w-]+$/.test(result.code) || result.guild?.id !== draft.guildId || result.channel?.id !== draft.channelId) throw new Error("Discord returned an invalid invite destination.");
      draft.joinUrl = `https://discord.gg/${result.code}`;
    };
    if (request.method === "GET" && url.pathname.endsWith("/channels")) {
      const guildId = url.searchParams.get("guildId");
      if (!validId(guildId)) throw new Error("Choose a valid server.");
      const channels = await discord(`/guilds/${guildId}/channels`);
      return Response.json({ channels: channels.filter((channel: any) => [0, 5].includes(channel.type)).map((channel: any) => ({ id: channel.id, name: channel.name })) });
    }
    if (request.method === "GET" && url.pathname === "/api/admin/platform-server") return Response.json(config);
    if (request.method === "PUT" && url.pathname === "/api/admin/platform-server") {
      const body = await request.json() as PlatformServerConfig;
      const draft = { ...config, guildId: body.guildId, channelId: body.channelId, embed: cleanEmbed(body.embed) };
      await verify(draft.guildId, draft.channelId);
      if (draft.guildId !== config.guildId || draft.channelId !== config.channelId) {
        draft.messageId = null;
        draft.joinUrl = null;
      }
      if (!draft.joinUrl) await invite(draft);
      await setMonitorStateValue(db, KEY, draft);
      return Response.json(draft);
    }
    if (request.method === "POST" && url.pathname.endsWith("/invite")) {
      await invite(config);
      await setMonitorStateValue(db, KEY, config);
      return Response.json(config);
    }
    if (request.method === "POST" && url.pathname.endsWith("/publish")) {
      await verify(config.guildId, config.channelId);
      const e = cleanEmbed(config.embed);
      const embed = {
        title: e.title || undefined, description: e.description || undefined, url: e.url || undefined,
        color: parseInt(e.color.slice(1), 16), fields: e.fields,
        author: e.author.name ? { name: e.author.name, url: e.author.url || undefined, icon_url: e.author.iconUrl || undefined } : undefined,
        footer: e.footer.text ? { text: e.footer.text, icon_url: e.footer.iconUrl || undefined } : undefined,
        thumbnail: e.thumbnailUrl ? { url: e.thumbnailUrl } : undefined,
        image: e.imageUrl ? { url: e.imageUrl } : undefined,
        timestamp: e.timestamp ? new Date().toISOString() : undefined,
      };
      const message = await discord(`/channels/${config.channelId}/messages${config.messageId ? `/${config.messageId}` : ""}`, config.messageId ? "PATCH" : "POST", {
        embeds: [embed], allowed_mentions: { parse: [] },
        components: [{ type: 1, components: [{ type: 2, style: 5, label: e.buttonLabel, url: buildGuildInstallUrl(env.DISCORD_APPLICATION_ID || env.DISCORD_CLIENT_ID) }] }],
      });
      if (!validId(message.id) || message.channel_id !== config.channelId) throw new Error("Discord returned an unexpected message.");
      config.messageId = message.id;
      await setMonitorStateValue(db, KEY, config);
      return Response.json(config);
    }
    return Response.json({ error: "Not found" }, { status: 404 });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "The operation failed." }, { status: 400 });
  }
}

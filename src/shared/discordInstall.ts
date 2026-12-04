export const GUILD_INSTALL_PERMISSIONS = {
  "View Channels": 1n << 10n,
  "Send Messages": 1n << 11n,
  "Manage Messages": 1n << 13n,
  "Embed Links": 1n << 14n,
  "Attach Files": 1n << 15n,
  "Read Message History": 1n << 16n,
  "Mention Everyone": 1n << 17n,
  "Use External Emojis": 1n << 18n,
  "Manage Roles": 1n << 28n,
  "Manage Events": 1n << 33n,
  "Send Messages in Threads": 1n << 38n,
  "Create Events": 1n << 44n,
  "Pin Messages": 1n << 51n,
} as const;

export const BOT_PERMISSIONS = Object.values(GUILD_INSTALL_PERMISSIONS)
  .reduce((mask, permission) => mask | permission, 0n).toString();

export function buildGuildInstallUrl(appId = "1571958001928245378", guildId?: string): string {
  const params = new URLSearchParams({
    client_id: appId,
    permissions: BOT_PERMISSIONS,
    integration_type: "0",
    scope: "bot applications.commands",
  });
  if (guildId) params.set("guild_id", guildId);
  return `https://discord.com/oauth2/authorize?${params}`;
}

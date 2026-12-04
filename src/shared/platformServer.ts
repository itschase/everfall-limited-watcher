export interface PlatformEmbed {
  title: string;
  description: string;
  url: string;
  color: string;
  author: { name: string; url: string; iconUrl: string };
  thumbnailUrl: string;
  imageUrl: string;
  footer: { text: string; iconUrl: string };
  fields: { name: string; value: string; inline: boolean }[];
  timestamp: boolean;
  buttonLabel: string;
}

export interface PlatformServerConfig {
  guildId: string | null;
  channelId: string | null;
  joinUrl: string | null;
  messageId: string | null;
  inviteError?: string | null;
  embed: PlatformEmbed;
}

export const DEFAULT_PLATFORM_EMBED: PlatformEmbed = {
  title: "Everfall Limited Watcher",
  description: "Follow new limited vehicle releases and live stock updates here, or add Everfall Limited Watcher to your own Discord server.",
  url: "",
  color: "#18181B",
  author: { name: "", url: "", iconUrl: "" },
  thumbnailUrl: "",
  imageUrl: "",
  footer: { text: "", iconUrl: "" },
  fields: [],
  timestamp: false,
  buttonLabel: "Add to My Server",
};

export function normalizeCommunityInvite(value: unknown): string {
  if (typeof value !== "string") return "";
  const raw = value.trim();
  // Only Discord community invites; installation OAuth URLs never qualify.
  return /^https:\/\/(?:discord\.gg\/|(?:www\.)?discord(?:app)?\.com\/invite\/)[a-z0-9_-]{2,64}\/?$/i.test(raw)
    ? raw : "";
}

export function homeCommunityInviteOverride(home: { communityCtaUrl?: string; primaryCtaUrl?: string }): string {
  // Existing revisions used the old primary field for some community links.
  // An explicit blank in the new field selects the generated fallback instead.
  return normalizeCommunityInvite(home.communityCtaUrl ?? home.primaryCtaUrl);
}

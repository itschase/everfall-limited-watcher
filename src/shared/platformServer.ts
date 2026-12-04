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
  if (!/^https:\/\//i.test(raw) || /[\s\\]/.test(raw)) return "";
  try {
    const parsed = new URL(raw);
    return parsed.protocol === "https:" && parsed.hostname && !parsed.username && !parsed.password ? raw : "";
  } catch {
    return "";
  }
}

export function homeCommunityInviteOverride(home: { communityCtaUrl?: string; primaryCtaUrl?: string }): string {
  // Existing revisions used the old primary field for some community links.
  // An explicit blank in the new field selects the generated fallback instead.
  if (home.communityCtaUrl !== undefined) return normalizeCommunityInvite(home.communityCtaUrl);
  // Only treat the legacy generic CTA as a community invite when recognizable
  // as one. The explicit community field itself allows any HTTPS hostname.
  const legacy = normalizeCommunityInvite(home.primaryCtaUrl);
  return /^https:\/\/(?:discord\.gg\/|(?:www\.)?discord(?:app)?\.com\/invite\/|dsc\.gg\/)[a-z0-9_-]{2,64}\/?$/i.test(legacy) ? legacy : "";
}

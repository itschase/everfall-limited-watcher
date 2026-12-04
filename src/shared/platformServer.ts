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

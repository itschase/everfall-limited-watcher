import { useContext } from "react";
import { WebsitePreviewContext } from "./WebsiteBoundary";
import { useSiteContent } from "@/lib/useSiteContent";
import { visibleWebsiteLinks } from "../../../shared/website";
import { SiteIcon } from "@/components/common/SiteIcon";
import { useNavigate } from "@tanstack/react-router";
import {
  ChevronDown,
  FileText,
  History,
  LayoutDashboard,
  LogOut,
  Shield,
} from "lucide-react";
import { SessionUser } from "@/lib/api";
import { cn } from "@/lib/utils";
import { DiscordPrimaryGuildTag, DiscordProfileAvatar } from "./DiscordProfileVisuals";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export function UserAccountMenu({
  user,
  compactOnMobile = false,
  onLogout,
}: {
  user: SessionUser;
  compactOnMobile?: boolean;
  onLogout: () => Promise<void> | void;
}) {
  const navigate = useNavigate();
  const site = useSiteContent();
  const preview = useContext(WebsitePreviewContext);
  const items = visibleWebsiteLinks(site.navigation, "account", user);
  const displayName = user.profile?.globalName || user.username;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={compactOnMobile ? `Account menu for ${displayName}` : undefined}
          className={cn("relative isolate flex cursor-pointer items-center gap-2 overflow-hidden rounded-lg border-0 bg-zinc-950 px-2 py-1.5 text-sm font-medium text-white transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-500 sm:px-2.5", compactOnMobile && "max-sm:size-11 max-sm:justify-center max-sm:px-0")}
        >
          {site.appearance.showAccountBanner && user.profile?.bannerUrl ? (
            <img
              src={user.profile.bannerUrl}
              alt=""
              aria-hidden="true"
              className="absolute inset-0 h-full w-full scale-110 object-cover blur-[5px] brightness-[0.4]"
            />
          ) : (
            <span
              aria-hidden="true"
              className="absolute inset-0"
              style={{ backgroundColor: user.profile?.accentColor || "#18181b" }}
            />
          )}
          <span aria-hidden="true" className="absolute inset-0 bg-zinc-950/45" />
          <span className="relative z-10 inline-flex items-center gap-2">
            <DiscordProfileAvatar
              avatarUrl={user.avatarUrl}
              decorationUrl={user.profile?.avatarDecorationUrl}
              alt={displayName}
              className="h-7 w-7"
            />
            <span className={cn("max-w-[96px] truncate text-xs font-semibold sm:max-w-[120px]", !site.appearance.showAccountName && "sr-only", compactOnMobile && "max-sm:sr-only")}>
              {displayName}
            </span>
            <ChevronDown className={cn("h-3.5 w-3.5 shrink-0 text-zinc-300",compactOnMobile && "max-sm:hidden")} />
          </span>
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        className="w-[min(20rem,calc(100vw-1.5rem))] max-h-[calc(100dvh-1.5rem)] overflow-y-auto overscroll-contain border-0"
      >
        <div className="relative -mx-1.5 -mt-1.5 mb-1 overflow-hidden rounded-t-lg">
          <div
            className={cn(
              "relative h-20 overflow-hidden",
              user.profile?.accentColor
                ? "bg-zinc-900"
                : "bg-gradient-to-br from-zinc-700/70 via-zinc-900 to-zinc-950"
            )}
            style={
              user.profile?.accentColor
                ? { backgroundColor: user.profile.accentColor }
                : undefined
            }
          >
            {site.appearance.showAccountBanner && user.profile?.bannerUrl && (
              <img
                src={user.profile.bannerUrl}
                alt=""
                className="absolute inset-0 h-full w-full object-cover"
              />
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-zinc-950/90 via-zinc-950/15 to-transparent" />
          </div>
          <div className="relative -mt-8 flex items-end gap-3 px-3 pb-2">
            <DiscordProfileAvatar
              avatarUrl={user.avatarUrl}
              decorationUrl={user.profile?.avatarDecorationUrl}
              alt={displayName}
              className="h-16 w-16 rounded-full bg-popover"
            />
            <div className="mb-1 min-w-0">
              <p className="truncate text-sm font-semibold text-white">{displayName}</p>
              <p className="truncate font-mono text-[11px] text-zinc-400">@{user.username}</p>
            </div>
          </div>
          {site.appearance.showAccountTag && user.profile?.primaryGuild?.tag && (
            <div className="flex px-3 pb-2">
              <DiscordPrimaryGuildTag primaryGuild={user.profile?.primaryGuild} />
            </div>
          )}
        </div>
        {items.map((item, index) => <div key={item.id}>
          {index > 0 && items[index - 1].group !== item.group && <DropdownMenuSeparator />}
          <DropdownMenuItem onSelect={() => { if (preview) return; if (item.action === "logout") void onLogout(); else if (item.url.startsWith("/")) void navigate({ to: item.url as any }); else if (item.url) window.location.assign(item.url); }}>
            <SiteIcon name={item.icon} className="h-4 w-4" />{item.label}
          </DropdownMenuItem>
        </div>)}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

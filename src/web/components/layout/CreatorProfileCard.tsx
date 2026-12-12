import { useEffect, useId, useRef, useState } from "react";
import { X } from "lucide-react";
import { CreatorProfile } from "@/lib/api";
import { cn } from "@/lib/utils";
import { BotCreatorBadge } from "./BotCreatorBadge";
import {
  DiscordPrimaryGuildTag,
  DiscordProfileAvatar,
} from "./DiscordProfileVisuals";

export function CreatorProfileCard({
  creator,
  className,
}: {
  creator: CreatorProfile;
  className?: string;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const popupId = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const timeoutRef = useRef<NodeJS.Timeout | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const handleMouseEnter = () => {
    if (!window.matchMedia("(hover: hover)").matches) return;
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
    setIsOpen(true);
  };

  const handleMouseLeave = () => {
    if (!window.matchMedia("(hover: hover)").matches) return;
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    timeoutRef.current = setTimeout(() => {
      setIsOpen(false);
    }, 200);
  };

  const handleTriggerClick = () => {
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    if (window.matchMedia("(hover: hover)").matches) {
      setIsOpen(true);
    } else {
      setIsOpen((prev) => !prev);
    }
  };

  useEffect(() => {
    return () => {
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
    };
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const handleOutsidePointer = (event: PointerEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) setIsOpen(false);
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        if (containerRef.current?.contains(document.activeElement)) triggerRef.current?.focus();
        setIsOpen(false);
      }
    };
    document.addEventListener("pointerdown", handleOutsidePointer);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handleOutsidePointer);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen]);

  const profileUrl =
    creator.profileUrl || (creator.id ? `https://discord.com/users/${creator.id}` : undefined);
  const displayName = creator.profile?.globalName || creator.username;
  const bannerUrl = creator.profile?.bannerUrl;
  const accentColor = creator.profile?.accentColor || "#18181b";

  return (
    <div
      ref={containerRef}
      className={cn("relative w-fit", className)}
    >
      <div className="flex w-fit items-center gap-2 text-xs text-muted-foreground">
        <span>Managed by</span>
        <button
          type="button"
          ref={triggerRef}
          aria-expanded={isOpen}
          aria-controls={isOpen ? popupId : undefined}
          aria-haspopup="dialog"
          onMouseEnter={handleMouseEnter}
          onMouseLeave={handleMouseLeave}
          onClick={handleTriggerClick}
          className="group inline-flex cursor-pointer items-center gap-2 rounded-md border-0 bg-transparent px-1 py-1 text-sm font-semibold text-zinc-200 transition hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-500 sm:text-base"
        >
          <DiscordProfileAvatar
            avatarUrl={creator.avatarUrl}
            decorationUrl={creator.profile?.avatarDecorationUrl}
            alt={displayName}
            className="h-7 w-7 transition group-hover:scale-110"
            borderless
          />
          <span className="max-w-[calc(100vw-7rem)] truncate group-hover:text-zinc-100 sm:max-w-none">
            {displayName}
          </span>
        </button>
      </div>

      {isOpen && (
        <div
          id={popupId}
          role="dialog"
          onMouseEnter={handleMouseEnter}
          onMouseLeave={handleMouseLeave}
          aria-label={`${displayName}'s Discord Profile`}
          className="fixed inset-x-3 bottom-3 top-auto z-50 mx-auto max-h-[calc(100dvh-1.5rem)] w-auto max-w-sm overflow-y-auto overscroll-contain rounded-2xl border border-zinc-700/90 bg-zinc-950 text-left shadow-[0_16px_48px_rgba(0,0,0,0.9)] animate-in fade-in-0 zoom-in-95 duration-150 sm:absolute sm:inset-x-auto sm:bottom-full sm:right-0 sm:top-auto sm:mb-4 sm:max-h-[calc(100dvh-2rem)] sm:w-[min(24rem,calc(100vw-2rem))]"
        >
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-0 overflow-hidden">
            <div
              className="absolute inset-0"
              style={{ backgroundColor: accentColor }}
            />
            {bannerUrl && (
              <img
                src={bannerUrl}
                alt=""
                className="absolute inset-0 h-full w-full scale-105 object-cover object-center blur-[8px] brightness-[0.38] saturate-75"
              />
            )}
            <div className="absolute inset-0 bg-zinc-950/25" />
            <div className="absolute inset-0 bg-gradient-to-b from-zinc-950/15 via-zinc-950/35 to-zinc-950/65" />
          </div>

          <div className="relative z-10">
            <div className="relative h-40 overflow-hidden px-4 pt-4 sm:px-5">
              <div aria-hidden="true" className="absolute inset-0 overflow-hidden">
                <div className="absolute inset-0" style={{ backgroundColor: accentColor }} />
                {bannerUrl && (
                  <img
                    src={bannerUrl}
                    alt=""
                    className="absolute inset-0 h-full w-full object-cover object-center brightness-[0.86] saturate-90"
                  />
                )}
                <div className="absolute inset-0 bg-gradient-to-b from-zinc-950/20 via-transparent to-zinc-950/55" />
              </div>
              <button
                type="button"
                aria-label="Close Discord profile"
                onClick={() => { setIsOpen(false); triggerRef.current?.focus(); }}
                className="absolute left-4 top-4 z-10 inline-flex h-7 w-7 items-center justify-center rounded-full border border-white/10 bg-black/50 text-zinc-200 backdrop-blur transition hover:bg-black/70 sm:left-5"
              >
                <X className="h-3.5 w-3.5" />
              </button>
              <span className="absolute right-4 top-4 z-10 rounded-full border border-white/10 bg-black/50 px-2.5 py-1 text-[10px] font-semibold tracking-wide text-zinc-200 backdrop-blur sm:right-5">
                Discord Profile
              </span>
            </div>
            <div className="relative px-4 sm:px-5">
              <DiscordProfileAvatar
                avatarUrl={creator.avatarUrl}
                decorationUrl={creator.profile?.avatarDecorationUrl}
                alt={displayName}
                className="-mt-12 h-20 w-20 rounded-full bg-zinc-950 sm:h-24 sm:w-24"
                borderless
              />
            </div>

            <div className="px-4 pb-4 pt-2 sm:px-5 sm:pb-5">
              <div className="flex flex-col gap-0.5 sm:flex-row sm:flex-wrap sm:items-baseline sm:justify-between sm:gap-x-3">
                <h4 className="min-w-0 truncate text-base font-bold tracking-tight text-white sm:text-lg">
                  {displayName}
                </h4>
                <span className="font-mono text-[11px] text-zinc-400 sm:text-xs">
                  @{creator.username}
                </span>
              </div>

              <div className="mt-2 flex flex-wrap items-center gap-2">
                <BotCreatorBadge />
                <DiscordPrimaryGuildTag primaryGuild={creator.profile?.primaryGuild} />
              </div>

              <div className="my-3 border-t border-white/10 sm:my-4" />

              <div className="space-y-1.5">
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                    About
                  </span>
                  <p className="mt-0.5 text-xs leading-relaxed text-zinc-300">
                    Creator of Everfall Limited Watcher and its platform.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <a
                    href="https://github.com/itschase/"
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="Open itschase's GitHub profile"
                    className="text-[10pt] text-zinc-100 underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-500"
                  >
                    <span className="truncate">GitHub</span>
                  </a>
                  {profileUrl && (
                    <a
                      href={profileUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label="Open the creator's Discord profile"
                      className="text-[10pt] text-zinc-100 underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-500"
                    >
                      <span className="truncate">Discord</span>
                    </a>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

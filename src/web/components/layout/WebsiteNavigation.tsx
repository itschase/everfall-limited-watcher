import { Link } from "@tanstack/react-router";
import { SiteIcon } from "@/components/common/SiteIcon";
import {
  visibleWebsiteLinks,
  type WebsiteLink,
  type NavPlacement,
} from "../../../shared/website";
import { cn } from "@/lib/utils";
import { useContext } from "react";
import { WebsitePreviewContext } from "./WebsiteBoundary";

export function WebsiteNavigation({
  links,
  placement,
  user,
  className,
  pills,
  onNavigate,
}: {
  links: WebsiteLink[];
  placement: NavPlacement;
  user?: { isAdmin?: boolean } | null;
  className?: string;
  pills?: boolean;
  onNavigate?: () => void;
}) {
  const preview = useContext(WebsitePreviewContext);
  return (
    <nav
      aria-label={
        placement === "header"
          ? "Primary"
          : placement === "footer"
            ? "Footer"
            : "Workspace"
      }
      className={className}
    >
      {visibleWebsiteLinks(links, placement, user)
        .filter((item) => !item.action && item.url)
        .map((item) => {
          const classes = cn(
            "inline-flex min-h-10 items-center gap-2 rounded-md px-3 py-2 text-sm text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
            placement !== "footer" && "[&.active]:bg-secondary [&.active]:text-foreground",
            placement === "header" && "max-sm:size-11 max-sm:shrink-0 max-sm:justify-center max-sm:px-0",
            placement === "footer" && "min-h-7 px-0 py-1 text-[10pt] hover:bg-transparent hover:underline",
            pills && "border border-border",
          );
          const content = (
            <>
              {placement !== "footer" && <SiteIcon name={item.icon} className="h-4 w-4 shrink-0" />}
              {placement === "header" && item.icon === "none" && <SiteIcon name="file-text" className="size-4 shrink-0 sm:hidden" />}
              <span className={cn("min-w-0 break-words", placement === "header" && "max-sm:sr-only")}>{item.label}</span>
            </>
          );
          return item.url.startsWith("/") ? (
            <Link
              key={item.id}
              to={item.url as any}
              activeOptions={{ exact: true }}
              className={classes}
              onClick={event => { if (preview) event.preventDefault(); else onNavigate?.(); }}
            >
              {content}
            </Link>
          ) : (
            <a
              key={item.id}
              href={item.url}
              rel="noopener noreferrer"
              className={classes}
              onClick={event => { if (preview) event.preventDefault(); else onNavigate?.(); }}
            >
              {content}
            </a>
          );
        })}
    </nav>
  );
}

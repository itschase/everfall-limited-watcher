import { type ReactNode, useContext } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { useSiteContent } from "@/lib/useSiteContent";
import {
  useAuthActions,
  useSession,
  useSessionSync,
} from "@/features/auth/useAuthActions";
import { Button } from "@/components/ui/button";
import { UserAccountMenu } from "./UserAccountMenu";
import { CreatorProfileCard } from "./CreatorProfileCard";
import { WebsiteNavigation } from "./WebsiteNavigation";
import { WebsitePreviewContext } from "./WebsiteBoundary";

export function PublicLayout({ children }: { children: ReactNode }) {
  const site = useSiteContent();
  const preview = useContext(WebsitePreviewContext);
  useSessionSync();
  const navigate = useNavigate();
  const { data: session, isLoading } = useSession();
  const { startLogin, logout, isLoggingIn } = useAuthActions((dest) => {
    if (dest) void navigate({ to: dest as any });
  });
  const user = session?.user;
  const profile = session?.creatorProfile;
  const creator =
    profile && user?.id === profile.id
      ? {
          ...profile,
          username: user.username || profile.username,
          avatarUrl: user.avatarUrl || profile.avatarUrl,
          profile: user.profile ?? profile.profile,
        }
      : profile;
  return (
    <div className="public-shell relative flex min-h-screen w-full max-w-full flex-col overflow-x-clip bg-background text-foreground">
      <a href="#public-content" className="skip-link">
        Skip to content
      </a>
      <header
        className={`${site.appearance.header === "sticky" ? "sticky top-0" : "relative"} z-40 w-full border-b border-border bg-background`}
      >
        <div className="mx-auto flex min-h-16 max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8">
          <Link
            to="/"
            aria-label="Everfall Limited Watcher homepage"
            className="flex min-w-0 items-center gap-3 text-sm font-bold"
          >
            <img src="/icon.webp" alt="" className="h-8 w-8 shrink-0" />
            <span>Everfall Limited Watcher</span>
          </Link>
          <div className="flex w-full min-w-0 flex-wrap items-center justify-start gap-1 sm:ml-auto sm:w-auto sm:justify-end sm:gap-2">
            <WebsiteNavigation
              links={site.navigation}
              placement="header"
              user={user}
              pills={site.appearance.navigation === "pills"}
              className="flex min-w-0 flex-wrap items-center justify-start gap-1 sm:justify-end"
            />
            {isLoading ? (
              <span className="text-xs text-muted-foreground">
                Loading account…
              </span>
            ) : user ? (
              <UserAccountMenu
                user={user}
                onLogout={preview ? () => {} : logout}
              />
            ) : (
              <Button
                size="sm"
                disabled={isLoggingIn || Boolean(preview)}
                onClick={() => void startLogin()}
              >
                {isLoggingIn ? "Connecting…" : "Sign in with Discord"}
              </Button>
            )}
          </div>
        </div>
      </header>
      <main
        id="public-content"
        tabIndex={-1}
        className="w-full min-w-0 flex-1 outline-none"
      >
        {children}
      </main>
      <footer className="w-full min-w-0 border-t border-border bg-background">
        <div className="mx-auto grid max-w-7xl items-start gap-4 px-4 py-6 sm:grid-cols-[minmax(0,1fr)_auto] sm:px-6 lg:px-8">
          <div className="min-w-0 space-y-2">
          <div className="text-sm font-semibold">Everfall Limited Watcher</div>
          {site.footerText && (
            <p className="max-w-prose text-xs text-muted-foreground">
              {site.footerText}
            </p>
          )}
          <WebsiteNavigation
            links={site.navigation}
            placement="footer"
            user={user}
            className="flex flex-wrap items-center gap-x-4 gap-y-1"
          />
          </div>
          {site.showCreatorFooter && creator && (
            <CreatorProfileCard creator={creator} className="justify-self-start sm:justify-self-end" />
          )}
        </div>
      </footer>
    </div>
  );
}

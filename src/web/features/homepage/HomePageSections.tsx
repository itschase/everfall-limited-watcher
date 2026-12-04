import { homeCommunityInviteOverride, normalizeCommunityInvite } from "../../../shared/platformServer";
import { buildGuildInstallUrl } from "../../../shared/discordInstall";

import { LiveStatusDot } from "@/components/common/LiveStatusDot";
import { fillWebsiteValues } from "../../../shared/website";
import { DEFAULT_SITE_CONTENT, type SiteContentConfig } from "../../../shared/siteContent";
import { MonitoringDisplay, websiteTime } from "@/components/common/MonitoringDisplay";
import { orderedPageSections } from "../../../shared/pageSections";
import { PublicExtraSections } from "@/components/common/PublicExtraSections";
import { useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  Activity,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Clock,
  History,
  Loader2,
  Plus,
} from "lucide-react";
import type {
  BotStatus,
  HeroConfig,
  HomePageContentConfig,
  HomeSectionKey,
  ListingItem,
  MonitorHealth,
} from "@/lib/api";
import {
  formatScheduledCadence,
  SCHEDULED_CRON_INTERVAL_MS,
} from "../../../shared/appConfig";
import { formatStoreCheckEastern } from "../../../shared/storeMonitoring";
import {
  DEFAULT_HOME_SECTION_ORDER,
  DEFAULT_SITE_PAGES_CONFIG,
} from "../../../shared/presentation";
import { cn, formatLocalTime } from "@/lib/utils";
import { AnimatedHero, HeroBackdrop } from "@/components/hero/AnimatedHero";
import { SlashCommandsSection } from "@/components/discord/SlashCommandsSection";
import { VehicleCard } from "@/components/listings/VehicleCard";
import { SavedArchiveNotice } from "@/components/listings/SavedArchiveNotice";
import { SiteIcon } from "@/components/common/SiteIcon";
import {
  getHeaderAlignmentClasses,
  getSpacingClasses,
  getSurfaceCardClass,
} from "@/components/common/pageLayoutPresets";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";

function BotHealthBadge({ status, online, offline }: { status: BotStatus; online: string; offline: string }) {
  if (status === "offline") {
    return (
      <span className="inline-flex items-center gap-2 rounded-full border border-red-500/35 bg-red-950/60 px-3 py-1 text-xs font-medium text-red-300 backdrop-blur-sm">
        <span className="h-2 w-2 rounded-full bg-red-400" />
        {offline}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-2 rounded-full border border-emerald-500/35 bg-emerald-950/60 px-3 py-1 text-xs font-semibold text-emerald-300 backdrop-blur-sm shadow-[0_0_12px_rgba(16,185,129,0.25)]">
      <LiveStatusDot />
      {online}
    </span>
  );
}

export function HomePageSections({
  homePageCopy,
  siteContent = DEFAULT_SITE_CONTENT,
  heroConfig,
  communityJoinUrl,
  listings = [],
  isLoading = false,
  isFetching = false,
  listingsFailed = false,
  onRetryListings,
  archiveFallback = false,
  archiveSavedAt,
  isStatusFetching = false,
  hasListingsData = true,
  hasMoreArchive = false,
  botStatus = "online",
  monitorHealth = { state: "monitoring_pending", label: "Awaiting first check" },
  historyPending = false,
  scheduledIntervalMs = SCHEDULED_CRON_INTERVAL_MS,
  lastCheckedAt = null,
  lastVerifiedSuccessAt = null,
  botInstallUrl = buildGuildInstallUrl(),
  isAuthenticated = false,
  isAdmin = false,
  isLoggingIn = false,
  onStartLogin,
  onInspectListing,
  previewMode = false,
  previewHeroSelection,
  previewReplayNonce = 0,
}: {
  homePageCopy: HomePageContentConfig;
  siteContent?: SiteContentConfig;
  heroConfig?: HeroConfig;
  communityJoinUrl?: string | null;
  listings?: ListingItem[];
  isLoading?: boolean;
  isFetching?: boolean;
  listingsFailed?: boolean;
  onRetryListings?: () => void;
  archiveFallback?: boolean;
  archiveSavedAt?: number;
  isStatusFetching?: boolean;
  hasListingsData?: boolean;
  hasMoreArchive?: boolean;
  botStatus?: BotStatus;
  monitorHealth?: MonitorHealth;
  historyPending?: boolean;
  scheduledIntervalMs?: number;
  lastCheckedAt?: number | null;
  lastVerifiedSuccessAt?: number | null;
  botInstallUrl?: string;
  isAuthenticated?: boolean;
  isAdmin?: boolean;
  isLoggingIn?: boolean;
  onStartLogin?: (targetAfter: string) => void;
  onInspectListing?: (listing: ListingItem) => void;
  previewMode?: boolean;
  previewHeroSelection?: number;
  previewReplayNonce?: number;
}) {
  const site = siteContent;
  const joinUrl = homeCommunityInviteOverride(homePageCopy) || normalizeCommunityInvite(communityJoinUrl);
  const carouselRef = useRef<HTMLDivElement | null>(null);
  const [desktopVisibleCount, setDesktopVisibleCount] = useState(3);
  const [statusFilter, setStatusFilter] = useState<"all" | "in_stock" | "sold_out">("all");

  const spacing = getSpacingClasses(homePageCopy.spacingPreset);
  const alignment = getHeaderAlignmentClasses(homePageCopy.sectionAlignment);
  const surfaceCls = getSurfaceCardClass(homePageCopy.surfaceStyle);

  const displayedFilter = archiveFallback && statusFilter === "in_stock" ? "all" : statusFilter;
  const filteredListings = listings.filter((car) => {
    if (displayedFilter === "in_stock") return car.isAvailable;
    if (displayedFilter === "sold_out") return !car.isAvailable;
    return true;
  });
  const inStockCount = listings.filter((c) => c.isAvailable).length;
  const soldOutCount = listings.filter((c) => !c.isAvailable).length;
  const displayValues = { site_title: "Everfall Limited Watcher", check_interval: `${Math.round(scheduledIntervalMs / 60_000)} minutes`, last_checked_at: websiteTime(lastCheckedAt, site.monitoring), last_verified_at: websiteTime(lastVerifiedSuccessAt, site.monitoring), total_count: listings.length, in_stock_count: archiveFallback ? null : inStockCount, sold_out_count: soldOutCount };
  const copy = Object.fromEntries(Object.entries(site.monitoring.copy).map(([key, value]) => [key, fillWebsiteValues(value, displayValues)])) as typeof site.monitoring.copy;
  const desktopListings = filteredListings.slice(0, Math.min(desktopVisibleCount, 10));

  const featureCards = (
    homePageCopy.featureCards ?? DEFAULT_SITE_PAGES_CONFIG.home.featureCards ?? []
  ).filter((f) => f.enabled !== false);

  const showHero = homePageCopy.showHero !== false;
  const showTelemetry = homePageCopy.showTelemetry !== false;
  const showListings = homePageCopy.showListingsSection !== false;
  const showFeatures = homePageCopy.showFeaturesSection !== false;
  const showSlashCommands = homePageCopy.showSlashCommands !== false;
  const monitoringOnline = monitorHealth.state === "verification_successful";
  const monitoringUnavailable = monitorHealth.state === "data_stale" || monitorHealth.state === "verification_blocked";

  const builtinOrder: HomeSectionKey[] =
    homePageCopy.sectionOrder && homePageCopy.sectionOrder.length > 0
      ? homePageCopy.sectionOrder
      : DEFAULT_HOME_SECTION_ORDER;

  const scrollCarousel = (direction: "left" | "right") => {
    if (!carouselRef.current) return;
    carouselRef.current.scrollBy({
      left: direction === "left" ? -320 : 320,
      behavior: "smooth",
    });
  };

  const order = orderedPageSections(builtinOrder, homePageCopy.extraSections);
  const renderTelemetryGrid = (withTopBorder: boolean) => <div className={cn("mx-auto w-full max-w-xl", withTopBorder && "mt-10 border-t border-border pt-6")}><MonitoringDisplay settings={site.monitoring} state={isStatusFetching && !lastCheckedAt ? "loading" : monitorHealth.state} intervalMs={scheduledIntervalMs} lastCheckedAt={lastCheckedAt} lastSuccessAt={lastVerifiedSuccessAt} pending={historyPending} refreshing={isStatusFetching} showScheduled={homePageCopy.showScheduledCheck !== false} scheduledLabel={homePageCopy.scheduledCheckLabel ?? "Scheduled Store Check"} /></div>;

  // Pair hero + telemetry seamlessly when telemetry immediately follows hero in sectionOrder
  const heroIdx = order.indexOf("hero");
  const telemetryIdx = order.indexOf("telemetry");
  const combineHeroAndTelemetry = showHero && showTelemetry && telemetryIdx === heroIdx + 1;

  return (
    <>
      {order.map((sectionKey) => {
        if (sectionKey.startsWith("extra:")) return <PublicExtraSections key={sectionKey} sections={(homePageCopy.extraSections || []).filter(item => `extra:${item.id}` === sectionKey)} previewMode={previewMode} />;
        if (sectionKey === "hero") {
          if (!showHero) return null;
          return (
            <section
              key="hero"
              className="relative w-full overflow-hidden overflow-x-clip border-b border-border bg-background"
            >
              <HeroBackdrop config={heroConfig} />

              <div
                className={cn(
                  "relative mx-auto max-w-4xl px-4 sm:px-6 lg:px-8",
                  spacing.heroPadding,
                  alignment.container
                )}
              >
                {homePageCopy.showHeroBadge !== false && Boolean(homePageCopy.badgeText) && <div
                  className={cn(
                    "mb-4 flex",
                    homePageCopy.sectionAlignment === "left" ? "justify-start" : "justify-center"
                  )}
                >
                  <span className={cn("inline-flex max-w-full items-center gap-2 rounded-full border border-border px-3.5 py-1 text-xs font-medium", homePageCopy.heroBadgeStyle === "solid" ? "bg-zinc-200 text-zinc-950" : homePageCopy.heroBadgeStyle === "outline" ? "bg-transparent text-zinc-300" : "bg-card/80 text-zinc-300")}><SiteIcon name={homePageCopy.heroBadgeIcon || "none"} className="h-3.5 w-3.5 shrink-0" />
                    {homePageCopy.badgeText}
                  </span>
                </div>}

                <AnimatedHero
                  config={heroConfig}
                  previewIndex={previewHeroSelection}
                  replayNonce={previewReplayNonce}
                />

                <div className={cn("mt-8 flex flex-wrap items-center gap-3", alignment.ctaRow)}>
                  {previewMode ? (
                    <>
                      <span className="inline-flex items-center justify-center gap-2 rounded-lg bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground shadow-lg">
                        <Plus className="h-4 w-4" />
                        {homePageCopy.primaryCtaLabel || "Add to Discord"}
                      </span>
                      <span className="inline-flex items-center justify-center gap-2 rounded-lg border border-border bg-secondary px-5 py-3 text-sm font-semibold text-zinc-100">
                        {homePageCopy.featuresCtaLabel}
                        <ArrowRight className="h-4 w-4" />
                      </span>
                    </>
                  ) : (
                    <>
                      <a
                        href={botInstallUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center justify-center gap-2 rounded-lg bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground shadow-lg transition-all duration-150 hover:bg-zinc-200 hover:shadow-white/10"
                      >
                        <Plus className="h-4 w-4" />
                        {homePageCopy.primaryCtaLabel || "Add to Discord"}
                      </a>
                      <Link
                        to={(homePageCopy.secondaryCtaUrl || "/features") as any}
                        className="inline-flex items-center justify-center gap-2 rounded-lg border border-border bg-secondary px-5 py-3 text-sm font-semibold text-zinc-100 transition hover:bg-zinc-800 hover:text-white"
                      >
                        {homePageCopy.featuresCtaLabel}
                        <ArrowRight className="h-4 w-4" />
                      </Link>
                    </>
                  )}
                </div>

                {combineHeroAndTelemetry && renderTelemetryGrid(true)}
              </div>
            </section>
          );
        }

        if (sectionKey === "telemetry") {
          if (!showTelemetry || combineHeroAndTelemetry) return null;
          return (
            <section
              key="telemetry"
              className="w-full overflow-x-clip border-b border-border bg-zinc-950/70"
            >
              <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:px-8">
                {renderTelemetryGrid(false)}
              </div>
            </section>
          );
        }

        if (sectionKey === "community") {
          if (homePageCopy.showCommunity === false || (!joinUrl && !previewMode)) return null;
          const copy = { ...DEFAULT_SITE_PAGES_CONFIG.home.sectionText, ...homePageCopy.sectionText };
          return (
            <section key="community" aria-labelledby="home-community-heading" className="border-b border-border">
              <div className="mx-auto flex max-w-5xl flex-col items-start gap-5 px-4 py-8 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
                <div className="max-w-2xl">
                  <h2 id="home-community-heading" className="text-2xl font-semibold tracking-tight">{copy["community-title"]}</h2>
                  <p className="mt-2 text-sm text-muted-foreground">{copy["community-description"]}</p>
                </div>
                {previewMode ? (
                  <Button disabled>{copy["community-button"]}</Button>
                ) : (
                  <Button asChild>
                    <a href={joinUrl} target="_blank" rel="noopener noreferrer">
                      {copy["community-button"]}<ArrowRight aria-hidden="true" className="h-4 w-4" />
                    </a>
                  </Button>
                )}
              </div>
            </section>
          );
        }

        if (sectionKey === "listings") {
          if (!showListings) return null;
          return (
            <section
              key="listings"
              className={cn("mx-auto w-full min-w-0 max-w-7xl overflow-x-clip px-4 sm:px-6 lg:px-8", spacing.sectionPadding)}
            >
              <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                    {homePageCopy.sectionBadge}
                  </p>
                  <h2 className="mt-1 text-2xl font-bold tracking-tight text-white sm:text-3xl">
                    {homePageCopy.sectionTitle}
                  </h2>
                  <p className="mt-1.5 text-sm text-muted-foreground">
                    {homePageCopy.sectionSubtitle}
                  </p>
                  <div className="mt-3 flex flex-wrap items-center gap-2.5">
                    <span className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-3 py-1 text-xs font-medium text-zinc-300 tabular-nums">
                      {(isFetching || isStatusFetching) && hasListingsData ? (
                        <Loader2 className="h-3 w-3 animate-spin text-zinc-400" />
                      ) : null}
                      {site.monitoring.showLastCheck && (lastCheckedAt ? copy.lastCheck.replace("{last_checked_at}", websiteTime(lastCheckedAt, site.monitoring)) : copy.noCheck)}
                    </span>
                    {!archiveFallback && site.monitoring.showBot && <BotHealthBadge status={botStatus} online={copy.botOnline} offline={copy.botOffline} />}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Tabs
                    value={displayedFilter}
                    onValueChange={(val) => setStatusFilter(val as any)}
                    className="w-full max-w-full sm:w-auto"
                  >
                    <TabsList>
                      <TabsTrigger value="all">{copy.all} ({listings.length})</TabsTrigger>
                      <TabsTrigger value="in_stock" disabled={archiveFallback}>{archiveFallback ? "Live stock unavailable" : `${copy.inStock} (${inStockCount})`}</TabsTrigger>
                      <TabsTrigger value="sold_out">{copy.soldOut} ({soldOutCount})</TabsTrigger>
                    </TabsList>
                  </Tabs>

                  {previewMode ? (
                    <Button variant="outline" size="sm" type="button">
                      <History className="h-4 w-4" />
                      {copy.viewHistory}
                    </Button>
                  ) : isAuthenticated ? (
                    <Button variant="outline" size="sm" asChild>
                      <Link to="/history">
                        <History className="h-4 w-4" />
                        {copy.viewHistory}
                      </Link>
                    </Button>
                  ) : (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => onStartLogin?.("/history")}
                      disabled={isLoggingIn}
                    >
                      <History className="h-4 w-4" />
                      {copy.viewHistory}
                    </Button>
                  )}
                </div>
              </div>

              {archiveFallback && onRetryListings && <SavedArchiveNotice savedAt={archiveSavedAt} fetching={isFetching} onRetry={onRetryListings} />}

              {listingsFailed && !archiveFallback && (
                <Card className="mt-6 flex flex-wrap items-center justify-between gap-3 p-4" role="status">
                  <p className="text-sm text-muted-foreground">
                    {hasListingsData ? "Couldn’t refresh the archive. Showing the last loaded vehicles." : "Couldn’t load vehicles."}
                  </p>
                  <Button variant="outline" size="sm" disabled={isFetching} onClick={onRetryListings}>
                    {isFetching ? "Retrying…" : "Retry"}
                  </Button>
                </Card>
              )}

              {isLoading ? (
                <div className="mt-8 grid gap-6 md:grid-cols-3" aria-busy="true" aria-label="Loading vehicles">
                  {[0, 1, 2].map((skeleton) => (
                    <Skeleton key={skeleton} className="h-[420px] w-full rounded-xl" />
                  ))}
                </div>
              ) : listingsFailed && !hasListingsData ? null : filteredListings.length === 0 ? (
                <Card className={cn("mt-8 p-10 text-center", surfaceCls)}>
                  <p className="text-sm font-semibold text-white">
                    {statusFilter === "all" ? homePageCopy.archiveEmptyTitle : copy.noMatches}
                  </p>
                  <p className="mt-1.5 text-sm text-muted-foreground">
                    {statusFilter === "in_stock"
                      ? copy.noStock
                      : statusFilter === "all"
                        ? homePageCopy.archiveEmptyDescription
                        : copy.noSoldOut}
                  </p>
                </Card>
              ) : (
                <>
                  <div className="mt-8 hidden gap-6 md:grid md:grid-cols-2 lg:grid-cols-3">
                    {desktopListings.map((car) => (
                      <VehicleCard
                        key={car.id}
                        listing={car}
                        isRefreshing={false}
                        onInspect={previewMode ? undefined : onInspectListing}
                        editImagesHref={
                          !previewMode && isAdmin
                            ? `/admin/images?listingId=${encodeURIComponent(car.id)}`
                            : undefined
                        }
                        editMetadataHref={
                          !previewMode && isAdmin
                            ? `/admin/metadata?listingId=${encodeURIComponent(car.id)}`
                            : undefined
                        }
                      />
                    ))}
                  </div>

                  {filteredListings.length > desktopListings.length &&
                    desktopVisibleCount < 10 &&
                    !previewMode && (
                      <div className="mt-8 hidden justify-center md:flex">
                        <Button
                          variant="secondary"
                          onClick={() => setDesktopVisibleCount((c) => Math.min(10, c + 3))}
                        >
                          Load More ({filteredListings.length - desktopListings.length} remaining)
                        </Button>
                      </div>
                    )}

                  {!previewMode &&
                    (hasMoreArchive ||
                      (desktopVisibleCount >= 10 && filteredListings.length >= 10)) && (
                      <div className="mt-6 hidden items-center justify-center gap-3 md:flex">
                        <span className="text-xs text-muted-foreground">
                          {copy.archiveLimit}
                        </span>
                        {isAuthenticated ? (
                          <Link
                            to="/history"
                            className="inline-flex items-center gap-1 text-xs font-semibold text-zinc-200 underline decoration-zinc-600 underline-offset-4 hover:text-white hover:decoration-white"
                          >
                            Open Full Drop History
                            <ArrowRight className="h-3.5 w-3.5" />
                          </Link>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onStartLogin?.("/history")}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-zinc-200 underline decoration-zinc-600 underline-offset-4 hover:text-white hover:decoration-white cursor-pointer"
                          >
                            Sign in to browse complete archive
                            <ArrowRight className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    )}

                  <div className="mt-6 w-full min-w-0 md:hidden">
                    <div className="mb-3 flex items-center justify-between">
                      <span className="text-xs text-muted-foreground">
                        Swipe to browse ({filteredListings.length})
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          aria-label="Scroll left"
                          onClick={() => scrollCarousel("left")}
                          className="rounded-lg border border-border bg-card p-1.5 text-zinc-300"
                        >
                          <ChevronLeft className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          aria-label="Scroll right"
                          onClick={() => scrollCarousel("right")}
                          className="rounded-lg border border-border bg-card p-1.5 text-zinc-300"
                        >
                          <ChevronRight className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                    <div
                      ref={carouselRef}
                      className="thin-scrollbar relative flex w-full max-w-full snap-x snap-mandatory gap-4 overflow-x-auto overscroll-x-contain pb-3"
                    >
                      {filteredListings.map((car) => (
                        <div
                          key={`mobile-${car.id}`}
                          className="w-[82vw] max-w-[340px] min-w-0 shrink-0 snap-start"
                        >
                          <VehicleCard
                            listing={car}
                            isRefreshing={false}
                            onInspect={previewMode ? undefined : onInspectListing}
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                </>
              )}
            </section>
          );
        }

        if (sectionKey === "features") {
          if (!showFeatures || featureCards.length === 0) return null;
          return (
            <section key="features" className="w-full overflow-x-clip border-t border-border bg-zinc-950/70">
              <div className={cn("mx-auto max-w-7xl px-4 sm:px-6 lg:px-8", spacing.sectionPadding)}>
                <div
                  className={cn(
                    "grid gap-6",
                    homePageCopy.featureColumns === 2 ? "md:grid-cols-2" : "md:grid-cols-3"
                  )}
                >
                  {featureCards.map((feature, idx) => (
                    <Card
                      key={feature.id || `${feature.title}-${idx}`}
                      className={cn(
                        "flex flex-col p-6 transition-all duration-200 hover:border-zinc-700 hover:bg-card/90 hover:shadow-lg",
                        surfaceCls
                      )}
                    >
                      <div className="flex h-11 w-11 items-center justify-center rounded-lg border border-border bg-zinc-950">
                        <SiteIcon
                          name={feature.icon}
                          fallback={idx === 0 ? "bell" : idx === 1 ? "images" : "users"}
                          className="h-5 w-5 text-white"
                          strokeWidth={1.75}
                        />
                      </div>
                      <h3 className="mt-4 text-lg font-semibold text-white">{feature.title}</h3>
                      <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                        {feature.description}
                      </p>
                    </Card>
                  ))}
                </div>
              </div>
            </section>
          );
        }

        if (sectionKey === "slash_commands") {
          if (!showSlashCommands) return null;
          return (
            <section
              key="slash_commands"
              className={cn("mx-auto w-full min-w-0 max-w-7xl overflow-x-clip px-4 sm:px-6 lg:px-8", spacing.sectionPadding)}
            >
              <SlashCommandsSection variant="compact" />
            </section>
          );
        }

        return null;
      })}

    </>
  );
}

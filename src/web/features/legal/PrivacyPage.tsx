import { useQuery } from "@tanstack/react-query";
import { apiFetch, PublicPresentationResponse } from "@/lib/api";
import { DEFAULT_SITE_PAGES_CONFIG } from "../../../shared/presentation";
import { PublicLayout } from "@/components/layout/PublicLayout";
import { PageSeo } from "@/components/seo/PageSeo";
import { LegalPageSections } from "./LegalPageSections";
import { LEGAL_ADDITIONAL_COPY } from "../../../shared/legalContent";

export function PrivacyPage() {
  const { data } = useQuery<PublicPresentationResponse>({
    queryKey: ["public-presentation"],
    queryFn: () => apiFetch<PublicPresentationResponse>("/api/public/presentation"),
    staleTime: 60_000,
    refetchOnWindowFocus: false,
  });
  const config = data?.pages?.privacy || DEFAULT_SITE_PAGES_CONFIG.privacy;
  return (
    <PublicLayout>
      <PageSeo title={`${config.heading} | Everfall Limited Watcher`} description={config.subheading || config.heading} />
      <LegalPageSections
        kind="privacy"
        config={config}
        platformServerNotice="We store the selected Discord server and channel IDs, the public invite link, the promotional message content, and its Discord message ID. We use these details to show the invite on the website and update the announcement in Discord. Anyone who can view the homepage invite can share it."
        notificationNotice={config.notificationNotice ?? LEGAL_ADDITIONAL_COPY.privacy.notificationNotice}
        notificationSourceNotice={config.notificationSourceNotice ?? LEGAL_ADDITIONAL_COPY.privacy.notificationSourceNotice}
      />
    </PublicLayout>
  );
}

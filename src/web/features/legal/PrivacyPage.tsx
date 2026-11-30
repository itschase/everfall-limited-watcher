import { useQuery } from "@tanstack/react-query";
import { apiFetch, PublicPresentationResponse } from "@/lib/api";
import { DEFAULT_SITE_PAGES_CONFIG } from "../../../shared/presentation";
import { PublicLayout } from "@/components/layout/PublicLayout";
import { PageSeo } from "@/components/seo/PageSeo";
import { LegalPageSections } from "./LegalPageSections";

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
        signInNotice="Popup sign-in handoffs are sent only to this application's origin. The application checks the sending origin and login window before accepting a handoff. These checks do not add OAuth permissions, collected data, or cookies."
        deliveryNotice="We keep a separate copy of configured Discord server, channel, and role IDs so verified release alerts can continue during an archive interruption. The delivery queue holds sent message IDs and timestamps until they are saved to the regular delivery history."
      />
    </PublicLayout>
  );
}

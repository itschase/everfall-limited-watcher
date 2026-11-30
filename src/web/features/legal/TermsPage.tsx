import { useQuery } from "@tanstack/react-query";
import { apiFetch, PublicPresentationResponse } from "@/lib/api";
import { DEFAULT_SITE_PAGES_CONFIG } from "../../../shared/presentation";
import { PublicLayout } from "@/components/layout/PublicLayout";
import { PageSeo } from "@/components/seo/PageSeo";
import { LegalPageSections } from "./LegalPageSections";

export function TermsPage() {
  const { data } = useQuery<PublicPresentationResponse>({
    queryKey: ["public-presentation"],
    queryFn: () => apiFetch<PublicPresentationResponse>("/api/public/presentation"),
    staleTime: 60_000,
    refetchOnWindowFocus: false,
  });
  const config = data?.pages?.terms || DEFAULT_SITE_PAGES_CONFIG.terms;
  return (
    <PublicLayout>
      <PageSeo title={`${config.heading} | Everfall Limited Watcher`} description={config.subheading || config.heading} />
      <LegalPageSections
        kind="terms"
        config={config}
        signInNotice="Complete Discord sign-in through the application. Messages from unrelated sites or windows are rejected. Browser requests to change settings must pass origin checks, and test notifications are restricted to servers designated Test."
        deliveryNotice="Verified release alerts may be delivered to the configured Discord channel while the website history is catching up. Store checks and Discord delivery depend on those services being reachable and on the bot retaining permission to post."
      />
    </PublicLayout>
  );
}

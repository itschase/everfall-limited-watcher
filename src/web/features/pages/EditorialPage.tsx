import { useParams } from "@tanstack/react-router";
import { useSiteContent } from "@/lib/useSiteContent";
import { PublicLayout } from "@/components/layout/PublicLayout";
import { PublicExtraSections } from "@/components/common/PublicExtraSections";
import { PageSeo } from "@/components/seo/PageSeo";
import { RouteState } from "@/components/common/RouteState";

export function EditorialPage() {
  const { slug } = useParams({ strict: false }) as { slug: string };
  const site = useSiteContent();
  const page = site.customPages.find(
    (item) => item.slug === slug && item.enabled,
  );
  if (!page) return <RouteState missing />;
  return (
    <PublicLayout>
      <PageSeo
        title={`${page.title} | Everfall Limited Watcher`}
        description={page.description || page.title}
      />
      <section className="mx-auto max-w-5xl space-y-3 px-4 py-10 sm:px-6">
        <h1 className="text-3xl font-semibold">{page.title}</h1>
        {page.description && (
          <p className="max-w-prose text-muted-foreground">
            {page.description}
          </p>
        )}
      </section>
      <PublicExtraSections sections={[...page.sections.filter(section => section.after === "start"), ...page.sections.filter(section => section.after !== "start")]} />
    </PublicLayout>
  );
}

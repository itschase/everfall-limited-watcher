import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { apiFetch, type PresentationBundleResponse } from "@/lib/api";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { formatLocalDateTime } from "@/lib/utils";

export function PublicationOverview() {
  const { data, error } = useQuery({
    queryKey: ["website-publication-overview"],
    queryFn: () =>
      apiFetch<
        Pick<PresentationBundleResponse, "publication" | "packagedVersion">
      >("/api/admin/pages-editor?summary=1"),
    staleTime: 60_000,
    refetchOnWindowFocus: false,
  });
  const status = data?.publication;
  return (
    <Card>
      <CardHeader>
        <CardTitle>Website content</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {status ? (
          <>
            <div className="grid gap-4 text-sm sm:grid-cols-3">
              <div>
                <p className="text-muted-foreground">Published</p>
                <p className="mt-1 font-medium">
                  {formatLocalDateTime(status.active.publishedAt)}
                </p>
              </div>
              <div>
                <p className="text-muted-foreground">Draft</p>
                <p className="mt-1 font-medium">
                  {status.hasDraft
                    ? "Changes awaiting publication"
                    : "Matches published website"}
                </p>
              </div>
              <div>
                <p className="text-muted-foreground">Service settings</p>
                <p className="mt-1 font-medium">
                  {status.operationalSyncPending
                    ? "Synchronization needed"
                    : "Synchronized"}
                </p>
              </div>
            </div>
            <p className="text-xs text-muted-foreground">
              {status.history.length} restorable revisions · Packaged fallback
              revision {data?.packagedVersion}
            </p>
          </>
        ) : (
          <p role="status" className="text-sm text-muted-foreground">
            {error
              ? "Publication status unavailable. Open Pages to retry."
              : "Loading publication status…"}
          </p>
        )}
        <Button variant="outline" asChild>
          <Link to="/admin/pages">Manage website</Link>
        </Button>
      </CardContent>
    </Card>
  );
}

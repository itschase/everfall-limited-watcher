import { useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  apiFetch,
  type PresentationBundleResponse,
  type PublicPresentationResponse,
} from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { formatLocalDateTime } from "@/lib/utils";
import { legalContentErrors } from "../../../shared/legalContent";
import { websiteDraftErrors, websitePublicationErrors } from "../../../shared/websiteValidation";
import type { SitePagesConfig, HeroConfig } from "../../../shared/presentation";

export function PublicationControls({
  response,
  unsaved,
  onImport,
}: {
  response?: PresentationBundleResponse;
  unsaved: boolean;
  onImport: (pages: SitePagesConfig, hero: HeroConfig) => void;
}) {
  const importFile = useRef<HTMLInputElement>(null);
  const client = useQueryClient();
  const [review, setReview] = useState<"publish" | string | null>(null);
  const [showHistory, setShowHistory] = useState(false);
  const { data: publicContent, isError: deliveryError } = useQuery<PublicPresentationResponse>({
    queryKey: ["public-presentation"],
    queryFn: () => apiFetch("/api/public/presentation"),
    staleTime: 60_000,
  });
  const status = response?.publication;
  const mutation = useMutation({
    mutationFn: (action: { action: string; restoreId?: string }) =>
      apiFetch<PresentationBundleResponse>("/api/admin/pages-editor", {
        method: "POST",
        body: JSON.stringify({ ...action, expectedRevision: status?.revision }),
      }),
    onSuccess: (result) => {
      client.setQueryData(["pages-editor"], result);
      void client.invalidateQueries({ queryKey: ["public-presentation"] });
      void client.invalidateQueries({ queryKey: ["public-status"] });
      setReview(null);
      toast.success(
        result.publication?.operationalSyncPending
          ? "Website published. Service settings still need synchronization."
          : "Website publication confirmed.",
      );
    },
    onError: (error: Error) => toast.error(error.message),
  });
  if (!status) return null;
  const errors = response?.bundle.pages ? [...legalContentErrors(response.bundle.pages), ...websitePublicationErrors(response.bundle.pages)] : [];
  const exportDraft = () => {
    const blob = new Blob(
      [
        JSON.stringify(
          {
            schema: 1,
            pages: response?.bundle.pages,
            hero: response?.bundle.hero,
          },
          null,
          2,
        ),
      ],
      { type: "application/json" },
    );
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "everfall-website-draft.json";
    anchor.click();
    URL.revokeObjectURL(url);
  };
  return (
    <Card>
      <CardHeader className="px-3 py-2.5 sm:px-4 sm:py-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle>Website publishing</CardTitle>
          <Badge variant="secondary">
            {unsaved
              ? "Unsaved edits"
              : status.hasDraft
                ? "Draft saved"
                : "Published"}
          </Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-3 px-3 pb-3 sm:px-4 sm:pb-4">
        <dl className="grid grid-cols-2 gap-x-3 gap-y-2 text-sm sm:grid-cols-3">
          <div>
            <dt className="text-xs text-muted-foreground">Published</dt>
            <dd className="mt-0.5 break-words font-medium">
              {formatLocalDateTime(status.active.publishedAt)}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Content delivery</dt>
            <dd className="mt-0.5 break-words font-medium">
              {deliveryError ? "Delivery status unavailable" : !publicContent ? "Checking delivery…" : publicContent.source === "packaged" ? "Packaged fallback" : publicContent.source === "published" || publicContent.source === "current" ? "Published content" : "Delivery source unknown"}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Draft coverage</dt>
            <dd className="mt-0.5 break-words font-medium">
              {status.pageCount} pages · {status.moduleCount} sections
            </dd>
          </div>
        </dl>
        {status.hasDraft && (
          <p className="text-sm text-muted-foreground">
            Changes saved privately
            {status.changedPages.length
              ? `: ${status.changedPages.join(", ")}`
              : " to the homepage hero"}
            . Publish when ready.
          </p>
        )}
        {status.operationalSyncPending && (
          <div
            role="status"
            className="space-y-2 rounded-md border border-border p-3 text-sm"
          >
            <p>
              The website is published. Shared service settings will keep their
              previous values until synchronization succeeds.
            </p>
            <Button
              size="sm"
              variant="outline"
              disabled={mutation.isPending}
              onClick={() => mutation.mutate({ action: "sync" })}
            >
              Retry service synchronization
            </Button>
          </div>
        )}
        <div className="flex flex-wrap gap-1.5">
          <Button
            size="sm"
            disabled={unsaved || !status.hasDraft || mutation.isPending}
            onClick={() => setReview("publish")}
          >
            Review & publish
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => setShowHistory(!showHistory)}
            aria-expanded={showHistory}
          >
            Publication history
          </Button>
          <Button size="sm" variant="ghost" disabled={unsaved} onClick={exportDraft}>
            Export saved draft
          </Button>
          <Button size="sm" variant="ghost" disabled={unsaved || mutation.isPending} onClick={() => importFile.current?.click()}>Import draft</Button>
          <input ref={importFile} type="file" accept="application/json,.json" className="sr-only" aria-label="Import website draft" onChange={async event => {
            const file = event.target.files?.[0]; event.target.value = "";
            if (!file) return;
            try {
              if (file.size > 2 * 1024 * 1024) throw new Error("Choose a website export smaller than 2 MB.");
              const imported = JSON.parse(await file.text());
              if (imported.schema !== 1 || !imported.hero || !imported.pages || !["home", "features", "about", "site", "privacy", "terms"].every(key => imported.pages[key] && typeof imported.pages[key] === "object")) throw new Error("Choose a complete website draft export.");
              const errors = websiteDraftErrors(imported.pages);
              if (errors.length) throw new Error(errors.join(" "));
              onImport(imported.pages, imported.hero); toast.success("Imported into your private draft. Review before publishing.");
            } catch (error) { toast.error(error instanceof Error ? error.message : "The draft could not be imported."); }
          }} />
        </div>
        {showHistory && (
          <div className="space-y-3 border-t border-border pt-4">
            <p className="text-xs text-muted-foreground">
              Packaged fallback: revision {response?.packagedVersion}. Recent
              published revisions are available below.
            </p>
            {status.history.map((item) => (
              <div
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-2 text-sm"
              >
                <span>
                  {formatLocalDateTime(item.publishedAt)} ·{" "}
                  {item.id.slice(0, 8)}
                  {item.id === status.active.id ? " · Current" : ""}
                </span>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={
                    unsaved ||
                    mutation.isPending ||
                    item.id === status.active.id
                  }
                  onClick={() => setReview(item.id)}
                >
                  Restore revision
                </Button>
              </div>
            ))}
          </div>
        )}
        <Dialog
          open={Boolean(review)}
          onOpenChange={(open) => {
            if (!open && !mutation.isPending) setReview(null);
          }}
        >
          <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
            <DialogHeader>
              <DialogTitle>
                {review === "publish"
                  ? "Publish saved website draft?"
                  : "Restore this website revision?"}
              </DialogTitle>
              <DialogDescription>
                {review === "publish"
                  ? "This publishes the saved page content, navigation and appearance. Review your page previews before continuing."
                  : "This publishes the selected website content as a new revision and replaces the saved draft. Store records and Discord destinations are preserved."}
              </DialogDescription>
            </DialogHeader>
            {review === "publish" && Boolean(status.changes?.length) && <details className="max-h-80 overflow-auto rounded-md border border-border p-3"><summary className="cursor-pointer text-sm font-medium">Review changed fields ({status.changes!.length}{status.changes!.length === 200 ? "+" : ""})</summary><div className="mt-3 space-y-4">{status.changes!.map((change,index) => <div key={index} className="space-y-2 border-t border-border pt-3 text-sm"><p className="font-medium capitalize">{change.field}</p><p className="break-words text-muted-foreground"><span className="font-medium">Before: </span>{change.before || "Empty"}</p><p className="break-words"><span className="font-medium">After: </span>{change.after || "Empty"}</p></div>)}</div></details>}
            {review === "publish" && errors.length > 0 && (
              <div role="alert" className="text-sm text-destructive">
                {errors.join(" ")}
              </div>
            )}
            <DialogFooter>
              <Button
                variant="outline"
                disabled={mutation.isPending}
                onClick={() => setReview(null)}
              >
                Keep editing
              </Button>
              <Button
                disabled={
                  mutation.isPending ||
                  (review === "publish" && errors.length > 0)
                }
                onClick={() =>
                  mutation.mutate(
                    review === "publish"
                      ? { action: "publish" }
                      : { action: "rollback", restoreId: review! },
                  )
                }
              >
                {mutation.isPending ? "Publishing…" : "Publish website"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </CardContent>
    </Card>
  );
}

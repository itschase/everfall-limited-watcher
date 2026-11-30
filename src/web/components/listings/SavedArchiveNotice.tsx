import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { formatLocalDateTime } from "@/lib/utils";

export function SavedArchiveNotice({ savedAt, fetching, onRetry }: {
  savedAt?: number;
  fetching: boolean;
  onRetry: () => void;
}) {
  return (
    <Card className="my-4 flex flex-wrap items-center justify-between gap-3 p-4" role="status">
      <div>
        <p className="text-sm font-medium">Showing the saved archive</p>
        <p className="text-xs text-muted-foreground">
          Live history is temporarily unavailable. Newer releases may be missing.
          {savedAt ? ` Saved ${formatLocalDateTime(savedAt)}.` : ""}
        </p>
      </div>
      <Button variant="outline" size="sm" disabled={fetching} onClick={onRetry}>{fetching ? "Checking…" : "Retry live history"}</Button>
    </Card>
  );
}

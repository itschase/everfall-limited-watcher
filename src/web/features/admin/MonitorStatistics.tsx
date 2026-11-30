import { Link } from "@tanstack/react-router";
import { AlertTriangle } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import type { DeliveryLogEntry, ListingItem, MonitorLogEntry, MonitorLogSource } from "@/lib/api";

const sourceNames: Record<MonitorLogSource, string> = {
  scrapling: "Scrapling",
  "cron-fetch": "HTTP Cron",
  scheduled: "Scheduled",
  manual: "Manual Scan",
  other: "Other",
};

function archiveIssue(listing: ListingItem) {
  const effective = listing.presentation?.effective;
  const name = effective?.name || listing.name;
  const description = (effective?.fullDescription || listing.description).trim();
  const missingDetails = !name.trim() || /^Limited Vehicle #\d+$/.test(name) || !description ||
    description === "Limited-edition vehicle listing on Everfall Store." ||
    description === "A new limited edition vehicle is now available on the Everfall store!";
  const photoPath = `/media/listings/${listing.id}/`;
  const archived = listing.images.filter(image => image.includes(photoPath)).length;
  return { listing, name, missingDetails, archived, total: listing.images.length };
}

export function MonitorStatistics({ checks, deliveries, listings, expectedIntervalMs }: {
  checks: MonitorLogEntry[];
  deliveries: DeliveryLogEntry[];
  listings: ListingItem[];
  expectedIntervalMs?: number;
}) {
  const counts = new Map<MonitorLogSource, { verified: number; blocked: number; error: number }>();
  for (const check of checks) {
    const count = counts.get(check.source) || { verified: 0, blocked: 0, error: 0 };
    if (check.status === "success" && check.authoritative) count.verified++;
    else if (check.status === "blocked") count.blocked++;
    else count.error++;
    counts.set(check.source, count);
  }
  const verifiedTimes = checks.filter(check => check.status === "success" && check.authoritative && check.source !== "manual")
    .map(check => check.timestamp).sort((a, b) => a - b);
  const gaps = verifiedTimes.slice(1).map((time, index) => time - verifiedTimes[index]);
  const highestGap = gaps.length ? Math.round(Math.max(...gaps) / 60_000) : null;
  const expectedMinutes = expectedIntervalMs ? Math.round(expectedIntervalMs / 60_000) : null;
  const recentDeliveries = deliveries.filter(entry => entry.method !== "test" && entry.environment === "production");
  const delivered = recentDeliveries.filter(entry => entry.status === "delivered").length;
  const edited = recentDeliveries.filter(entry => entry.status === "updated").length;
  const failures = recentDeliveries.filter(entry => entry.status === "failed").length;
  const issues = listings.map(archiveIssue).filter(issue => issue.missingDetails || !issue.total || issue.archived < issue.total);

  return (
    <div className="space-y-4">
      <Card className="space-y-3 p-4">
        <h2 className="font-semibold">Monitoring statistics</h2>
        <p className="text-sm text-muted-foreground">
          {highestGap === null ? "Not enough automatic verifications to measure a gap." : `Longest gap between automatic verifications: ${highestGap} min.`}
          {expectedMinutes !== null && ` Expected interval: ${expectedMinutes} min.`}
        </p>
        {counts.size ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm tabular-nums">
              <thead className="text-muted-foreground"><tr>
                <th scope="col" className="pr-3 pb-2 font-medium">Check source</th>
                <th scope="col" className="pr-3 pb-2 font-medium">Attempts</th>
                <th scope="col" className="pr-3 pb-2 font-medium">Verified</th>
                <th scope="col" className="pr-3 pb-2 font-medium">Blocked</th>
                <th scope="col" className="pb-2 font-medium">Errors</th>
              </tr></thead>
              <tbody>{Array.from(counts, ([source, count]) => (
                <tr key={source} className="border-t border-border">
                  <th scope="row" className="py-2 pr-3 font-medium">{sourceNames[source] || sourceNames.other}</th>
                  <td>{count.verified + count.blocked + count.error}</td>
                  <td>{count.verified}</td><td>{count.blocked}</td><td>{count.error}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        ) : <p className="text-sm text-muted-foreground">No store checks in the retained logs.</p>}
        <p className="border-t border-border pt-3 text-sm text-muted-foreground">
          Recent production deliveries: {delivered} sent · {edited} updated · {failures} failed
        </p>
      </Card>

      {issues.length > 0 && (
        <Card className="space-y-3 p-4">
          <h2 className="flex items-center gap-2 font-semibold"><AlertTriangle className="size-4 text-amber-300" aria-hidden="true" /> Archive needs attention</h2>
          <ul className="divide-y divide-border">
            {issues.map(({ listing, name, missingDetails, archived, total }) => (
              <li key={listing.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <p className="break-words text-sm font-medium">{name}</p>
                  {missingDetails && <p className="text-xs text-muted-foreground">Vehicle details missing</p>}
                  {archived < total && <p className="text-xs text-muted-foreground">{archived} of {total} photos saved to the archive</p>}
                  {total === 0 && <p className="text-xs text-muted-foreground">No photos recorded</p>}
                </div>
                <div className="flex flex-wrap gap-2">
                  {missingDetails && <Button variant="outline" size="sm" asChild><Link to="/admin/metadata" search={{ listingId: listing.id }}>Edit details</Link></Button>}
                  {(!total || archived < total) && <Button variant="outline" size="sm" asChild><Link to="/admin/images" search={{ listingId: listing.id }}>Manage photos</Link></Button>}
                </div>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}

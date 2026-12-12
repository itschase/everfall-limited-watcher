import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ExternalLink } from "lucide-react";
import { useSession } from "@/features/auth/useAuthActions";
import { apiFetch, type ListingDeliveryReceipt, type ListingItem } from "@/lib/api";
import { formatLocalDateTime } from "@/lib/utils";
import { Button } from "@/components/ui/button";

export function VehicleTechnicalDetails({ listing }: { listing: ListingItem }) {
  const [open, setOpen] = useState(false);
  const { data: session } = useSession();
  const userId = session?.user?.id;
  const queryClient = useQueryClient();
  const endpoint = `/api/history/${encodeURIComponent(listing.id)}/deliveries`;
  const queryKey = ["listing-deliveries", userId, listing.id];
  const deliveries = useQuery({
    queryKey,
    queryFn: ({ signal }) => apiFetch<{ deliveries: ListingDeliveryReceipt[] }>(endpoint, { signal }),
    enabled: open && Boolean(userId) && /^\d{1,64}$/.test(listing.id),
    staleTime: 0,
    gcTime: 0,
    retry: false,
  });
  const retry = useMutation({
    mutationFn: (guildId: string) => apiFetch<{ ok: true }>(`${endpoint}/${encodeURIComponent(guildId)}/retry`, { method: "POST" }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey }),
  });

  const repairImages = useMutation({
    mutationFn: () => apiFetch<{ updated: number; failed: number }>(`/api/history/${encodeURIComponent(listing.id)}/repair-sold-out-images`, { method: "POST" }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey }),
  });

  return (
    <details className="min-w-0 text-xs" onToggle={event => setOpen(event.currentTarget.open)}>
      <summary className="cursor-pointer text-muted-foreground">Technical Details</summary>
      <p className="mt-2 text-muted-foreground">Last store response</p>
      <p className="mt-1 font-mono font-medium text-zinc-200">
        {listing.lastHttpStatus ? `HTTP ${listing.lastHttpStatus}` : "Archived record"}
      </p>
      {userId && open && (
        <div className="mt-3 space-y-2">
          <p className="font-medium">Discord announcements</p>
          {session?.user?.isAdmin && !listing.isAvailable && Boolean(deliveries.data?.deliveries.length) && (
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="outline" size="sm" disabled={repairImages.isPending} onClick={() => repairImages.mutate()}>
                {repairImages.isPending ? "Updating sold-out images…" : "Use one image on sold-out announcements"}
              </Button>
              {repairImages.data && <span role="status">Updated {repairImages.data.updated}. Failed {repairImages.data.failed}.</span>}
              {repairImages.isError && <span role="alert">{repairImages.error.message}</span>}
            </div>
          )}
          {deliveries.isFetching && !deliveries.data && <p role="status" className="text-muted-foreground">Loading tracked announcements…</p>}
          {deliveries.isError && (
            <div className="flex flex-wrap items-center gap-2">
              <p role="status" className="text-muted-foreground">Couldn’t load tracked announcements.</p>
              <Button variant="outline" size="sm" onClick={() => void deliveries.refetch()}>Retry</Button>
            </div>
          )}
          {deliveries.data?.deliveries.length === 0 && <p className="text-muted-foreground">No tracked announcements for your servers.</p>}
          {Boolean(deliveries.data?.deliveries.length) && (
            <ul className="space-y-2">
              {deliveries.data?.deliveries.map(receipt => (
                <li key={receipt.guildId} className="space-y-1.5 rounded-md border border-border p-3">
                  <p className="break-words font-medium">{receipt.guildName}{receipt.channelName && ` · #${receipt.channelName}`}</p>
                  <p className="text-muted-foreground">Announced {formatLocalDateTime(receipt.sentAt)}</p>
                  {receipt.soldOutUpdated && (
                    <p className="text-muted-foreground">
                      Sold out in Discord{receipt.updatedSoldOutAt ? ` · ${formatLocalDateTime(receipt.updatedSoldOutAt)}` : ""}
                    </p>
                  )}
                  {receipt.needsSoldOutUpdate && <p className="text-amber-300">Sold-out update needed</p>}
                  <div className="flex flex-wrap items-center gap-2">
                    <Button variant="outline" size="sm" asChild>
                      <a href={receipt.messageUrl} target="_blank" rel="noopener noreferrer" aria-label={`Open Discord message in ${receipt.guildName}`}>
                        Open Discord message <ExternalLink className="size-3" aria-hidden="true" />
                      </a>
                    </Button>
                    {receipt.needsSoldOutUpdate && (
                      <Button variant="outline" size="sm" disabled={retry.isPending} onClick={() => retry.mutate(receipt.guildId)}>
                        {retry.isPending && retry.variables === receipt.guildId ? "Updating…" : "Retry sold-out edit"}
                      </Button>
                    )}
                  </div>
                  {retry.isError && retry.variables === receipt.guildId && <p role="alert" className="text-red-300">{retry.error.message}</p>}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </details>
  );
}

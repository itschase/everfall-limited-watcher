import { useId, useState } from "react";
import {
  AnnouncementPreviewCard,
  WidgetPreviewCard,
} from "@/components/discord/DiscordMessagePreview";
import type {
  PublicPresentationResponse,
  ListingItem,
  MonitorStatus,
  WidgetTemplateConfig,
} from "@/lib/api";
import { Card } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export function WidgetPresentationGuide(props: {
  template: WidgetTemplateConfig;
  listings: ListingItem[];
  monitorStatus: MonitorStatus | null;
  portalOrigin?: string;
}) {
  return (
    <Card className="space-y-4 p-4 sm:p-5">
      <h4 className="font-semibold">Live widget preview</h4>
      <WidgetPreviewCard {...props} />
    </Card>
  );
}

export function VehicleCardsGuide({
  listings,
  announcements,
  monitorStatus,
  portalOrigin,
}: {
  listings: ListingItem[];
  announcements?: PublicPresentationResponse["announcements"];
  monitorStatus: MonitorStatus | null;
  portalOrigin?: string;
}) {
  const [listingId, setListingId] = useState(listings[0]?.id || "");
  const listing = listings.find((item) => item.id === listingId) || listings[0];
  const selectId = useId();
  const [exampleMode, setExampleMode] = useState<
    "in_stock" | "sold_out" | null
  >(null);
  const mode = exampleMode || (listing?.isAvailable ? "in_stock" : "sold_out");
  const template = announcements?.[mode === "in_stock" ? "inStock" : "soldOut"];
  const previewProps =
    listing && template
      ? { mode, template, listing, monitorStatus, portalOrigin }
      : null;
  return (
    <div className="space-y-5 pt-4">
      {listing ? (
        <Card className="space-y-4 p-4 sm:p-5">
          <div className="max-w-sm space-y-2">
            <Label htmlFor={selectId}>Preview vehicle</Label>
            <Select
              value={listing.id}
              onValueChange={(value) => {
                setListingId(value);
                setExampleMode(null);
              }}
            >
              <SelectTrigger id={selectId}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {listings.map((item) => (
                  <SelectItem key={item.id} value={item.id}>
                    {item.presentation?.effective.name || item.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <Tabs
            value={mode}
            onValueChange={(value) =>
              setExampleMode(value as "in_stock" | "sold_out")
            }
          >
            <TabsList className="h-auto flex-wrap">
              <TabsTrigger value="in_stock">In stock announcement</TabsTrigger>
              <TabsTrigger value="sold_out">Sold out update</TabsTrigger>
            </TabsList>
            <TabsContent value={mode} className="space-y-4">
              {previewProps ? (
                <AnnouncementPreviewCard {...previewProps} />
              ) : (
                <p role="status" className="text-sm text-muted-foreground">
                  The announcement format is unavailable. Refresh servers to
                  load the current format.
                </p>
              )}
            </TabsContent>
          </Tabs>
        </Card>
      ) : (
        <Card className="p-5 text-sm text-muted-foreground" role="status">
          No vehicles are available for preview yet.
        </Card>
      )}
    </div>
  );
}

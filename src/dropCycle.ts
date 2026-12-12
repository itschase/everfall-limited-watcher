import type { QueuedPublicListing } from "./releaseQueueClient";

export interface DropSellout {
  at: number;
  count: number;
}

export interface DropCycle {
  activeIds?: string[];
  soldOut?: DropSellout;
}

export function advanceDropCycle(
  previousAvailable: string[], available: string[], existing: DropCycle | undefined,
  archive: QueuedPublicListing[], checkedAt: number,
): DropCycle {
  if (!previousAvailable.length && !available.length) return existing ?? {};
  let activeIds = existing?.activeIds;
  if (!activeIds?.length && previousAvailable.length) {
    const known = new Set(previousAvailable);
    const groupTimes = new Set(archive.filter(row => known.has(row.id)).map(row => row.detectedAt));
    activeIds = [...previousAvailable, ...archive.filter(row => groupTimes.has(row.detectedAt)).map(row => row.id)];
  }
  const cycle = [...new Set([...(activeIds ?? []), ...previousAvailable, ...available])].slice(0, 1000);
  if (available.length) return { activeIds: cycle };
  return { soldOut: { at: checkedAt, count: cycle.length } };
}

export function inferLatestCompleteSellout(archive: QueuedPublicListing[], checkedAt: number): DropSellout | null {
  const latest = Math.max(0, ...archive.map(row => row.detectedAt));
  const group = archive.filter(row => row.detectedAt === latest);
  if (!latest || !group.length || !group.every(row => Number.isSafeInteger(row.soldOutAt) &&
      row.soldOutAt! >= latest && row.soldOutAt! <= checkedAt)) return null;
  return { at:Math.max(...group.map(row => row.soldOutAt!)), count:group.length };
}

import type { PublicPresentationResponse } from "./api";

export function retainPublishedSite(previous: unknown, incoming: unknown): unknown {
  const old = previous as PublicPresentationResponse | undefined;
  const next = incoming as PublicPresentationResponse | undefined;
  if (old?.pages && next?.pages && (old.version > next.version || next.source === "packaged" && old.source !== "packaged")) return old;
  return incoming;
}

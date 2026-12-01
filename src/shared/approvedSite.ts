import snapshot from "./approvedSiteFallback.json";
import { normalizeSitePagesConfig, normalizeHeroConfig, type PresentationConfigBundle } from "./presentation";

// Captured read-only from the existing public endpoint on December 1, 2026.
// This is an identified older approved publication, never a factory-default merge.
export function approvedSiteFallback() {
  return {
    version: snapshot.version, updatedAt: snapshot.updatedAt,
    announcements: snapshot.announcements as PresentationConfigBundle["announcements"],
    widgetDefault: snapshot.widgetDefault as PresentationConfigBundle["widgetDefault"],
    hero: normalizeHeroConfig(snapshot.hero as any), pages: normalizeSitePagesConfig(snapshot.pages as any),
  };
}

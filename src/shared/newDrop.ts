export const NEW_DROP_WINDOW_MS = 24 * 60 * 60 * 1000;

export function isNewDrop(firstRecordedAt: number, now: number): boolean {
  return Number.isFinite(firstRecordedAt) && firstRecordedAt > 0
    && firstRecordedAt <= now && now - firstRecordedAt < NEW_DROP_WINDOW_MS;
}

/** Data from other systems turns orange when the last sync is older than 24 hours (spec §12). */
export const STALE_AFTER_HOURS = 24;

export type Freshness = "FRESH" | "STALE" | "UNKNOWN";

export function freshnessOf(syncedAt: string | null | undefined, now: Date = new Date()): Freshness {
  if (!syncedAt) return "UNKNOWN";
  const t = Date.parse(syncedAt);
  if (Number.isNaN(t)) return "UNKNOWN";
  return now.getTime() - t > STALE_AFTER_HOURS * 3600 * 1000 ? "STALE" : "FRESH";
}

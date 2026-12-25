/**
 * Zamanlama politikasi (v5.8) - TEK KAYNAK.
 *
 * Uygulamadaki debounce / yoklama / yenileme araliklari burada toplanir.
 * Not: Bildirim yoklamasi 5 dakikadir (eski README'de 45 sn yaziyordu).
 */
export const LOCAL_WRITE_DEBOUNCE_MS = 600;
export const CLOUD_SYNC_DEBOUNCE_MS = 90000;
export const NETWORK_FEED_REFRESH_MS = 600000;
export const NOTIFICATIONS_POLL_MS = 300000;
export const PROFILE_CHAT_POLL_MS = 120000;
export const RADAR_TICK_MS = 15000;
export const PLAN_PRUNE_INTERVAL_MS = 3600000;
export const READ_CACHE_TTL_MS = 60000;

/** Sekme gorunur mu? (SSR/test ortaminda document yoksa true kabul edilir.) */
export function isDocumentVisible(doc: Pick<Document, 'visibilityState'> | undefined = typeof document !== 'undefined' ? document : undefined): boolean {
  if (!doc) return true;
  return doc.visibilityState !== 'hidden';
}

/** Sekme gorunur oldugunda calisan periyodik is; gizliyken is uretmez. */
export function isPageVisible(): boolean {
  return isDocumentVisible();
}

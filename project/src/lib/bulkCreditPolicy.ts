import type { BulkRatingScope } from '../types';

/**
 * TOPLU PUANLAMA KREDI POLITIKASI (v5.8) - TEK KAYNAK.
 *
 * Kurallar:
 *  - Toplu puanlama TEK bir degerlendirmedir (tek gecmis satiri / tek izleme).
 *  - Kapsam kredisi: sezon = 1, dizi = min(sezon sayisi, 5).
 *  - Bolum ve resmi sure metriklerine katki = 0.
 *  - Tahmini sure (katalog suresinin %25'i) yalnizca bilgi amaclidir; resmi
 *    istatistik sayimina dahil edilmez, arayuzde "tahmini" etiketiyle gosterilir.
 */
export const BULK_RUNTIME_ESTIMATE_RATIO = 0.25;
export const BULK_SERIES_SCOPE_CREDIT_CAP = 5;
export const BULK_RATING_INFO_TEXT =
  'Toplu puanlama tek bir degerlendirme sayilir. Bolum ve resmi sure istatistiklerine eklenmez; hesaplanan sure yalnizca tahmini bilgi amaclidir.';

/** Dizideki benzersiz sezon sayisini dondurur (en az 1). */
export function countSeriesSeasons(series: { episodes?: Array<{ season: number }> } | undefined): number {
  if (!series?.episodes?.length) return 1;
  return Math.max(1, new Set(series.episodes.map((episode) => episode.season)).size);
}

/** Toplu puanlamada kapsam kredisi: sezon 1, dizi en fazla 5 (sezon sayisi). */
export function getBulkScopeCredit(scope: BulkRatingScope | string | undefined, seasonCount = 1): number {
  if (scope === 'season') return 1;
  if (scope === 'series') {
    const count = Number.isFinite(seasonCount) ? Math.floor(seasonCount) : 1;
    return Math.min(Math.max(1, count), BULK_SERIES_SCOPE_CREDIT_CAP);
  }
  // Eski (kapsam alani olmayan) toplu kayitlar tek kapsam sayilir.
  return scope == null ? 1 : 0;
}

/** Toplu puanlama bolum metriklerine katki vermez. */
export function getBulkEpisodeCredit(_item?: { bulkRating?: boolean }): number {
  return 0;
}

/** Toplu puanlama resmi sure metriklerine katki vermez. */
export function getBulkOfficialMinutesCredit(_item?: { bulkRating?: boolean; bulkRuntimeMinutes?: number }): number {
  return 0;
}

/** Katalog suresinden tahmini toplu izleme suresi (dakika); UI'da "tahmini" etiketiyle. */
export function estimateBulkRuntimeMinutes(totalRuntimeMinutes: number): number {
  if (!Number.isFinite(totalRuntimeMinutes) || totalRuntimeMinutes <= 0) return 0;
  return Math.max(1, Math.round(totalRuntimeMinutes * BULK_RUNTIME_ESTIMATE_RATIO));
}

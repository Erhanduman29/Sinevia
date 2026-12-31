import type { WatchHistoryItem } from '../types';

export interface HistoryMonthSummary {
  /** `YYYY-MM` */
  key: string;
  movieCount: number;
  episodeCount: number;
  totalCount: number;
  ratedCount: number;
  /** Puanlı kayıtların 1 ondalıklı ortalaması; puanlı kayıt yoksa `null`. */
  averageRating: number | null;
}

/** Geçmiş kaydının ay anahtarını (`YYYY-MM`) hesaplar. Puan değişikliği varsa onun tarihi esas alınır. */
export function getHistoryMonthKey(item: Pick<WatchHistoryItem, 'ratingChangedAt' | 'watchedAt'>): string | null {
  const raw = item.ratingChangedAt || item.watchedAt;
  if (!raw) return null;
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return null;
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

/** Ay anahtarını ("YYYY-MM") Türkçe ay/yıl etiketine çevirir (örn. "Aralık 2026"). */
export function formatHistoryMonthLabel(key: string): string {
  const [y, m] = key.split('-').map((v) => Number(v));
  if (!Number.isFinite(y) || !Number.isFinite(m) || m < 1 || m > 12) return key;
  return new Date(y, m - 1, 1).toLocaleDateString('tr-TR', { month: 'long', year: 'numeric' });
}

/**
 * Filtrelenmiş tüm geçmiş kayıtlarından (sayfalama öncesi) aylık özet haritası üretir.
 * Film/bölüm sayıları ve puanlı kayıtların ortalaması ay bazında toplanır.
 */
export function buildHistoryMonthlySummaries(
  items: WatchHistoryItem[]
): Map<string, HistoryMonthSummary> {
  const acc = new Map<string, { movieCount: number; episodeCount: number; ratedCount: number; ratingSum: number }>();

  for (const item of items) {
    const key = getHistoryMonthKey(item);
    if (!key) continue;
    let entry = acc.get(key);
    if (!entry) {
      entry = { movieCount: 0, episodeCount: 0, ratedCount: 0, ratingSum: 0 };
      acc.set(key, entry);
    }
    const isMovie = item.kind === 'movie' || item.type === 'movie';
    if (isMovie) entry.movieCount += 1;
    else entry.episodeCount += 1;

    if (item.rating != null && Number.isFinite(item.rating)) {
      entry.ratedCount += 1;
      entry.ratingSum += item.rating;
    }
  }

  const summaries = new Map<string, HistoryMonthSummary>();
  acc.forEach((entry, key) => {
    summaries.set(key, {
      key,
      movieCount: entry.movieCount,
      episodeCount: entry.episodeCount,
      totalCount: entry.movieCount + entry.episodeCount,
      ratedCount: entry.ratedCount,
      averageRating: entry.ratedCount > 0 ? Math.round((entry.ratingSum / entry.ratedCount) * 10) / 10 : null,
    });
  });
  return summaries;
}

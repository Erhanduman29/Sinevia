import type { Movie, WatchHistoryItem } from '../types';
import type { ArchivedStats } from '../types/appState';

/** Aynı filmi tekrar izlemek için gereken bekleme süresi (1 ay). */
export const REWATCH_COOLDOWN_MS = 30 * 24 * 60 * 60 * 1000;

export interface PreviousWatchInfo {
  rating: number;
  watchedAt?: string;
  fromArchive?: boolean;
  /** Önceki canlı kaydın notu (varsa). Arşiv özetinde ayrıntı tutulmaz. */
  note?: string;
  /** Önceki canlı kaydın inceleme etiketleri (varsa). */
  reviewTags?: string[];
}

function withWatchDetails(info: PreviousWatchInfo, source: WatchHistoryItem | undefined): PreviousWatchInfo {
  if (!source) return info;
  const note = source.note?.trim();
  const tags = source.reviewTags && source.reviewTags.length > 0 ? source.reviewTags : undefined;
  if (!note && !tags) return info;
  return {
    ...info,
    ...(note ? { note: source.note } : {}),
    ...(tags ? { reviewTags: tags } : {}),
  };
}

/**
 * Tekrar izlemede bir önceki izlemenin puanını bulur.
 * Yeni kayıtlarda `previousWatchRating` doğrudan yazılır; eski kayıtlarda
 * bağlı ilk kayıt, aynı filmin önceki canlı kaydı veya arşiv özeti kullanılır.
 * `previousRating` (puan düzenleme) bilerek kullanılmaz.
 */
export function resolvePreviousWatch(
  item: WatchHistoryItem,
  history: WatchHistoryItem[],
  movie: Movie | undefined,
  archivedStats: ArchivedStats | undefined,
): PreviousWatchInfo | null {
  if (!item.isRewatch) return null;

  if (item.previousWatchRating != null && Number.isFinite(item.previousWatchRating)) {
    const linked = item.rewatchOfId ? history.find((h) => h.id === item.rewatchOfId) : undefined;
    return withWatchDetails(
      { rating: item.previousWatchRating, watchedAt: item.previousWatchAt },
      linked,
    );
  }

  if (item.rewatchOfId) {
    const linked = history.find((h) => h.id === item.rewatchOfId);
    if (linked?.rating != null) {
      return withWatchDetails({ rating: linked.rating, watchedAt: linked.watchedAt }, linked);
    }
  }

  const movieId = item.itemId || item.id;
  const priorLive = history
    .filter((h) => h.id !== item.id && h.kind === 'movie' && (h.itemId || h.id) === movieId)
    .filter((h) => h.watchedAt < item.watchedAt)
    .sort((a, b) => b.watchedAt.localeCompare(a.watchedAt))[0];
  if (priorLive?.rating != null) {
    return withWatchDetails({ rating: priorLive.rating, watchedAt: priorLive.watchedAt }, priorLive);
  }

  const archivedWatch = findArchivedMovieWatch(archivedStats, movieId);
  if (archivedWatch && archivedWatch.rating != null) {
    return { rating: archivedWatch.rating, watchedAt: archivedWatch.watchedAt, fromArchive: true };
  }

  if (movie?.originalRating != null && Number.isFinite(movie.originalRating)) {
    return { rating: movie.originalRating, watchedAt: movie.watchedAt ?? undefined, fromArchive: true };
  }
  return null;
}

export interface RewatchCooldown {
  canRewatch: boolean;
  remainingMs: number;
  lastWatchedAt: string | null;
  /** Son izleme arşiv özetinden geldiyse true. */
  fromArchive?: boolean;
}

function isMovieHistory(item: WatchHistoryItem): boolean {
  return item.kind === 'movie' || item.type === 'movie';
}

function findArchivedMovieWatch(archivedStats: ArchivedStats | undefined, movieId: string) {
  if (!archivedStats) return null;
  const fromTop = (past: boolean) => {
    let best: { rating: number | null; watchedAt: string } | null = null;
    let bestMs = -Infinity;
    for (const year of Object.values(archivedStats.years || {})) {
      for (const h of year.topRated) {
        if ((h.kind === 'movie' || h.type === 'movie') && (h.itemId || h.id) === movieId && h.rating != null) {
          if (Boolean(h.isPastWatch) !== past) continue;
          const ms = new Date(h.watchedAt).getTime();
          if (Number.isFinite(ms) && ms > bestMs) {
            bestMs = ms;
            best = { rating: h.rating, watchedAt: h.watchedAt };
          }
        }
      }
    }
    return best;
  };
  return fromTop(false);
}

/** Arşivdeki film için son normal izleme tarihi (varsa). */
export function getArchivedLastNormalWatchAt(
  archivedStats: ArchivedStats | undefined,
  movieId: string,
): string | null {
  if (!archivedStats) return null;
  const direct = archivedStats.lastNormalWatchByMovie?.[movieId];
  const best = findArchivedMovieWatch(archivedStats, movieId);
  let bestAt = best?.watchedAt ?? null;
  if (direct) {
    const directMs = new Date(direct).getTime();
    const bestMs = bestAt ? new Date(bestAt).getTime() : NaN;
    if (!Number.isFinite(bestMs) || (Number.isFinite(directMs) && directMs > bestMs)) bestAt = direct;
  }
  return bestAt;
}

/**
 * Filmin son NORMAL izleme kaydına göre tekrar izleme beklemesini hesaplar.
 * - Yalnızca "önceden izlenenler" kaydı varsa bekleme yoktur.
 * - "Önceden izlenenler" sekmesinden başlatılan tekrar izlemelerde çağıran taraf
 *   bekleme kontrolünü atlar.
 */
export function getRewatchCooldown(
  history: WatchHistoryItem[],
  movieId: string,
  nowMs = Date.now(),
  archivedStats?: ArchivedStats,
): RewatchCooldown {
  let lastMs = 0;
  let lastWatchedAt: string | null = null;
  let fromArchive = false;

  for (const item of history) {
    if (!isMovieHistory(item) || item.itemId !== movieId || item.isPastWatch) continue;
    const ms = new Date(item.watchedAt).getTime();
    if (Number.isFinite(ms) && ms > lastMs) {
      lastMs = ms;
      lastWatchedAt = item.watchedAt;
      fromArchive = false;
    }
  }

  const archivedAt = getArchivedLastNormalWatchAt(archivedStats, movieId);
  if (archivedAt) {
    const ms = new Date(archivedAt).getTime();
    if (Number.isFinite(ms) && ms > lastMs) {
      lastMs = ms;
      lastWatchedAt = archivedAt;
      fromArchive = true;
    }
  }

  if (!lastMs) return { canRewatch: true, remainingMs: 0, lastWatchedAt: null };

  const remainingMs = Math.max(0, lastMs + REWATCH_COOLDOWN_MS - nowMs);
  return { canRewatch: remainingMs === 0, remainingMs, lastWatchedAt, ...(fromArchive ? { fromArchive: true } : {}) };
}

/** Kalan bekleme süresini "X gün" olarak döndürür (0 ise boş metin). */
export function formatRewatchRemaining(remainingMs: number): string {
  if (remainingMs <= 0) return '';
  return `${Math.max(1, Math.ceil(remainingMs / (24 * 60 * 60 * 1000)))} gün`;
}

import type { Movie, WatchHistoryItem } from '../types';
import type { ArchivedStats } from '../types/appState';

/** Aynı filmi tekrar izlemek için gereken bekleme süresi (1 ay). */
export const REWATCH_COOLDOWN_MS = 30 * 24 * 60 * 60 * 1000;

export interface PreviousWatchInfo {
  rating: number;
  watchedAt?: string;
  fromArchive?: boolean;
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
    return { rating: item.previousWatchRating, watchedAt: item.previousWatchAt };
  }

  if (item.rewatchOfId) {
    const linked = history.find((h) => h.id === item.rewatchOfId);
    if (linked?.rating != null) {
      return { rating: linked.rating, watchedAt: linked.watchedAt };
    }
  }

  const movieId = item.itemId || item.id;
  const priorLive = history
    .filter((h) => h.id !== item.id && h.kind === 'movie' && (h.itemId || h.id) === movieId)
    .filter((h) => h.watchedAt < item.watchedAt)
    .sort((a, b) => b.watchedAt.localeCompare(a.watchedAt))[0];
  if (priorLive?.rating != null) {
    return { rating: priorLive.rating, watchedAt: priorLive.watchedAt };
  }

  for (const year of Object.values(archivedStats?.years || {})) {
    const archived = year.topRated.find(
      (h) => (h.kind === 'movie' || h.type === 'movie') && (h.itemId || h.id) === movieId && h.rating != null,
    );
    if (archived?.rating != null) {
      return { rating: archived.rating, watchedAt: archived.watchedAt, fromArchive: true };
    }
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
}

function isMovieHistory(item: WatchHistoryItem): boolean {
  return item.kind === 'movie' || item.type === 'movie';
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
  nowMs = Date.now()
): RewatchCooldown {
  let lastMs = 0;
  let lastWatchedAt: string | null = null;

  for (const item of history) {
    if (!isMovieHistory(item) || item.itemId !== movieId || item.isPastWatch) continue;
    const ms = new Date(item.watchedAt).getTime();
    if (Number.isFinite(ms) && ms > lastMs) {
      lastMs = ms;
      lastWatchedAt = item.watchedAt;
    }
  }

  if (!lastMs) return { canRewatch: true, remainingMs: 0, lastWatchedAt: null };

  const remainingMs = Math.max(0, lastMs + REWATCH_COOLDOWN_MS - nowMs);
  return { canRewatch: remainingMs === 0, remainingMs, lastWatchedAt };
}

/** Kalan bekleme süresini "X gün" olarak döndürür (0 ise boş metin). */
export function formatRewatchRemaining(remainingMs: number): string {
  if (remainingMs <= 0) return '';
  return `${Math.max(1, Math.ceil(remainingMs / (24 * 60 * 60 * 1000)))} gün`;
}

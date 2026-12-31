import type { Movie, WatchHistoryItem, Series } from '../types';

// ============================================================================
// SAF SEÇİCİ (SELECTOR) MANTIĞI — memoize edilebilir, test edilebilir.
// Sayfalar bu saf fonksiyonları useMemo ile sarar; burada React bağımlılığı yok.
// ============================================================================

export type WatchedFilterMode = 'all' | 'unwatched' | 'watched' | 'past' | 'graveyard';
export type SortMode = 'az' | 'year' | 'added' | 'rating';
export type RuntimeFilter = 'all' | 'short' | 'medium' | 'long';

export const RUNTIME_FILTER_OPTIONS: { id: RuntimeFilter; label: string }[] = [
  { id: 'all', label: 'Tümü' },
  { id: 'short', label: '≤90 dk' },
  { id: 'medium', label: '91–120 dk' },
  { id: 'long', label: '>120 dk' },
];

/** Süre filtresi: süresi bilinmeyen filmler yalnızca 'all' seçeneğinde görünür. */
export function matchesRuntimeFilter(movie: Pick<Movie, 'runtime'>, filter: RuntimeFilter): boolean {
  if (filter === 'all') return true;
  const runtime = movie.runtime;
  if (typeof runtime !== 'number' || !Number.isFinite(runtime) || runtime <= 0) return false;
  if (filter === 'short') return runtime <= 90;
  if (filter === 'medium') return runtime > 90 && runtime <= 120;
  return runtime > 120;
}

/** Films arama: sadece görünür alanlar (başlık). Boş sorgu = hepsi. */
export function movieSearchMatches(m: Movie, search: string): boolean {
  const q = search.trim().toLocaleLowerCase('tr-TR');
  if (!q) return true;
  return (m.title || '').toLocaleLowerCase('tr-TR').includes(q);
}

/** Filtre + sıralama: izleme durumu, türler (AND), arama, sıralama modu. */
export function filterAndSortMovies(
  movies: Movie[],
  watchedFilter: WatchedFilterMode,
  selectedGenres: Set<string> | ReadonlySet<string>,
  search: string,
  sortMode: SortMode,
  runtimeFilter: RuntimeFilter = 'all'
): Movie[] {
  let filtered = movies;
  // İzlenecek (watchlist): yarım bırakılanlar (abandoned) izlenecek listesine girmez.
  if (watchedFilter === 'unwatched') filtered = filtered.filter((m) => !m.watched && !m.abandoned);
  else if (watchedFilter === 'watched') filtered = filtered.filter((m) => m.watched && !m.isPastWatch);
  else if (watchedFilter === 'past') filtered = filtered.filter((m) => m.watched && m.isPastWatch);
  // Yarım Bıraktıklarım: yalnızca yarım bırakılanlar (Yarım Bırakma / DNF).
  else if (watchedFilter === 'graveyard') filtered = filtered.filter((m) => Boolean(m.abandoned));

  if (selectedGenres.size > 0) {
    filtered = filtered.filter((m) => Array.from(selectedGenres).every((g) => m.genres.includes(g)));
  }
  filtered = filtered.filter((m) => movieSearchMatches(m, search));
  filtered = filtered.filter((m) => matchesRuntimeFilter(m, runtimeFilter));

  const sorted = [...filtered];
  sorted.sort((a, b) => {
    if (sortMode === 'az') return (a.title || '').localeCompare(b.title || '', 'tr');
    if (sortMode === 'year') return (a.year || '9999').localeCompare(b.year || '9999');
    if (sortMode === 'added') return new Date(b.addedAt).getTime() - new Date(a.addedAt).getTime();
    const ra = a.watched ? (a.rating ?? -1) : -1;
    const rb = b.watched ? (b.rating ?? -1) : -1;
    return rb - ra;
  });
  return sorted;
}

// ============================================================================
// AFRİŞ (POSTER) GÖRSEL YÜKLEME YARDIMCILARI — bellek/performans dostu.
// ============================================================================

/**
 * Kırık afiş için otomatik yedek: onError'da img'yi tek seferlik yer tutucu bir
 * data-URI SVG'ye yönlendirir. DOM yapısına (placeholder kardeş var mı) bağımlı DEĞİLDİR,
 * bu yüzden her <img> üzerinde güvenle kullanılabilir. Sonsuz döngüyü dataset ile engeller.
 * Kullanım: <img onError={handleImgFallback} ... />
 */
const FALLBACK_SVG =
  "data:image/svg+xml;utf8," +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 2 3"><rect width="2" height="3" fill="#16161d"/><path d="M0.5 0.6h1v0.2h-1zM0.5 1.2h1v0.2h-1zM0.5 1.8h0.7v0.2h-0.7z" fill="#2a2a36"/></svg>'
  );

export function handleImgFallback(e: React.SyntheticEvent<HTMLImageElement>): void {
  const img = e.currentTarget;
  if (img.dataset.fallback === '1') return; // yedek de başarısız olursa tekrar deneme (sonsuz döngü yok)
  img.dataset.fallback = '1';
  img.src = FALLBACK_SVG;
}

/** Geriye dönük uyumluluk alias — eski çağrı yerleri çalışır kalsın. */
export const handlePosterError = handleImgFallback;

/**
 * TMDB afiş URL'ini "orijinal" yerine "orta" boyuta çevirir (bellek şişmesini azaltır).
 * TMDB dışı URL'ler aynen döner.
 */
export function optimizePosterUrl(url: string | null | undefined): string | undefined {
  if (!url) return undefined;
  if (url.includes('image.tmdb.org')) return url.replace('/original/', '/w500/');
  return url;
}

// ============================================================================
// İSTATİSTİK SEÇİCİ — seyrek değişen türevleri tek yerde hesapla.
// ============================================================================

/** İzlenen (geçerli) film sayısı — isPastWatch hariç. */
export function countWatchedCurrentMovies(movies: Movie[]): number {
  return movies.filter((m) => m.watched && !m.isPastWatch).length;
}

/** Eskiden izlenen film sayısı. */
export function countPastMovies(movies: Movie[]): number {
  return movies.filter((m) => m.watched && m.isPastWatch).length;
}

/** Tamamlanan dizi sayısı (tüm bölümler izlenmiş). */
export function countCompletedSeries(series: Series[]): number {
  return series.filter((s) => (s.episodes || []).length > 0 && s.episodes.every((e) => e.watched)).length;
}

/** Geçmiş kalemlerinin yıl → aylık sayımlı haritası (yıllık ısı haritası için). */
export function buildYearMonthMap(history: WatchHistoryItem[]): Map<string, number> {
  const map = new Map<string, number>();
  for (const h of history) {
    if (!h.watchedAt) continue;
    const d = new Date(h.watchedAt);
    if (isNaN(d.getTime())) continue;
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    map.set(key, (map.get(key) || 0) + 1);
  }
  return map;
}

// ============================================================================
// DİZİ + GEÇMİŞ FİLTRE SEÇİCİLERİ — SeriesPage / HistoryPage (Madde 4)
// ============================================================================

export type SeriesSortMode = 'az' | 'recent' | 'rating';
export type SeriesWatchedFilter = boolean | 'past' | null;

/** Dizinin tek bir temsili puanı: genel puan > sezon ortalaması > bölüm ortalaması. */
export function seriesRatingScore(series: Series): number {
  if (series.overallRating !== null && series.overallRating !== undefined) return series.overallRating;
  const seasonScores = Object.values(series.seasonRatings || {})
    .map((entry) => entry.rating)
    .filter((rating) => Number.isFinite(rating));
  if (seasonScores.length > 0) return seasonScores.reduce((sum, rating) => sum + rating, 0) / seasonScores.length;
  const episodeScores = series.episodes.map((episode) => episode.rating).filter((rating): rating is number => rating !== null);
  return episodeScores.length > 0
    ? episodeScores.reduce((sum, rating) => sum + rating, 0) / episodeScores.length
    : -1;
}

/**
 * Dizi filtresi + sıralaması: tamamlanma durumu, türler (AND), arama, sıralama.
 * watchedFilter: null=filtre yok, true=sadece tamamlanan, false=sadece devam eden,
 * 'past'=önceden izlenenler (Önceden sırası + puanlanmış geçmiş diziler).
 */
export function filterAndSortSeries(
  series: Series[],
  watchedFilter: SeriesWatchedFilter,
  selectedGenres: ReadonlySet<string>,
  search: string,
  sortMode: SeriesSortMode
): Series[] {
  let list = series;
  if (watchedFilter !== null) {
    list = list.filter((s) => {
      const isPast = Boolean(s.isPastWatch || s.inPastQueue);
      const isPastCompleted = Boolean(s.pastCompleted);
      const isCompleted = s.episodes.length > 0 && s.episodes.every((e) => e.watched);
      // Önceden izlenip puanlananlar artık "Tamamlananlar"de, "Önceden"de değil.
      if (watchedFilter === 'past') return isPast && !isPastCompleted;
      if (watchedFilter) return isPastCompleted || (!isPast && isCompleted);
      // İzlenecek: yarım bırakılanlar (abandoned) izlenecek listesine girmez.
      return !isPast && !isCompleted && !isPastCompleted && !s.abandoned;
    });
  }
  if (selectedGenres.size > 0) list = list.filter((s) => Array.from(selectedGenres).every((g) => s.genres.includes(g)));
  if (search.trim()) {
    const q = search.toLocaleLowerCase('tr-TR');
    list = list.filter(
      (s) =>
        s.title.toLocaleLowerCase('tr-TR').includes(q) ||
        (s.creators || []).some((c) => c.toLocaleLowerCase('tr-TR').includes(q)) ||
        (s.cast || []).some((c) => c.toLocaleLowerCase('tr-TR').includes(q))
    );
  }
  return [...list].sort((a, b) => {
    if (sortMode === 'az') return a.title.localeCompare(b.title, 'tr');
    if (sortMode === 'recent') return new Date(b.addedAt).getTime() - new Date(a.addedAt).getTime();
    return seriesRatingScore(b) - seriesRatingScore(a);
  });
}

export type HistorySortMode = 'newest' | 'oldest' | 'rating';
export type HistoryFilterType = 'all' | 'movie' | 'series';
export type HistoryViewMode = 'timeline' | 'grid' | 'past';

/** Geçmiş filtresi + sıralaması: tür, notlu, yüksek puanlı, etiket, arama, sıralama. */
export function filterAndSortHistory(
  base: WatchHistoryItem[],
  viewMode: HistoryViewMode,
  filterType: HistoryFilterType,
  onlyWithNotes: boolean,
  onlyHighRated: boolean,
  selectedTagFilter: string | null,
  search: string,
  sortMode: HistorySortMode
): WatchHistoryItem[] {
  let items = [...base];
  if (viewMode !== 'past' && filterType !== 'all') {
    items = items.filter((h) => h.kind === filterType || h.type === filterType);
  }
  if (onlyWithNotes) items = items.filter((h) => h.note && h.note.trim().length > 0);
  if (onlyHighRated) items = items.filter((h) => h.rating !== null && h.rating >= 8.5);
  if (selectedTagFilter) items = items.filter((h) => h.reviewTags && h.reviewTags.includes(selectedTagFilter));
  if (search.trim()) {
    const q = search.toLocaleLowerCase('tr-TR');
    items = items.filter(
      (h) =>
        h.title.toLocaleLowerCase('tr-TR').includes(q) ||
        (h.note && h.note.toLocaleLowerCase('tr-TR').includes(q)) ||
        (h.genres && h.genres.some((g) => g.toLocaleLowerCase('tr-TR').includes(q))) ||
        (h.reviewTags && h.reviewTags.some((t) => t.toLocaleLowerCase('tr-TR').includes(q)))
    );
  }
  items.sort((a, b) => {
    if (sortMode === 'newest') return new Date(b.ratingChangedAt || b.watchedAt).getTime() - new Date(a.ratingChangedAt || a.watchedAt).getTime();
    if (sortMode === 'oldest') return new Date(a.ratingChangedAt || a.watchedAt).getTime() - new Date(b.ratingChangedAt || b.watchedAt).getTime();
    if (sortMode === 'rating') return (b.rating ?? -1) - (a.rating ?? -1);
    return 0;
  });
  return items;
}

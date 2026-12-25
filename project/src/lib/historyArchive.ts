import type { Movie, Series, WatchHistoryItem } from '../types';
import type {
  ArchivedActivity,
  ArchivedScopeStats,
  ArchivedStats,
  ArchivedTopItem,
  ArchivedYearStats,
} from '../types/appState';
import { localDayKey } from './utils';
import { countSeriesSeasons, getBulkScopeCredit } from './bulkCreditPolicy';

/** Arşive taşınma yaşı (gün). */
export const HISTORY_ARCHIVE_AFTER_DAYS = 365;

const DAY_MS = 24 * 60 * 60 * 1000;

/** Yıllık arşiv hatırlatmasının tekrar aralığı. */
export const HISTORY_ARCHIVE_PROMPT_INTERVAL_DAYS = 365;

export function getHistoryArchiveCutoff(now: Date = new Date()): string {
  return new Date(now.getTime() - HISTORY_ARCHIVE_AFTER_DAYS * DAY_MS).toISOString();
}

export interface ArchivablePreviewTopItem {
  id: string;
  title: string;
  rating: number;
  watchedAt: string;
  kind: 'movie' | 'series';
  year?: string;
}

export interface ArchivableHistoryPreview {
  count: number;
  oldest: string | null;
  /** Yıl bazlı arşivlenecek kayıt sayıları (yeniden eskiye). */
  years: { year: number; count: number }[];
  /** Arşive taşınacak en yüksek puanlı kayıtlar (en fazla 5). */
  topRated: ArchivablePreviewTopItem[];
}

/**
 * Arşivlenecek kayıtların önizlemesi.
 * `buildHistoryArchive` ile aynı tarih koşullarını kullanır: geçerli tarih,
 * 2010'dan sonra ve cutoff'tan eski. Yeniden izleme zinciriyle korunacak
 * kayıtlar burada ayrıca elenmez (üst sınır verir).
 */
export function getArchivableHistoryPreview(
  history: WatchHistoryItem[],
  cutoffIso: string = getHistoryArchiveCutoff(),
): ArchivableHistoryPreview {
  const cutoff = asTimestamp(cutoffIso);
  if (isNaN(cutoff)) return { count: 0, oldest: null, years: [], topRated: [] };
  let count = 0;
  let oldest: string | null = null;
  const yearCounts = new Map<number, number>();
  const rated: ArchivablePreviewTopItem[] = [];
  for (const item of history) {
    const ts = asTimestamp(item.watchedAt);
    if (isNaN(ts) || ts <= 1262304000000 || ts >= cutoff) continue;
    count++;
    if (!oldest || ts < asTimestamp(oldest)) oldest = item.watchedAt;
    const year = new Date(ts).getFullYear();
    if (Number.isFinite(year)) yearCounts.set(year, (yearCounts.get(year) || 0) + 1);
    if (item.rating != null) {
      rated.push({
        id: item.id,
        title: item.title,
        rating: item.rating,
        watchedAt: item.watchedAt,
        kind: item.kind === 'series' || item.type === 'series' ? 'series' : 'movie',
        year: item.year,
      });
    }
  }
  rated.sort((a, b) => b.rating - a.rating || asTimestamp(b.watchedAt) - asTimestamp(a.watchedAt));
  const years = Array.from(yearCounts.entries())
    .map(([year, yearCount]) => ({ year, count: yearCount }))
    .sort((a, b) => b.year - a.year);
  return { count, oldest, years, topRated: rated.slice(0, 5) };
}

/** Arşivlenecek kayıt sayısı (yıllık hatırlatma kapısı için). */
export function countArchivableHistory(
  history: WatchHistoryItem[],
  cutoffIso: string = getHistoryArchiveCutoff(),
): number {
  return getArchivableHistoryPreview(history, cutoffIso).count;
}

export function emptyArchivedScope(): ArchivedScopeStats {
  return {
    movieEntries: 0,
    seriesEntries: 0,
    uniqueSeriesIds: [],
    rewatchCount: 0,
    bulkRuntimeMinutes: 0,
    ratings: {},
    ratingSum: 0,
    ratingCount: 0,
    movieRatingSum: 0,
    movieRatingCount: 0,
    taggedItems: 0,
    genreMovie: {},
    genreSeries: {},
    seriesScores: {},
    dayOfWeek: new Array(7).fill(0),
    timeBuckets: { morning: 0, afternoon: 0, evening: 0, night: 0 },
    notesCount: 0,
    noteWords: 0,
    reviewTags: {},
    criteria: {},
    busiestDay: { date: '-', count: 0 },
    maxStreakEver: 0,
  };
}

export function emptyArchivedActivity(): ArchivedActivity {
  return {
    tens: 0,
    nines: 0,
    low3: 0,
    low2: 0,
    rated: 0,
    ratedWithNote: 0,
    noted: 0,
    epicNotes: 0,
    emptyNotes: 0,
    trashNotes: 0,
    capsNotes: 0,
    nightOwl: 0,
    weekendWatcher: 0,
    newYearLonely: 0,
    lightSpeed: 0,
    morningSweet: 0,
    nostalgia: 0,
    movieRated: 0,
    movieHasTen: false,
    seriesBulkCount: 0,
    marathonDays: 0,
    maxSeriesDay: 0,
    maxWeekendMovies: 0,
    caveman: 0,
    maxLoyalty: 0,
    maxGap: 0,
    couchPotatoDays: 0,
    uniqueRatings: [],
    movieGenreCounts: { action: 0, comedy: 0, drama: 0, horror: 0, scifi: 0 },
    seriesGenreCounts: { action: 0, comedy: 0, drama: 0, horror: 0, scifi: 0 },
    uniqueGenres: [],
    maxMovieDayStreak: 0,
    maxSeriesDayStreak: 0,
    shortDayProfit: 0,
    totalWatch: 0,
    moviesHistory: 0,
    seriesHistory: 0,
    rewatchCount: 0,
  };
}

export function emptyArchivedStats(cutoff: string, lastArchivedAt: string): ArchivedStats {
  return {
    version: 1,
    cutoff,
    years: {},
    activity: emptyArchivedActivity(),
    lastArchivedAt,
  };
}

function asTimestamp(value: string | null | undefined): number {
  if (!value) return NaN;
  return new Date(value).getTime();
}

/** Geçmiş kaydının "önceden izlenen" olup olmadığını kütüphaneyle birlikte çözer. */
export function resolveHistoryPast(
  item: WatchHistoryItem,
  movies: Movie[],
  series: Series[],
): boolean {
  if (item.isPastWatch) return true;
  if (item.kind === 'movie' || item.type === 'movie') {
    const movie = movies.find((m) => m.id === (item.itemId || item.id));
    if (movie?.isPastWatch) return true;
  }
  if (item.kind === 'series' || item.type === 'series') {
    const show = series.find((s) => s.id === (item.seriesId || item.itemId || item.id));
    if (show?.isPastWatch) return true;
  }
  return false;
}

function addNumber(target: Record<string, number>, key: string, amount: number): void {
  target[key] = (target[key] || 0) + amount;
}

function addGenre(
  target: Record<string, { count: number; ratingSum: number; ratedCount: number }>,
  genre: string,
  rating: number | null,
): void {
  const entry = target[genre] || { count: 0, ratingSum: 0, ratedCount: 0 };
  entry.count++;
  if (rating !== null && rating !== undefined) {
    entry.ratingSum += rating;
    entry.ratedCount++;
  }
  target[genre] = entry;
}

function addTag(
  target: Record<string, { count: number; ratingSum: number; ratedCount: number }>,
  tag: string,
  rating: number | null,
): void {
  const entry = target[tag] || { count: 0, ratingSum: 0, ratedCount: 0 };
  entry.count++;
  if (rating !== null && rating !== undefined) {
    entry.ratingSum += rating;
    entry.ratedCount++;
  }
  target[tag] = entry;
}

function mergeGenreMap(
  target: Record<string, { count: number; ratingSum: number; ratedCount: number }>,
  source: Record<string, { count: number; ratingSum: number; ratedCount: number }>,
): void {
  for (const [genre, value] of Object.entries(source)) {
    const entry = target[genre] || { count: 0, ratingSum: 0, ratedCount: 0 };
    entry.count += value.count;
    entry.ratingSum += value.ratingSum;
    entry.ratedCount += value.ratedCount;
    target[genre] = entry;
  }
}

function mergeUniqueStrings(a: string[], b: string[]): string[] {
  return Array.from(new Set([...a, ...b]));
}

function mergeUniqueNumbers(a: number[], b: number[]): number[] {
  return Array.from(new Set([...a, ...b]));
}

function pickLaterIso(a: string | undefined | null, b: string | undefined | null): string | undefined {
  const ta = a ? asTimestamp(a) : NaN;
  const tb = b ? asTimestamp(b) : NaN;
  if (isNaN(ta) && isNaN(tb)) return undefined;
  if (isNaN(ta)) return b || undefined;
  if (isNaN(tb)) return a || undefined;
  return tb >= ta ? b || a || undefined : a || b || undefined;
}

/** Arşivlenen normal kayıtlardan son film izleme tarihlerini çıkarır. */
function computeArchivedLastNormalWatches(
  items: WatchHistoryItem[],
  movies: Movie[],
  series: Series[],
): { lastNormalWatchAt?: string; lastNormalWatchByMovie?: Record<string, string> } {
  let latest: string | undefined;
  const byMovie: Record<string, string> = {};
  for (const item of items) {
    if (resolveHistoryPast(item, movies, series)) continue;
    const ts = asTimestamp(item.watchedAt);
    if (isNaN(ts)) continue;
    latest = pickLaterIso(latest, item.watchedAt);
    if (item.kind === 'movie' || item.type === 'movie') {
      const movieId = item.itemId || item.id;
      const later = pickLaterIso(byMovie[movieId], item.watchedAt);
      if (later) byMovie[movieId] = later;
    }
  }
  return {
    ...(latest ? { lastNormalWatchAt: latest } : {}),
    ...(Object.keys(byMovie).length > 0 ? { lastNormalWatchByMovie: byMovie } : {}),
  };
}

function formatDay(value: string): string {
  return new Date(value).toLocaleDateString('tr-TR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

function maxConsecutiveDays(dates: Iterable<string>): number {
  const unique = Array.from(new Set(dates)).sort();
  let max = 0;
  let current = 0;
  for (let i = 0; i < unique.length; i++) {
    if (i === 0) {
      current = 1;
      max = 1;
      continue;
    }
    const diff = Math.round((new Date(unique[i]).getTime() - new Date(unique[i - 1]).getTime()) / DAY_MS);
    current = diff === 1 ? current + 1 : 1;
    if (current > max) max = current;
  }
  return max;
}

/** İstatistik motorundaki dizi puanı kuralını arşiv için uygular. */
function resolveSeriesScore(
  sid: string,
  history: WatchHistoryItem[],
  seriesById: Map<string, Series>,
): number | null {
  const show = seriesById.get(sid);
  const historyScores = history
    .filter((h) => (h.seriesId || h.itemId || h.id) === sid && h.rating !== null)
    .map((h) => h.rating as number)
    .filter((r) => Number.isFinite(r));

  if (show) {
    if (show.overallRating !== null && show.overallRating !== undefined) return show.overallRating;
    const seasonScores = Object.values(show.seasonRatings || {})
      .map((r) => r.rating)
      .filter((r) => Number.isFinite(r));
    if (seasonScores.length > 0) {
      return seasonScores.reduce((sum, r) => sum + r, 0) / seasonScores.length;
    }
    const episodeScores = show.episodes
      .map((e) => e.rating)
      .filter((r): r is number => r !== null && Number.isFinite(r));
    if (episodeScores.length > 0) {
      return episodeScores.reduce((sum, r) => sum + r, 0) / episodeScores.length;
    }
  }

  if (historyScores.length > 0) {
    return historyScores.reduce((sum, r) => sum + r, 0) / historyScores.length;
  }
  return null;
}

interface ScopeAccumulator {
  scope: ArchivedScopeStats;
  seriesSeen: Set<string>;
  days: Set<string>;
  dayCounts: Map<string, number>;
}

function createScopeAccumulator(): ScopeAccumulator {
  return {
    scope: emptyArchivedScope(),
    seriesSeen: new Set(),
    days: new Set(),
    dayCounts: new Map(),
  };
}

function addToScope(
  acc: ScopeAccumulator,
  item: WatchHistoryItem,
  seriesById: Map<string, Series>,
): void {
  const scope = acc.scope;
  const isMovie = item.kind === 'movie' || item.type === 'movie';
  const isSeries = item.kind === 'series' || item.type === 'series';
  const rating = item.rating;

  if (isMovie) scope.movieEntries++;
  if (isSeries) scope.seriesEntries++;
  if (item.isRewatch) scope.rewatchCount++;

  if (isMovie) {
    (item.genres || []).forEach((genre) => addGenre(scope.genreMovie, genre, rating));
  }

  if (isSeries) {
    const sid = item.seriesId || item.itemId || item.id;
    if (sid && !acc.seriesSeen.has(sid)) {
      acc.seriesSeen.add(sid);
      scope.uniqueSeriesIds.push(sid);
      (item.genres || []).forEach((genre) => addGenre(scope.genreSeries, genre, rating));
      const score = resolveSeriesScore(sid, [item], seriesById);
      if (score !== null) scope.seriesScores[sid] = score;
    }
  }

  if (rating !== null && rating !== undefined) {
    addNumber(scope.ratings, String(rating), 1);
    scope.ratingSum += rating;
    scope.ratingCount++;
    if (isMovie) {
      scope.movieRatingSum += rating;
      scope.movieRatingCount++;
    }
  }

  if (item.bulkRating && item.bulkRuntimeMinutes) {
    scope.bulkRuntimeMinutes += item.bulkRuntimeMinutes;
  }

  if (!item.bulkRating && item.watchedAt) {
    const ts = new Date(item.watchedAt);
    const dow = ts.getDay();
    if (!isNaN(dow)) scope.dayOfWeek[dow]++;
    const hr = ts.getHours();
    if (hr >= 6 && hr < 12) scope.timeBuckets.morning++;
    else if (hr >= 12 && hr < 18) scope.timeBuckets.afternoon++;
    else if (hr >= 18 && hr <= 23) scope.timeBuckets.evening++;
    else scope.timeBuckets.night++;

    const day = localDayKey(item.watchedAt);
    acc.days.add(day);
    acc.dayCounts.set(day, (acc.dayCounts.get(day) || 0) + 1);
  }

  const note = item.note?.trim() ?? '';
  if (note.length > 0) {
    scope.notesCount++;
    scope.noteWords += note.split(/\s+/).filter(Boolean).length;
  }

  if ((item.reviewTags || []).length > 0) scope.taggedItems++;
  (item.reviewTags || []).forEach((tag) => addTag(scope.reviewTags, tag, rating));

  if (item.detailedRating) {
    Object.entries(item.detailedRating).forEach(([critId, value]) => {
      const num = Number(value);
      if (isNaN(num)) return;
      const entry = scope.criteria[critId] || { sum: 0, count: 0 };
      entry.sum += num;
      entry.count++;
      scope.criteria[critId] = entry;
    });
  }
}

function finalizeScope(acc: ScopeAccumulator): ArchivedScopeStats {
  const scope = acc.scope;
  let busiest = { date: '-', count: 0 };
  acc.dayCounts.forEach((count, date) => {
    if (count > busiest.count) busiest = { date: formatDay(date), count };
  });
  scope.busiestDay = busiest;
  scope.maxStreakEver = maxConsecutiveDays(acc.days);
  return scope;
}

function toTopItem(item: WatchHistoryItem): ArchivedTopItem {
  return {
    id: item.id,
    itemId: item.itemId,
    seriesId: item.seriesId,
    kind: item.kind,
    type: item.type,
    title: item.title,
    rating: item.rating,
    watchedAt: item.watchedAt,
    year: item.year,
    genres: item.genres,
    isPastWatch: item.isPastWatch,
  };
}

function topForYear(items: WatchHistoryItem[]): ArchivedTopItem[] {
  const seen = new Set<string>();
  return [...items]
    .filter((item) => item.rating !== null && item.rating !== undefined)
    .sort((a, b) => {
      const ratingDiff = (b.rating || 0) - (a.rating || 0);
      if (ratingDiff !== 0) return ratingDiff;
      return new Date(b.watchedAt).getTime() - new Date(a.watchedAt).getTime();
    })
    .filter((item) => {
      const key = item.kind === 'series' || item.type === 'series'
        ? `series_${item.seriesId || item.itemId || item.title}`
        : `movie_${item.itemId || item.id}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, 6)
    .map(toTopItem);
}

/**
 * Arşivlenen kayıtların başarım sayaçlarını üretir.
 * `applyAchievements` içindeki geçmiş döngüsünün arşiv karşılığıdır; yalnız
 * geçmişten türetilen sayaçları hesaplar (kütüphane sayaçları canlı kalır).
 */
export function computeArchivedActivity(
  items: WatchHistoryItem[],
  movies: Movie[],
  series: Series[],
): ArchivedActivity {
  const activity = emptyArchivedActivity();
  const movieById = new Map(movies.map((m) => [m.id, m]));
  const seriesById = new Map(series.map((s) => [s.id, s]));

  const uniqueRatings = new Set<number>();
  const uniqueGenres = new Set<string>();
  const movieDays = new Set<string>();
  const seriesDays = new Set<string>();
  const allBulkFreeDayCounts: Record<string, number> = {};
  const seriesBulkFreeDayCounts: Record<string, number> = {};
  const movieDayCounts: Record<string, number> = {};
  const movieWeekendCounts: Record<string, number> = {};
  const loyaltyDaysBySeries: Record<string, Set<string>> = {};
  const watchTimesBySeries: Record<string, number[]> = {};
  const couchPotatoDayMinutes: Record<string, number> = {};
  const movieGenreCounts = { action: 0, comedy: 0, drama: 0, horror: 0, scifi: 0 };
  const seriesGenreIds = {
    action: new Set<string>(),
    comedy: new Set<string>(),
    drama: new Set<string>(),
    horror: new Set<string>(),
    scifi: new Set<string>(),
  };

  for (const item of items) {
    const ts = new Date(item.watchedAt);
    if (isNaN(ts.getTime())) continue;
    const day = localDayKey(item.watchedAt);
    const isMovie = item.kind === 'movie' || item.type === 'movie';
    const isSeries = item.kind === 'series' || item.type === 'series';
    const rating = item.originalRating ?? item.rating;
    const note = item.note ?? '';
    const noteLen = note.trim().length;
    const bulk = Boolean(item.bulkRating);
    const hr = ts.getHours();
    const dow = ts.getDay();
    const isFirstRating = item.previousRating == null;

    if (item.genres) for (const g of item.genres) uniqueGenres.add(g);

    if (isFirstRating && rating !== null && rating !== undefined) {
      activity.rated++;
      uniqueRatings.add(rating);
      if (rating === 10) activity.tens++;
      if (rating === 9 || rating === 9.5) activity.nines++;
      if (rating <= 3) activity.low3++;
      if (rating <= 2) activity.low2++;
      if (noteLen > 0) activity.ratedWithNote++;
    }
    if (noteLen > 0) activity.noted++;
    if (noteLen >= 5000) activity.epicNotes++;
    if (noteLen === 0) activity.emptyNotes++;
    if (rating !== null && rating !== undefined && rating < 3 && noteLen >= 500) activity.trashNotes++;
    if (noteLen >= 5) {
      const n = note.trim();
      if (/[a-zA-ZğüşöçİĞÜŞÖÇ]/.test(n) && n === n.toLocaleUpperCase('tr-TR')) activity.capsNotes++;
    }

    if (!bulk) {
      if (hr >= 0 && hr < 5) activity.nightOwl++;
      if (dow === 0 || dow === 6) activity.weekendWatcher++;
      if (
        (ts.getMonth() === 11 && ts.getDate() === 31 && hr >= 20) ||
        (ts.getMonth() === 0 && ts.getDate() === 1 && hr <= 4)
      ) {
        activity.newYearLonely++;
      }
      allBulkFreeDayCounts[day] = (allBulkFreeDayCounts[day] || 0) + 1;
      if (isSeries) {
        seriesBulkFreeDayCounts[day] = (seriesBulkFreeDayCounts[day] || 0) + 1;
        activity.seriesBulkCount++;
      }
    } else if (isSeries) {
      // Toplu puanlama kapsam kredisi: sezon=1, dizi=min(sezon sayisi, 5).
      const sid = item.seriesId || item.itemId || item.id;
      activity.seriesBulkCount += getBulkScopeCredit(item.ratingScope, countSeriesSeasons(seriesById.get(sid)));
    }

    if (item.genres) {
      let gAction = false, gComedy = false, gDrama = false, gHorror = false, gScifi = false;
      for (const g of item.genres) {
        const tr = g.toLocaleLowerCase('tr-TR');
        const en = g.toLowerCase();
        if (!gAction && (tr.includes('aksiyon') || en.includes('action'))) gAction = true;
        if (!gComedy && (tr.includes('komedi') || en.includes('comedy'))) gComedy = true;
        if (!gDrama && (tr.includes('dram') || en.includes('drama'))) gDrama = true;
        if (!gHorror && (tr.includes('korku') || en.includes('horror'))) gHorror = true;
        if (!gScifi && (tr.includes('bilim kurgu') || tr.includes('bilimkurgu') || en.includes('sci-fi') || en.includes('scifi'))) gScifi = true;
      }
      if (isMovie) {
        if (gAction) movieGenreCounts.action++;
        if (gComedy) movieGenreCounts.comedy++;
        if (gDrama) movieGenreCounts.drama++;
        if (gHorror) movieGenreCounts.horror++;
        if (gScifi) movieGenreCounts.scifi++;
      }
      if (isSeries) {
        const sid = item.seriesId || item.itemId || item.id;
        if (gAction) seriesGenreIds.action.add(sid);
        if (gComedy) seriesGenreIds.comedy.add(sid);
        if (gDrama) seriesGenreIds.drama.add(sid);
        if (gHorror) seriesGenreIds.horror.add(sid);
        if (gScifi) seriesGenreIds.scifi.add(sid);
      }
    }

    if (isMovie) {
      movieDays.add(day);
      movieDayCounts[day] = (movieDayCounts[day] || 0) + 1;
      if (isFirstRating && rating !== null && rating !== undefined) activity.movieRated++;
      if (isFirstRating && rating === 10) activity.movieHasTen = true;
      if (hr >= 6 && hr < 9) activity.morningSweet++;
      if (item.year && parseInt(item.year) <= 1980) activity.nostalgia++;
      if (dow === 0 || dow === 6) {
        const sat = new Date(ts.getFullYear(), ts.getMonth(), ts.getDate() - (dow === 0 ? 1 : 0));
        const k = `${sat.getFullYear()}-${String(sat.getMonth() + 1).padStart(2, '0')}-${String(sat.getDate()).padStart(2, '0')}`;
        movieWeekendCounts[k] = (movieWeekendCounts[k] || 0) + 1;
      }
      const movie = movieById.get(item.itemId || item.id);
      const mins = item.actualRuntime || movie?.actualRuntime || movie?.runtime;
      if (mins) couchPotatoDayMinutes[day] = (couchPotatoDayMinutes[day] || 0) + mins;
      if (rating !== null && rating !== undefined && movie?.addedAt) {
        const addTime = new Date(movie.addedAt).getTime();
        const watchTime = ts.getTime();
        if (!isNaN(addTime) && addTime > 1262304000000 && (watchTime - addTime) / 3600000 <= 24 && watchTime - addTime >= 0) {
          activity.lightSpeed++;
        }
      }
    }

    if (isSeries) {
      seriesDays.add(day);
      const sid = item.seriesId || item.itemId || item.id;
      if (!loyaltyDaysBySeries[sid]) loyaltyDaysBySeries[sid] = new Set();
      loyaltyDaysBySeries[sid].add(day);
      if (!watchTimesBySeries[sid]) watchTimesBySeries[sid] = [];
      watchTimesBySeries[sid].push(ts.getTime());
      if (rating !== null && rating !== undefined) {
        const show = seriesById.get(sid);
        if (show?.addedAt) {
          const addTime = new Date(show.addedAt).getTime();
          const watchTime = ts.getTime();
          if (!isNaN(addTime) && addTime > 1262304000000 && (watchTime - addTime) / 3600000 <= 24 && watchTime - addTime >= 0) {
            activity.lightSpeed++;
          }
        }
      }
    }
  }

  activity.marathonDays = Object.values(allBulkFreeDayCounts).filter((c) => c >= 3).length;
  activity.maxSeriesDay = Math.max(0, ...Object.values(seriesBulkFreeDayCounts));
  activity.maxWeekendMovies = Math.max(0, ...Object.values(movieWeekendCounts));
  activity.uniqueRatings = Array.from(uniqueRatings);
  activity.uniqueGenres = Array.from(uniqueGenres);
  activity.couchPotatoDays = Object.values(couchPotatoDayMinutes).filter((m) => m > 300).length;
  activity.movieGenreCounts = movieGenreCounts;
  activity.seriesGenreCounts = {
    action: seriesGenreIds.action.size,
    comedy: seriesGenreIds.comedy.size,
    drama: seriesGenreIds.drama.size,
    horror: seriesGenreIds.horror.size,
    scifi: seriesGenreIds.scifi.size,
  };
  activity.shortDayProfit = Object.values(movieDayCounts).filter((c) => c >= 3).length;
  activity.maxMovieDayStreak = maxConsecutiveDays(movieDays);
  activity.maxSeriesDayStreak = maxConsecutiveDays(seriesDays);
  activity.totalWatch = items.length;
  activity.moviesHistory = items.filter((h) => h.kind === 'movie' || h.type === 'movie').length;
  activity.seriesHistory = items.filter((h) => h.kind === 'series' || h.type === 'series').length;
  activity.rewatchCount = items.filter((h) => h.isRewatch).length;

  const qualifying = Object.keys(allBulkFreeDayCounts).filter((d) => allBulkFreeDayCounts[d] >= 5).sort();
  let streak = 0;
  for (let i = 0; i < qualifying.length; i++) {
    if (i === 0) {
      streak = 1;
      activity.caveman = 1;
      continue;
    }
    const diff = Math.round((new Date(qualifying[i]).getTime() - new Date(qualifying[i - 1]).getTime()) / DAY_MS);
    streak = diff === 1 ? streak + 1 : 1;
    if (streak > activity.caveman) activity.caveman = streak;
  }

  for (const daySet of Object.values(loyaltyDaysBySeries)) {
    const maxForSeries = maxConsecutiveDays(daySet);
    if (maxForSeries > activity.maxLoyalty) activity.maxLoyalty = maxForSeries;
  }
  for (const times of Object.values(watchTimesBySeries)) {
    const sorted = [...times].sort((a, b) => a - b);
    for (let i = 1; i < sorted.length; i++) {
      const gap = Math.max(0, (sorted[i] - sorted[i - 1]) / DAY_MS);
      if (gap > activity.maxGap) activity.maxGap = gap;
    }
  }
  activity.maxGap = Math.floor(activity.maxGap);

  return activity;
}

function mergeActivity(target: ArchivedActivity, source: ArchivedActivity): ArchivedActivity {
  const addKeys = [
    'tens', 'nines', 'low3', 'low2', 'rated', 'ratedWithNote', 'noted', 'epicNotes',
    'emptyNotes', 'trashNotes', 'capsNotes', 'nightOwl', 'weekendWatcher',
    'newYearLonely', 'lightSpeed', 'morningSweet', 'nostalgia', 'movieRated',
    'seriesBulkCount', 'couchPotatoDays', 'totalWatch', 'moviesHistory',
    'seriesHistory', 'rewatchCount', 'marathonDays', 'shortDayProfit',
  ] as const;
  for (const key of addKeys) target[key] += source[key];

  const maxKeys = [
    'maxSeriesDay', 'maxWeekendMovies', 'caveman', 'maxLoyalty',
    'maxGap', 'maxMovieDayStreak', 'maxSeriesDayStreak',
  ] as const;
  for (const key of maxKeys) target[key] = Math.max(target[key], source[key]);

  target.movieHasTen = target.movieHasTen || source.movieHasTen;
  target.uniqueRatings = mergeUniqueNumbers(target.uniqueRatings, source.uniqueRatings);
  target.uniqueGenres = mergeUniqueStrings(target.uniqueGenres, source.uniqueGenres);
  for (const key of ['action', 'comedy', 'drama', 'horror', 'scifi'] as const) {
    target.movieGenreCounts[key] += source.movieGenreCounts[key];
    target.seriesGenreCounts[key] += source.seriesGenreCounts[key];
  }
  return target;
}

function mergeScope(target: ArchivedScopeStats, source: ArchivedScopeStats): ArchivedScopeStats {
  target.movieEntries += source.movieEntries;
  target.seriesEntries += source.seriesEntries;
  target.rewatchCount += source.rewatchCount;
  target.bulkRuntimeMinutes += source.bulkRuntimeMinutes;
  target.ratingSum += source.ratingSum;
  target.ratingCount += source.ratingCount;
  target.movieRatingSum += source.movieRatingSum;
  target.movieRatingCount += source.movieRatingCount;
  target.taggedItems += source.taggedItems;
  target.notesCount += source.notesCount;
  target.noteWords += source.noteWords;
  target.maxStreakEver = Math.max(target.maxStreakEver, source.maxStreakEver);
  if (source.busiestDay.count > target.busiestDay.count) target.busiestDay = source.busiestDay;
  target.uniqueSeriesIds = mergeUniqueStrings(target.uniqueSeriesIds, source.uniqueSeriesIds);
  for (let i = 0; i < 7; i++) target.dayOfWeek[i] = (target.dayOfWeek[i] || 0) + (source.dayOfWeek[i] || 0);
  target.timeBuckets.morning += source.timeBuckets.morning;
  target.timeBuckets.afternoon += source.timeBuckets.afternoon;
  target.timeBuckets.evening += source.timeBuckets.evening;
  target.timeBuckets.night += source.timeBuckets.night;
  for (const [rating, count] of Object.entries(source.ratings)) addNumber(target.ratings, rating, count);
  mergeGenreMap(target.genreMovie, source.genreMovie);
  mergeGenreMap(target.genreSeries, source.genreSeries);
  for (const [sid, score] of Object.entries(source.seriesScores)) {
    if (target.seriesScores[sid] === undefined) target.seriesScores[sid] = score;
  }
  for (const [tag, value] of Object.entries(source.reviewTags)) {
    const entry = target.reviewTags[tag] || { count: 0, ratingSum: 0, ratedCount: 0 };
    entry.count += value.count;
    entry.ratingSum += value.ratingSum;
    entry.ratedCount += value.ratedCount;
    target.reviewTags[tag] = entry;
  }
  for (const [critId, value] of Object.entries(source.criteria)) {
    const entry = target.criteria[critId] || { sum: 0, count: 0 };
    entry.sum += value.sum;
    entry.count += value.count;
    target.criteria[critId] = entry;
  }
  return target;
}

function mergeTopItems(a: ArchivedTopItem[], b: ArchivedTopItem[]): ArchivedTopItem[] {
  const seen = new Set<string>();
  return [...a, ...b]
    .filter((item) => {
      const key = item.kind === 'series' ? `series_${item.seriesId || item.itemId || item.title}` : `movie_${item.itemId || item.id}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .sort((left, right) => {
      const ratingDiff = (right.rating || 0) - (left.rating || 0);
      if (ratingDiff !== 0) return ratingDiff;
      return new Date(right.watchedAt).getTime() - new Date(left.watchedAt).getTime();
    })
    .slice(0, 6);
}

function cloneScope(scope: ArchivedScopeStats): ArchivedScopeStats {
  return JSON.parse(JSON.stringify(scope)) as ArchivedScopeStats;
}

function cloneActivity(activity: ArchivedActivity): ArchivedActivity {
  return JSON.parse(JSON.stringify(activity)) as ArchivedActivity;
}

function mergeArchivedStats(
  existing: ArchivedStats | null | undefined,
  incoming: ArchivedStats,
): ArchivedStats {
  if (!existing || existing.version !== 1) return incoming;
  const years: Record<string, ArchivedYearStats> = { ...existing.years };
  for (const [yearKey, incomingYear] of Object.entries(incoming.years)) {
    const current = years[yearKey];
    if (!current) {
      years[yearKey] = incomingYear;
      continue;
    }
    years[yearKey] = {
      year: current.year,
      current: mergeScope(cloneScope(current.current), incomingYear.current),
      past: mergeScope(cloneScope(current.past), incomingYear.past),
      topRated: mergeTopItems(current.topRated, incomingYear.topRated),
    };
  }
  const mergedArchivedIds = Array.from(new Set([
    ...(existing.archivedIds ?? []),
    ...(incoming.archivedIds ?? []),
  ]));
  const mergedLastNormalWatchAt = pickLaterIso(existing.lastNormalWatchAt, incoming.lastNormalWatchAt);
  const mergedLastByMovie: Record<string, string> = { ...(existing.lastNormalWatchByMovie ?? {}) };
  for (const [movieId, at] of Object.entries(incoming.lastNormalWatchByMovie ?? {})) {
    const later = pickLaterIso(mergedLastByMovie[movieId], at);
    if (later) mergedLastByMovie[movieId] = later;
  }
  return {
    version: 1,
    cutoff: incoming.cutoff > existing.cutoff ? incoming.cutoff : existing.cutoff,
    years,
    activity: mergeActivity(cloneActivity(existing.activity), incoming.activity),
    lastArchivedAt: incoming.lastArchivedAt,
    ...(mergedArchivedIds.length > 0 ? { archivedIds: mergedArchivedIds } : {}),
    archiveEpoch: Math.max(existing.archiveEpoch ?? 0, incoming.archiveEpoch ?? 0),
    ...(mergedLastNormalWatchAt ? { lastNormalWatchAt: mergedLastNormalWatchAt } : {}),
    ...(Object.keys(mergedLastByMovie).length > 0 ? { lastNormalWatchByMovie: mergedLastByMovie } : {}),
  };
}

export interface BuildHistoryArchiveResult {
  keptHistory: WatchHistoryItem[];
  archivedStats: ArchivedStats;
  archivedCount: number;
}

/**
 * 365 günden eski kayıtları özetler ve geçmişten çıkarır.
 *
 * - Geçersiz tarihli kayıtlar KORUNUR.
 * - Kalan bir kayıt `rewatchOfId` ile eski bir kayda bağlıysa o kayıt KORUNUR.
 * - Aynı cutoff ile ikinci çağrı idempotenttir.
 */
export function buildHistoryArchive(
  history: WatchHistoryItem[],
  movies: Movie[],
  series: Series[],
  cutoffIso: string,
  existing?: ArchivedStats | null,
  nowIso: string = new Date().toISOString(),
): BuildHistoryArchiveResult {
  const cutoff = asTimestamp(cutoffIso);
  const oldItems: WatchHistoryItem[] = [];
  const keptHistory: WatchHistoryItem[] = [];

  for (const item of history) {
    const ts = asTimestamp(item.watchedAt);
    if (!isNaN(ts) && ts > 1262304000000 && ts < cutoff) oldItems.push(item);
    else keptHistory.push(item);
  }

  // Daha önce arşivlenmiş kayıtları yeniden özetlemeyiz; aksi halde toplamlar
  // (özellikle bulut birleştirmelerinde) iki kez sayılır.
  const alreadyArchivedIds = new Set(existing?.archivedIds ?? []);

  // Kalan kayıtların bağlı olduğu eski tekrar izleme kayıtları dangling kalmasın.
  const keepIds = new Set<string>();
  for (const item of keptHistory) {
    if (item.rewatchOfId) keepIds.add(item.rewatchOfId);
  }
  const actuallyArchived: WatchHistoryItem[] = [];
  for (const item of oldItems) {
    // Zaten özete dahil edilmiş kayıt ne yeniden özetlenir ne de canlıya döner.
    if (alreadyArchivedIds.has(item.id)) continue;
    if (keepIds.has(item.id)) keptHistory.push(item);
    else actuallyArchived.push(item);
  }

  const yearBuckets = new Map<number, WatchHistoryItem[]>();
  for (const item of actuallyArchived) {
    const year = new Date(item.watchedAt).getFullYear();
    if (!Number.isFinite(year)) continue;
    const list = yearBuckets.get(year) || [];
    list.push(item);
    yearBuckets.set(year, list);
  }

  const seriesById = new Map(series.map((s) => [s.id, s]));
  const years: Record<string, ArchivedYearStats> = {};
  for (const [year, items] of yearBuckets) {
    const currentAcc = createScopeAccumulator();
    const pastAcc = createScopeAccumulator();
    for (const item of items) {
      const isPast = resolveHistoryPast(item, movies, series);
      addToScope(isPast ? pastAcc : currentAcc, item, seriesById);
    }
    years[String(year)] = {
      year,
      current: finalizeScope(currentAcc),
      past: finalizeScope(pastAcc),
      topRated: topForYear(items),
    };
  }

  const incoming: ArchivedStats = {
    version: 1,
    cutoff: cutoffIso,
    years,
    activity: computeArchivedActivity(
      actuallyArchived.filter((item) => !resolveHistoryPast(item, movies, series)),
      movies,
      series,
    ),
    lastArchivedAt: nowIso,
    archivedIds: actuallyArchived.map((item) => item.id),
    archiveEpoch: (existing?.archiveEpoch ?? 0) + (actuallyArchived.length > 0 || !existing ? 1 : 0),
    ...computeArchivedLastNormalWatches(actuallyArchived, movies, series),
  };

  return {
    keptHistory,
    archivedStats: mergeArchivedStats(existing, incoming),
    archivedCount: actuallyArchived.length,
  };
}

/** Geçmiş kayıtlarını arşiv kesim tarihine göre süzer (senkron birleştirme). */
export function filterHistoryByCutoff(
  history: WatchHistoryItem[],
  cutoff?: string,
): WatchHistoryItem[] {
  if (!cutoff) return history;
  const cutoffMs = asTimestamp(cutoff);
  if (isNaN(cutoffMs)) return history;

  const kept: WatchHistoryItem[] = [];
  const old: WatchHistoryItem[] = [];
  for (const item of history) {
    const ts = asTimestamp(item.watchedAt);
    if (isNaN(ts) || ts >= cutoffMs) kept.push(item);
    else old.push(item);
  }

  // Kalan bir tekrar izleme kaydı eski bir kayda bağlıysa o kayıt da korunur;
  // aksi halde `rewatchOfId` canlı geçmişte çözülemez hale gelir.
  const keepIds = new Set<string>();
  for (const item of kept) {
    if (item.rewatchOfId) keepIds.add(item.rewatchOfId);
  }
  for (const item of old) {
    if (keepIds.has(item.id)) kept.push(item);
  }
  return kept;
}

/** Yıllık arşiv hatırlatması gerekiyor mu? */
export function shouldPromptHistoryArchive(
  state: { lastHistoryArchiveAt?: string; historyArchiveCutoff?: string },
  now: Date = new Date(),
): boolean {
  if (!state.lastHistoryArchiveAt) return true;
  const last = asTimestamp(state.lastHistoryArchiveAt);
  if (isNaN(last)) return true;
  return now.getTime() - last >= HISTORY_ARCHIVE_PROMPT_INTERVAL_DAYS * DAY_MS;
}

/** Stats kapsamına göre arşiv toplamlarını seçer. */
export function selectArchivedScope(
  archived: ArchivedStats | undefined,
  mode: 'current' | 'past' | 'all',
): ArchivedScopeStats | null {
  if (!archived || !archived.years) return null;
  const total = emptyArchivedScope();
  let found = false;
  for (const year of Object.values(archived.years)) {
    if (mode !== 'past') {
      mergeScope(total, year.current);
      found = true;
    }
    if (mode !== 'current') {
      mergeScope(total, year.past);
      found = true;
    }
  }
  return found ? total : null;
}

/** Wrapped için belirli bir yılın arşiv özetini döndürür. */
export function getArchivedYear(
  archived: ArchivedStats | undefined,
  year: number,
): ArchivedYearStats | null {
  return archived?.years?.[String(year)] ?? null;
}

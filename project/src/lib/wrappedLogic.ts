import type { ExtendedAppData } from '../context/AppContext';
import type { Movie, Series, WatchHistoryItem } from '../types';
import type { ArchivedTopItem } from '../types/appState';
import { resolveHistoryPast, selectArchivedScope } from './historyArchive';
import { calculateStats, type StatsScopeMode } from './statsLogic';
import { localDayKey } from './utils';

/** Wrapped kapsamı: Güncel (dönemli), Önceden (tarih bağımsız toplu), Tümü (güncel tüm zamanlar). */
export type WrappedScope = 'current' | 'past' | 'all';
export type WrappedPeriod = 'year' | 'month' | 'all';

export const DEFAULT_WRAPPED_SCOPE: WrappedScope = 'current';
export const DEFAULT_WRAPPED_PERIOD: WrappedPeriod = 'year';
const DAY_MS = 86_400_000;

export interface WrappedPick {
  key: string;
  title: string;
  rating: number;
  kind: 'movie' | 'series';
  kindLabel: string;
  posterUrl?: string;
  year?: string;
}

export interface WrappedGenre {
  name: string;
  count: number;
  avg: number;
}

export interface WrappedPerson {
  name: string;
  count: number;
  avg: number;
}

export interface WrappedRatingBar {
  score: number;
  count: number;
}

export interface WrappedDayHighlight {
  date: string;
  formatted: string;
  count: number;
  titles: string[];
}

export interface WrappedRewatchItem {
  key: string;
  title: string;
  count: number;
  totalWatches: number;
  posterUrl?: string;
  kind: 'movie' | 'series';
  firstRating?: number;
  lastRating?: number;
}

export interface WrappedYearSlice {
  year: string;
  count: number;
  movieEntries: number;
  seriesEntries: number;
}

export interface WrappedPersona {
  icon: string;
  title: string;
  desc: string;
}

export interface WrappedSnapshot {
  scope: WrappedScope;
  /** Uygulanan dönem. Önceden ve Tümü için her zaman 'all'. */
  period: WrappedPeriod;
  statsMode: StatsScopeMode;
  year: number;
  isPast: boolean;
  isEmpty: boolean;
  stats: ReturnType<typeof calculateStats>;
  counts: {
    movies: number;
    episodes: number;
    series: number;
    entries: number;
    rated: number;
  };
  totalMinutes: number;
  totalHours: number;
  totalDaysDecimal: string;
  runtimeDays: number;
  runtimeHours: number;
  runtimeMins: number;
  totalCatalogMinutes: number;
  rating: {
    average: number;
    movieAverage: number;
    seriesAverage: number;
    bars: WrappedRatingBar[];
    persona: { label: string; color: string };
    ratedCount: number;
  };
  genres: WrappedGenre[];
  directors: WrappedPerson[];
  actors: WrappedPerson[];
  studios: WrappedPerson[];
  languages: { code: string; name: string; flag: string; count: number; avg: number }[];
  decades: { decade: string; count: number; avg: number }[];
  keywords: string[];
  topPicks: WrappedPick[];
  worstPick: WrappedPick | null;
  reviewTags: { tag: string; count: number; avg: number }[];
  notes: { count: number; words: number };
  criteria: { id: string; name: string; weight: number; count: number; avg: number }[];
  habits: {
    timeBuckets: { morning: number; afternoon: number; evening: number; night: number };
    totalTracked: number;
    dayOfWeek: number[];
    maxStreakEver: number;
    busiestDay: { date: string; count: number };
    busiestDayItems: string[];
    maxDaily: number;
    liveBusiestDay: WrappedDayHighlight | null;
  };
  early: {
    count: number;
    savedMinutes: number;
    savedHours: number;
    savedMins: number;
    speedMultiplier: number;
    fastestMovieTitle: string | null;
  };
  longestMovie: { title: string; runtime: number } | null;
  mostWatchedSeries: { title: string; count: number } | null;
  rewatches: {
    total: number;
    uniqueTitles: number;
    archivedCount: number;
    items: WrappedRewatchItem[];
  };
  dnf: {
    count: number;
    topReason: { reason: string; count: number } | null;
  };
  duels: {
    total: number;
    maxShift: number;
    mostShifted: { title: string; original: number; calibrated: number } | null;
  };
  persona: WrappedPersona;
  /** Yalnız arşivdeki "önceden" kayıtlarının yıllara dağılımı; toplamlara etki etmez. */
  pastYearDistribution: WrappedYearSlice[];
  profile: {
    nickname: string;
    agentId: string;
    level: number;
    totalXp: number;
    unlockedTierCount: number;
  };
}

function asArray<T>(value: T[] | undefined | null): T[] {
  return Array.isArray(value) ? value : [];
}

function normalizeData(data: Partial<ExtendedAppData> | null | undefined): ExtendedAppData {
  const source = (data ?? {}) as Partial<ExtendedAppData>;
  return {
    ...(source as ExtendedAppData),
    movies: asArray(source.movies),
    series: asArray(source.series),
    history: asArray(source.history),
    collections: asArray(source.collections),
    criteria: asArray(source.criteria),
    achievements: asArray(source.achievements),
  };
}

function isSeriesItem(item: Pick<WatchHistoryItem, 'kind' | 'type'> | ArchivedTopItem): boolean {
  return item.kind === 'series' || item.type === 'series';
}

function historyKey(item: Pick<WatchHistoryItem, 'id' | 'itemId' | 'seriesId' | 'kind' | 'type' | 'title'>): string {
  if (item.kind === 'series' || item.type === 'series') {
    return `series_${item.seriesId || item.itemId || item.title}`;
  }
  return `movie_${item.itemId || item.id}`;
}

function findMovie(movies: Movie[], item: { itemId?: string; id: string }): Movie | undefined {
  const id = item.itemId || item.id;
  return movies.find((movie) => movie.id === id);
}

function findSeries(series: Series[], item: { seriesId?: string; itemId?: string; id: string }): Series | undefined {
  const id = item.seriesId || item.itemId || item.id;
  return series.find((show) => show.id === id);
}

function toPick(
  item: WatchHistoryItem | ArchivedTopItem,
  movies: Movie[],
  series: Series[],
): WrappedPick | null {
  if (item.rating === null || item.rating === undefined || !Number.isFinite(item.rating)) return null;
  const isSeries = isSeriesItem(item);
  const movie = isSeries ? undefined : findMovie(movies, item as Pick<WatchHistoryItem, 'itemId' | 'id'>);
  const show = isSeries ? findSeries(series, item as Pick<WatchHistoryItem, 'seriesId' | 'itemId' | 'id'>) : undefined;
  return {
    key: historyKey(item as Pick<WatchHistoryItem, 'id' | 'itemId' | 'seriesId' | 'kind' | 'type' | 'title'>),
    title: item.title,
    rating: item.rating,
    kind: isSeries ? 'series' : 'movie',
    kindLabel: isSeries ? 'Dizi' : 'Film',
    posterUrl: isSeries ? show?.posterUrl : movie?.posterUrl,
    year: item.year || (isSeries ? show?.year : movie?.year) || undefined,
  };
}

function collectArchivedTopItems(
  data: ExtendedAppData,
  pastOnly: boolean,
): ArchivedTopItem[] {
  const years = data.archivedStats?.years;
  if (!years) return [];
  const items: ArchivedTopItem[] = [];
  Object.values(years).forEach((yearStats) => {
    asArray(yearStats.topRated).forEach((item) => {
      if (Boolean(item.isPastWatch) === pastOnly) items.push(item);
    });
  });
  return items;
}

/** Kaydın geçerli dönem penceresinde olup olmadığını söyler. */
export function isWithinWrappedPeriod(
  iso: string | null | undefined,
  period: WrappedPeriod,
  now: Date = new Date(),
): boolean {
  if (period === 'all') return true;
  if (!iso) return false;
  const date = new Date(iso);
  const ts = date.getTime();
  if (Number.isNaN(ts)) return false;
  if (period === 'year') return date.getFullYear() === now.getFullYear();
  const age = now.getTime() - ts;
  return age >= 0 && age <= 30 * DAY_MS;
}

function buildPeriodSyntheticData(
  data: ExtendedAppData,
  period: WrappedPeriod,
  now: Date,
): { synthetic: ExtendedAppData; periodHistory: WatchHistoryItem[] } {
  const periodHistory: WatchHistoryItem[] = [];
  for (const item of data.history) {
    if (resolveHistoryPast(item, data.movies, data.series)) continue;
    if (!isWithinWrappedPeriod(item.watchedAt, period, now)) continue;
    periodHistory.push(item);
  }

  const movieIds = new Set<string>();
  const episodeIds = new Set<string>();
  for (const item of periodHistory) {
    if (isSeriesItem(item)) {
      if (item.itemId) episodeIds.add(item.itemId);
    } else {
      movieIds.add(item.itemId || item.id);
    }
  }

  const movies = data.movies.map((movie) => {
    if (movie.isPastWatch) return movie.watched ? { ...movie, watched: false } : movie;
    const inPeriod = movieIds.has(movie.id) || (movie.watched && isWithinWrappedPeriod(movie.watchedAt, period, now));
    if (inPeriod === Boolean(movie.watched)) return movie;
    return { ...movie, watched: inPeriod };
  });

  const series = data.series.map((show) => {
    if (show.isPastWatch) {
      return show.episodes.some((episode) => episode.watched)
        ? { ...show, episodes: show.episodes.map((episode) => (episode.watched ? { ...episode, watched: false } : episode)) }
        : show;
    }
    let changed = false;
    const episodes = show.episodes.map((episode) => {
      const inPeriod = episodeIds.has(episode.id) || (episode.watched && isWithinWrappedPeriod(episode.watchedAt, period, now));
      const nextWatched = Boolean(inPeriod);
      if (nextWatched !== Boolean(episode.watched)) {
        changed = true;
        return { ...episode, watched: nextWatched };
      }
      return episode;
    });
    return changed ? { ...show, episodes } : show;
  });

  return {
    periodHistory,
    synthetic: {
      ...data,
      movies,
      series,
      history: periodHistory,
      archivedStats: undefined,
    },
  };
}

function computeKeywords(movies: Movie[], series: Series[]): string[] {
  const counts = new Map<string, number>();
  movies.forEach((movie) => {
    asArray(movie.keywords).forEach((keyword) => {
      const value = String(keyword).trim();
      if (value) counts.set(value, (counts.get(value) || 0) + 1);
    });
  });
  series.forEach((show) => {
    asArray(show.keywords).forEach((keyword) => {
      const value = String(keyword).trim();
      if (value) counts.set(value, (counts.get(value) || 0) + 1);
    });
  });
  return Array.from(counts.entries())
    .sort((a, b) => (b[1] !== a[1] ? b[1] - a[1] : a[0].localeCompare(b[0], 'tr')))
    .slice(0, 6)
    .map(([keyword]) => keyword);
}

function buildLiveBusiestDay(history: WatchHistoryItem[]): WrappedDayHighlight | null {
  const dayCounts = new Map<string, string[]>();
  for (const item of history) {
    if (!item.watchedAt || item.bulkRating) continue;
    const date = new Date(item.watchedAt);
    if (Number.isNaN(date.getTime())) continue;
    const key = localDayKey(date);
    const list = dayCounts.get(key) || [];
    list.push(item.title);
    dayCounts.set(key, list);
  }
  let bestDate = '';
  let bestTitles: string[] = [];
  for (const [date, titles] of dayCounts.entries()) {
    if (titles.length > bestTitles.length) {
      bestDate = date;
      bestTitles = titles;
    }
  }
  if (!bestDate) return null;
  const dateObj = new Date(`${bestDate}T12:00:00`);
  const formatted = Number.isNaN(dateObj.getTime())
    ? bestDate
    : dateObj.toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' });
  return { date: bestDate, formatted, count: bestTitles.length, titles: [...bestTitles].sort((a, b) => a.localeCompare(b, 'tr')) };
}

function buildPersona(
  isPast: boolean,
  snapshot: {
    timeBuckets: { morning: number; afternoon: number; evening: number; night: number };
    dayOfWeek: number[];
    maxDaily: number;
    movies: number;
    episodes: number;
    hasAnyData: boolean;
  },
): WrappedPersona {
  if (isPast) {
    return {
      icon: '🕰️',
      title: 'Nostalji Koleksiyoncusu',
      desc: 'Geçmişte izlediği kült filmleri ve başyapıtları unutmayıp arşivinde yaşatan hafıza ustası.',
    };
  }
  if (!snapshot.hasAnyData) {
    return {
      icon: '🎬',
      title: 'Yeni Başlayan Sinefil',
      desc: 'Sinema yolculuğun yeni başlıyor. İlk izlemelerinle bu hikâye şekillenecek.',
    };
  }
  const tracked = snapshot.timeBuckets.morning + snapshot.timeBuckets.afternoon
    + snapshot.timeBuckets.evening + snapshot.timeBuckets.night;
  const night = snapshot.timeBuckets.night;
  const weekend = (snapshot.dayOfWeek[0] || 0) + (snapshot.dayOfWeek[6] || 0);
  if (tracked > 0 && night >= Math.max(3, tracked * 0.25)) {
    return {
      icon: '🦉',
      title: 'Gece Baykuşu',
      desc: `Herkes uyurken ekran başındaydın! Gece yarısından sonra tam ${night} yapım devirdin.`,
    };
  }
  if (snapshot.maxDaily >= 4) {
    return {
      icon: '👾',
      title: 'Maraton Canavarı',
      desc: `Tek bir günde tam ${snapshot.maxDaily} yapım/bölüm izleyerek kırılması güç bir rekora imza attın!`,
    };
  }
  if (tracked >= 4 && weekend >= tracked * 0.55) {
    return {
      icon: '🍿',
      title: 'Hafta Sonu Savaşçısı',
      desc: 'Tüm haftanın yorgunluğunu cumartesi ve pazar günleri ekran başında atıyorsun.',
    };
  }
  if (snapshot.episodes > snapshot.movies * 3 && snapshot.episodes >= 10) {
    return {
      icon: '📺',
      title: 'Sezon Yutucu',
      desc: '"Bir bölüm daha" diyerek sezonları peş peşe eriten sıkı bir dizi takipçisisin.',
    };
  }
  return {
    icon: '🎬',
    title: 'Kültür Muhafızı',
    desc: 'Günün her saatinde kaliteli yapımların peşinde koşan gerçek bir sinema tutkunu.',
  };
}

/**
 * Wrapped modalı ve PNG paylaşım kartı için tüm veriyi tek noktadan üretir.
 *
 * - `current`: yalnızca güncel (önceden izlenmemiş) kayıtlar + seçilen dönem.
 * - `all`: tüm zamanların güncel kayıtları; önceden izlenenler ASLA dahil edilmez.
 * - `past`: yalnızca önceden izlenen kayıtlar; tarih/dönem filtresi uygulanmaz.
 */
export function buildWrappedSnapshot(
  rawData: ExtendedAppData,
  options: { scope?: WrappedScope; period?: WrappedPeriod; now?: Date } = {},
): WrappedSnapshot {
  const data = normalizeData(rawData);
  const now = options.now ?? new Date();
  const scope = options.scope ?? DEFAULT_WRAPPED_SCOPE;
  const isPast = scope === 'past';
  const effectivePeriod: WrappedPeriod = scope === 'current' ? (options.period ?? DEFAULT_WRAPPED_PERIOD) : 'all';
  const statsMode: StatsScopeMode = isPast ? 'past' : 'current';
  const isPeriodFiltered = scope === 'current' && effectivePeriod !== 'all';

  const periodSynthetic = isPeriodFiltered
    ? buildPeriodSyntheticData(data, effectivePeriod, now)
    : null;

  const stats = calculateStats(periodSynthetic?.synthetic ?? data, statsMode);
  const archivedScope = periodSynthetic ? null : selectArchivedScope(data.archivedStats, statsMode);

  const liveScopeHistory: WatchHistoryItem[] = periodSynthetic
    ? periodSynthetic.periodHistory
    : data.history.filter((item) => resolveHistoryPast(item, data.movies, data.series) === isPast);

  const archivedTopItems: ArchivedTopItem[] = periodSynthetic ? [] : collectArchivedTopItems(data, isPast);
  const effectiveRatedSource: (WatchHistoryItem | ArchivedTopItem)[] = [
    ...liveScopeHistory,
    ...archivedTopItems,
  ];

  const archiveEntryCount = archivedScope
    ? (archivedScope.movieEntries || 0) + (archivedScope.seriesEntries || 0)
    : 0;
  const entries = liveScopeHistory.length + archiveEntryCount;

  const movieCount = stats.movieCount || 0;
  const episodeCount = stats.seriesCount || 0;
  const counts = {
    movies: movieCount,
    episodes: episodeCount,
    series: stats.uniqueSeriesCount || 0,
    entries,
    rated: 0,
  };

  // ── Puan dağılımı ──
  const ratingBars: WrappedRatingBar[] = Array.from({ length: 10 }, (_, index) => ({
    score: index + 1,
    count: 0,
  }));
  stats.ratings.forEach(([rating, count]) => {
    const rounded = Math.round(Number(rating));
    if (Number.isFinite(rounded) && rounded >= 1 && rounded <= 10) {
      ratingBars[rounded - 1].count += count;
    }
  });
  counts.rated = ratingBars.reduce((sum, bar) => sum + bar.count, 0);

  // ── Öne çıkanlar ──
  const topPicks: WrappedPick[] = [];
  const seenTopKeys = new Set<string>();
  for (const item of stats.topRated) {
    const pick = toPick(item, data.movies, data.series);
    if (!pick || seenTopKeys.has(pick.key)) continue;
    seenTopKeys.add(pick.key);
    topPicks.push(pick);
    if (topPicks.length >= 5) break;
  }

  const uniqueRatedForWorst = new Map<string, WrappedPick>();
  for (const item of effectiveRatedSource) {
    const pick = toPick(item, data.movies, data.series);
    if (!pick) continue;
    if (!uniqueRatedForWorst.has(pick.key)) uniqueRatedForWorst.set(pick.key, pick);
  }
  const worstCandidate = Array.from(uniqueRatedForWorst.values())
    .sort((a, b) => a.rating - b.rating || a.title.localeCompare(b.title, 'tr'))[0];
  const worstPick = counts.rated > 1 && worstCandidate && worstCandidate.rating <= 5
    ? worstCandidate
    : null;

  // ── Türler, kişiler, diller, yıllar ──
  const genres: WrappedGenre[] = Array.from(stats.genreAllMap.entries())
    .map(([name, value]) => ({
      name,
      count: value.count,
      avg: value.ratedCount > 0 ? value.totalRating / value.ratedCount : 0,
    }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'tr'));

  const directors: WrappedPerson[] = stats.topDirectors.map((person) => ({ ...person }));
  const actors: WrappedPerson[] = stats.topCast.map((person) => ({ ...person }));
  const studios: WrappedPerson[] = stats.topStudios.map((person) => ({ ...person }));
  const languages = stats.topLanguages.slice(0, 5).map((language) => ({
    code: language.code,
    name: language.name,
    flag: language.flag,
    count: language.count,
    avg: language.avg,
  }));
  const decades = stats.decades
    .map((decade) => ({ decade: decade.decade, count: decade.count, avg: decade.avg }))
    .sort((a, b) => b.count - a.count || a.decade.localeCompare(b.decade, 'tr'));

  const metadataMovies = periodSynthetic
    ? periodSynthetic.synthetic.movies.filter((movie) => movie.watched)
    : data.movies.filter((movie) => movie.watched && Boolean(movie.isPastWatch) === isPast);
  const metadataSeries = periodSynthetic
    ? periodSynthetic.synthetic.series.filter((show) => show.episodes.some((episode) => episode.watched))
    : data.series.filter((show) => Boolean(show.isPastWatch) === isPast && show.episodes.some((episode) => episode.watched));
  const keywords = computeKeywords(metadataMovies, metadataSeries);

  const reviewTags = stats.reviewTagStats.slice(0, 5).map((tag) => ({ ...tag }));
  const notes = { count: stats.notesCount || 0, words: stats.totalNoteWords || 0 };
  const criteria = stats.criteriaAverages.slice(0, 5).map((criterion) => ({ ...criterion }));

  // ── Alışkanlıklar ──
  const liveBusiestDay = buildLiveBusiestDay(liveScopeHistory);
  const busiestDay = stats.busiestDay || { date: '-', count: 0 };
  const maxDaily = busiestDay.count || 0;
  const busiestDayItems = !isPast
    && liveBusiestDay
    && liveBusiestDay.count === maxDaily
    && liveBusiestDay.formatted === busiestDay.date
    ? liveBusiestDay.titles
    : [];
  const timeBuckets = {
    morning: stats.timeBuckets?.morning || 0,
    afternoon: stats.timeBuckets?.afternoon || 0,
    evening: stats.timeBuckets?.evening || 0,
    night: stats.timeBuckets?.night || 0,
  };
  const totalTracked = timeBuckets.morning + timeBuckets.afternoon + timeBuckets.evening + timeBuckets.night;

  // ── Tekrar izlemeler ──
  const rewatchEntries = liveScopeHistory.filter((item) => item.isRewatch);
  const rewatchGroups = new Map<string, WatchHistoryItem[]>();
  rewatchEntries.forEach((item) => {
    const key = historyKey(item);
    const group = rewatchGroups.get(key) || [];
    group.push(item);
    rewatchGroups.set(key, group);
  });
  const rewatchItems: WrappedRewatchItem[] = [];
  rewatchGroups.forEach((rewatches, key) => {
    const sample = rewatches[0];
    const isSeries = isSeriesItem(sample);
    const allForItem = liveScopeHistory
      .filter((item) => historyKey(item) === key && item.rating !== null && item.rating !== undefined)
      .sort((a, b) => String(a.watchedAt || '').localeCompare(String(b.watchedAt || '')));
    const movie = isSeries ? undefined : findMovie(data.movies, sample);
    const show = isSeries ? findSeries(data.series, sample) : undefined;
    rewatchItems.push({
      key,
      title: sample.title || movie?.title || show?.title || 'Bilinmeyen Yapım',
      count: rewatches.length,
      totalWatches: liveScopeHistory.filter((item) => historyKey(item) === key).length,
      posterUrl: isSeries ? show?.posterUrl : movie?.posterUrl,
      kind: isSeries ? 'series' : 'movie',
      firstRating: allForItem.length > 0 ? (allForItem[0].rating ?? undefined) : undefined,
      lastRating: allForItem.length > 0 ? (allForItem[allForItem.length - 1].rating ?? undefined) : undefined,
    });
  });
  rewatchItems.sort((a, b) => b.count - a.count || a.title.localeCompare(b.title, 'tr'));
  const archivedRewatchCount = archivedScope?.rewatchCount ?? 0;
  const rewatches = {
    total: rewatchEntries.length + archivedRewatchCount,
    uniqueTitles: rewatchGroups.size,
    archivedCount: archivedRewatchCount,
    items: rewatchItems.slice(0, 5),
  };

  // ── DNF / Düello (kütüphane geneli, kapsam filtresiyle) ──
  let dnfCount = 0;
  const dnfReasonMap = new Map<string, number>();
  data.movies.forEach((movie) => {
    if (!movie.abandoned) return;
    if (Boolean(movie.isPastWatch) !== isPast) return;
    dnfCount++;
    asArray(movie.autopsyReasons).forEach((reason) => {
      if (reason) dnfReasonMap.set(reason, (dnfReasonMap.get(reason) || 0) + 1);
    });
  });
  data.series.forEach((show) => {
    if (!show.abandoned) return;
    if (Boolean(show.isPastWatch) !== isPast) return;
    dnfCount++;
    asArray(show.autopsyReasons).forEach((reason) => {
      if (reason) dnfReasonMap.set(reason, (dnfReasonMap.get(reason) || 0) + 1);
    });
  });
  const topDnfReasonEntry = Array.from(dnfReasonMap.entries())
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'tr'))[0] || null;
  const dnf = {
    count: dnfCount,
    topReason: topDnfReasonEntry ? { reason: topDnfReasonEntry[0], count: topDnfReasonEntry[1] } : null,
  };

  let duelTotal = 0;
  let maxShift = 0;
  let mostShifted: { title: string; original: number; calibrated: number } | null = null;
  data.movies.forEach((movie) => {
    if (Boolean(movie.isPastWatch) !== isPast) return;
    if (movie.calibratedScore === null || movie.calibratedScore === undefined) return;
    if (movie.rating === null || movie.rating === undefined) return;
    const hasDuel = movie.calibratedScore !== movie.rating || (movie.duelCount || 0) > 0;
    if (!hasDuel) return;
    duelTotal++;
    const shift = Math.abs(movie.rating - movie.calibratedScore);
    if (shift > maxShift) {
      maxShift = shift;
      mostShifted = { title: movie.title, original: movie.rating, calibrated: movie.calibratedScore };
    }
  });
  const duels = { total: duelTotal, maxShift, mostShifted };

  // ── Profil / rozetler ──
  const achievements = asArray(data.achievements);
  const unlockedTierCount = achievements.reduce(
    (sum, achievement) => sum + asArray(achievement.unlockedTiers).length,
    0,
  );
  const profile = {
    nickname: data.nickname || 'Ajan',
    agentId: data.agentId || 'SNV-0000',
    level: Number(data.level) || 1,
    totalXp: Number(data.totalXp) || 0,
    unlockedTierCount,
  };

  const totalMinutes = stats.totalActualMinutes || 0;
  const totalHours = Math.round(totalMinutes / 60);
  const totalDaysDecimal = (totalMinutes / 1440).toFixed(1);

  const hasData = movieCount > 0 || episodeCount > 0 || entries > 0 || (stats.uniqueSeriesCount || 0) > 0;
  const persona = buildPersona(isPast, {
    timeBuckets,
    dayOfWeek: stats.dayOfWeekMap || new Array(7).fill(0),
    maxDaily,
    movies: movieCount,
    episodes: episodeCount,
    hasAnyData: hasData,
  });

  const pastYearDistribution: WrappedYearSlice[] = [];
  if (isPast && data.archivedStats?.years) {
    Object.values(data.archivedStats.years).forEach((yearStats) => {
      const movieEntries = yearStats.past?.movieEntries || 0;
      const seriesEntries = yearStats.past?.seriesEntries || 0;
      const count = movieEntries + seriesEntries;
      if (count > 0) {
        pastYearDistribution.push({
          year: String(yearStats.year),
          count,
          movieEntries,
          seriesEntries,
        });
      }
    });
    pastYearDistribution.sort((a, b) => Number(a.year) - Number(b.year));
  }

  return {
    scope,
    period: effectivePeriod,
    statsMode,
    year: now.getFullYear(),
    isPast,
    isEmpty: !hasData,
    stats,
    counts,
    totalMinutes,
    totalHours,
    totalDaysDecimal,
    runtimeDays: stats.runtimeDays || 0,
    runtimeHours: stats.runtimeHours || 0,
    runtimeMins: stats.runtimeMins || 0,
    totalCatalogMinutes: stats.totalCatalogMinutes || 0,
    rating: {
      average: stats.avgTotal || 0,
      movieAverage: stats.avgMovie || 0,
      seriesAverage: stats.avgSeries || 0,
      bars: ratingBars,
      persona: stats.ratingPersona || { label: 'Yeni Başlayan', color: 'text-ink-400' },
      ratedCount: counts.rated,
    },
    genres,
    directors,
    actors,
    studios,
    languages,
    decades,
    keywords,
    topPicks,
    worstPick,
    reviewTags,
    notes,
    criteria,
    habits: {
      timeBuckets,
      totalTracked,
      dayOfWeek: stats.dayOfWeekMap || new Array(7).fill(0),
      maxStreakEver: stats.maxStreakEver || 0,
      busiestDay,
      busiestDayItems,
      maxDaily,
      liveBusiestDay,
    },
    early: {
      count: stats.earlyFinishedCount || 0,
      savedMinutes: stats.totalSavedMinutes || 0,
      savedHours: stats.savedHours || 0,
      savedMins: stats.savedMins || 0,
      speedMultiplier: stats.avgSpeedMultiplier || 1,
      fastestMovieTitle: stats.fastestMovieRecord?.title || null,
    },
    longestMovie: stats.longestMovie
      ? { title: stats.longestMovie.title, runtime: stats.longestMovie.runtime || 0 }
      : null,
    mostWatchedSeries: stats.mostWatchedSeries ? { ...stats.mostWatchedSeries } : null,
    rewatches,
    dnf,
    duels,
    persona,
    pastYearDistribution,
    profile,
  };
}

/** Kapsam/dönem etiketleri için ortak yardımcı. */
export function getWrappedPeriodLabel(period: WrappedPeriod, year: number): string {
  if (period === 'year') return `${year} Yılı`;
  if (period === 'month') return 'Son 30 Gün';
  return 'Tüm Zamanlar';
}

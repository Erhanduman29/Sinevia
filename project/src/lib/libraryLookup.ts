import type { Movie, Series } from '../types';
import { normalize } from './utils';

/**
 * Kütüphanede kayıtlı film/dizi parmak izi (TMDB kimliği + normalize başlık).
 * BulkAddModal, AddMovieModal ve AddSeriesModal aynı eşleştirmeyi paylaşır;
 * böylece "Listende" rozeti, "Hızlı Ekle" ve sepet kontrolü tutarlı kalır.
 */
export interface LibraryLookup {
  movieTmdbIds: Map<number, { watched: boolean; isPastWatch?: boolean }>;
  movieTitles: Map<string, { watched: boolean; isPastWatch?: boolean }>;
  seriesTmdbIds: Map<number, { watched: boolean; isPastWatch?: boolean }>;
  seriesTitles: Map<string, { watched: boolean; isPastWatch?: boolean }>;
}

export interface ExistingStatus {
  exists: boolean;
  watched: boolean;
  isPastWatch?: boolean;
}

export interface LookupableItem {
  id: number;
  title?: string;
  name?: string;
  media_type?: 'movie' | 'tv';
}

export function createMovieLibraryLookup(movies: Pick<Movie, 'title' | 'tmdbId' | 'watched' | 'isPastWatch'>[]) {
  const tmdbIds = new Map<number, { watched: boolean; isPastWatch?: boolean }>();
  const titles = new Map<string, { watched: boolean; isPastWatch?: boolean }>();
  movies.forEach((m) => {
    const info = { watched: m.watched, isPastWatch: m.isPastWatch };
    if (m.tmdbId) tmdbIds.set(m.tmdbId, info);
    titles.set(normalize(m.title), info);
  });
  return { tmdbIds, titles };
}

export function createSeriesLibraryLookup(
  series: Pick<Series, 'title' | 'tmdbId' | 'episodes'>[],
  removedSeriesTitles: string[] = []
) {
  const tmdbIds = new Map<number, { watched: boolean; isPastWatch?: boolean }>();
  const titles = new Map<string, { watched: boolean; isPastWatch?: boolean }>();
  series.forEach((s) => {
    const allWatched = s.episodes.length > 0 && s.episodes.every((e) => e.watched);
    const info = { watched: allWatched, isPastWatch: false };
    if (s.tmdbId) tmdbIds.set(s.tmdbId, info);
    titles.set(normalize(s.title), info);
  });
  removedSeriesTitles.forEach((t) => {
    titles.set(normalize(t), { watched: true });
  });
  return { tmdbIds, titles };
}

export function buildLibraryLookup(
  data: {
    movies: Pick<Movie, 'title' | 'tmdbId' | 'watched' | 'isPastWatch'>[];
    series: Pick<Series, 'title' | 'tmdbId' | 'episodes'>[];
    removedSeriesTitles: string[];
  }
): LibraryLookup {
  const movies = createMovieLibraryLookup(data.movies);
  const series = createSeriesLibraryLookup(data.series, data.removedSeriesTitles);
  return {
    movieTmdbIds: movies.tmdbIds,
    movieTitles: movies.titles,
    seriesTmdbIds: series.tmdbIds,
    seriesTitles: series.titles,
  };
}

export function getExistingStatus(
  lookup: LibraryLookup,
  item: LookupableItem,
  fallbackType: 'movie' | 'tv'
): ExistingStatus {
  const type = item.media_type || fallbackType;
  const rawTitle = item.title || item.name || '';
  const normTitle = normalize(rawTitle);

  if (type === 'movie') {
    if (lookup.movieTmdbIds.has(item.id)) {
      const found = lookup.movieTmdbIds.get(item.id)!;
      return { exists: true, watched: found.watched, isPastWatch: found.isPastWatch };
    }
    if (normTitle && lookup.movieTitles.has(normTitle)) {
      const found = lookup.movieTitles.get(normTitle)!;
      return { exists: true, watched: found.watched, isPastWatch: found.isPastWatch };
    }
  } else {
    if (lookup.seriesTmdbIds.has(item.id)) {
      const found = lookup.seriesTmdbIds.get(item.id)!;
      return { exists: true, watched: found.watched, isPastWatch: found.isPastWatch };
    }
    if (normTitle && lookup.seriesTitles.has(normTitle)) {
      const found = lookup.seriesTitles.get(normTitle)!;
      return { exists: true, watched: found.watched, isPastWatch: found.isPastWatch };
    }
  }
  return { exists: false, watched: false };
}

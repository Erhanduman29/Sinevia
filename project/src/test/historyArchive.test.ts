import { describe, expect, test } from 'vitest';
import {
  buildHistoryArchive,
  filterHistoryByCutoff,
  getHistoryArchiveCutoff,
  shouldPromptHistoryArchive,
  selectArchivedScope,
  getArchivedYear,
  emptyArchivedStats,
} from '../lib/historyArchive';
import type { WatchHistoryItem, Movie, Series } from '../types';

function makeHistoryItem(overrides: Partial<WatchHistoryItem> = {}): WatchHistoryItem {
  return {
    id: 'h1',
    itemId: 'm1',
    kind: 'movie',
    title: 'Test Film',
    rating: 8,
    watchedAt: '2026-01-15T10:00:00.000Z',
    genres: ['Dram'],
    note: '',
    ...overrides,
  };
}

function makeMovie(overrides: Partial<Movie> = {}): Movie {
  return { id: 'm1', title: 'Test Film', watched: true, ...overrides } as Movie;
}

function makeSeries(overrides: Partial<Series> = {}): Series {
  return { id: 's1', title: 'Test Dizi', episodes: [], ...overrides } as Series;
}

describe('historyArchive', () => {
  describe('getHistoryArchiveCutoff', () => {
    test('returns ISO string 365 days ago', () => {
      const now = new Date('2026-12-03T00:00:00.000Z');
      const cutoff = getHistoryArchiveCutoff(now);
      const expected = new Date('2025-12-03T00:00:00.000Z').toISOString();
      expect(cutoff).toBe(expected);
    });
  });

  describe('filterHistoryByCutoff', () => {
    test('keeps items after cutoff', () => {
      const history = [
        makeHistoryItem({ watchedAt: '2026-01-15T00:00:00.000Z' }),
        makeHistoryItem({ id: 'h2', watchedAt: '2025-01-15T00:00:00.000Z' }),
      ];
      const filtered = filterHistoryByCutoff(history, '2025-06-01T00:00:00.000Z');
      expect(filtered).toHaveLength(1);
      expect(filtered[0].id).toBe('h1');
    });

    test('keeps items without watchedAt', () => {
      const history = [makeHistoryItem({ watchedAt: undefined })];
      const filtered = filterHistoryByCutoff(history, '2025-06-01T00:00:00.000Z');
      expect(filtered).toHaveLength(1);
    });

    test('keeps items with invalid dates', () => {
      const history = [makeHistoryItem({ watchedAt: 'not-a-date' })];
      const filtered = filterHistoryByCutoff(history, '2025-06-01T00:00:00.000Z');
      expect(filtered).toHaveLength(1);
    });

    test('keeps old records referenced by a kept rewatch', () => {
      const history = [
        makeHistoryItem({ id: 'h2', watchedAt: '2024-01-15T00:00:00.000Z' }),
        makeHistoryItem({ id: 'h3', watchedAt: '2026-02-01T00:00:00.000Z', rewatchOfId: 'h2' }),
      ];
      const filtered = filterHistoryByCutoff(history, '2025-06-01T00:00:00.000Z');
      expect(filtered.map((h) => h.id).sort()).toEqual(['h2', 'h3']);
    });
  });

  describe('buildHistoryArchive', () => {
    test('archives items older than cutoff', () => {
      const now = new Date('2026-12-03T00:00:00.000Z');
      const cutoff = getHistoryArchiveCutoff(now);
      const history = [
        makeHistoryItem({ watchedAt: '2026-01-15T00:00:00.000Z' }),
        makeHistoryItem({ id: 'h2', watchedAt: '2024-01-15T00:00:00.000Z', rating: 9, genres: ['Aksiyon'] }),
        makeHistoryItem({ id: 'h3', watchedAt: '2024-06-01T00:00:00.000Z', rating: 7, genres: ['Komedi'] }),
      ];

      const result = buildHistoryArchive(history, [], [], cutoff);

      expect(result.archivedCount).toBe(2);
      expect(result.keptHistory).toHaveLength(1);
      expect(result.keptHistory[0].id).toBe('h1');
      expect(result.archivedStats.cutoff).toBe(cutoff);
    });

    test('keeps old records referenced by kept rewatchOfId', () => {
      const now = new Date('2026-12-03T00:00:00.000Z');
      const cutoff = getHistoryArchiveCutoff(now);
      // h1 is current, h2 is old and isRewatch referencing itself, h3 is old referencing h2.
      // h2 is kept because h3 (kept via rewatch chain? No - h3 is also old).
      // Actually: h2 archived, h3 archived, h2 no longer referenced → both archived.
      // To test the keep logic, h3 must be current (after cutoff).
      const history = [
        makeHistoryItem({ id: 'h1', watchedAt: '2026-01-15T00:00:00.000Z' }),
        makeHistoryItem({ id: 'h2', watchedAt: '2024-01-15T00:00:00.000Z', isRewatch: true, rewatchOfId: 'h2' }),
        makeHistoryItem({ id: 'h3', watchedAt: '2026-02-01T00:00:00.000Z', rewatchOfId: 'h2' }),
      ];
      const result = buildHistoryArchive(history, [], [], cutoff);

      // h2 is old but h3 (current) references it → h2 kept
      expect(result.keptHistory.some((h) => h.id === 'h2')).toBe(true);
      expect(result.keptHistory.some((h) => h.id === 'h3')).toBe(true);
      expect(result.archivedCount).toBe(0);
    });

    test('is idempotent on second run with same cutoff', () => {
      const now = new Date('2026-12-03T00:00:00.000Z');
      const cutoff = getHistoryArchiveCutoff(now);
      const history = [
        makeHistoryItem({ watchedAt: '2026-01-15T00:00:00.000Z' }),
        makeHistoryItem({ id: 'h2', watchedAt: '2024-01-15T00:00:00.000Z' }),
      ];
      const result1 = buildHistoryArchive(history, [], [], cutoff);
      const result2 = buildHistoryArchive(result1.keptHistory, [], [], cutoff, result1.archivedStats);

      expect(result2.archivedCount).toBe(0);
      expect(result2.keptHistory).toHaveLength(1);
    });

    test('does not double count when full history is archived again', () => {
      const now = new Date('2026-12-03T00:00:00.000Z');
      const cutoff = getHistoryArchiveCutoff(now);
      const history = [
        makeHistoryItem({ watchedAt: '2026-01-15T00:00:00.000Z' }),
        makeHistoryItem({ id: 'h2', watchedAt: '2024-01-15T00:00:00.000Z', rating: 9 }),
      ];
      const result1 = buildHistoryArchive(history, [], [], cutoff);
      // Bulut birleştirmesi eski kaydı geri getirse bile yeniden özetlenmemeli.
      const result2 = buildHistoryArchive(history, [], [], cutoff, result1.archivedStats);

      expect(result2.archivedCount).toBe(0);
      expect(result1.archivedStats.archivedIds).toContain('h2');
      const scope = selectArchivedScope(result2.archivedStats, 'all');
      expect(scope!.movieEntries).toBe(1);
      expect(scope!.ratingCount).toBe(1);
      expect(result2.archivedStats.activity.totalWatch).toBe(1);
    });

    test('skips an already archived original referenced by a new rewatch', () => {
      const now = new Date('2026-12-03T00:00:00.000Z');
      const cutoff = getHistoryArchiveCutoff(now);
      const original = makeHistoryItem({ id: 'h2', watchedAt: '2024-01-15T00:00:00.000Z' });
      const first = buildHistoryArchive([original], [], [], cutoff);
      const rewatch = makeHistoryItem({
        id: 'h3',
        watchedAt: '2026-02-01T00:00:00.000Z',
        isRewatch: true,
        rewatchOfId: 'h2',
      });
      const second = buildHistoryArchive([original, rewatch], [], [], cutoff, first.archivedStats);

      // Orijinal zaten özette: canlıya geri dönmez, yeniden sayılmaz.
      expect(second.archivedCount).toBe(0);
      expect(second.keptHistory.map((h) => h.id)).toEqual(['h3']);
      expect(second.keptHistory[0].rewatchOfId).toBe('h2');
    });

    test('adds marathon days across separate archive runs', () => {
      const now = new Date('2026-12-03T00:00:00.000Z');
      const cutoff = getHistoryArchiveCutoff(now);
      const dayA = [0, 1, 2].map((i) =>
        makeHistoryItem({
          id: `a${i}`,
          watchedAt: `2024-03-10T${String(10 + i).padStart(2, '0')}:00:00.000Z`,
        }),
      );
      const dayB = [0, 1, 2].map((i) =>
        makeHistoryItem({
          id: `b${i}`,
          watchedAt: `2024-04-11T${String(10 + i).padStart(2, '0')}:00:00.000Z`,
        }),
      );
      const first = buildHistoryArchive(dayA, [], [], cutoff);
      expect(first.archivedStats.activity.marathonDays).toBe(1);
      const second = buildHistoryArchive(dayB, [], [], cutoff, first.archivedStats);
      expect(second.archivedStats.activity.marathonDays).toBe(2);
      expect(second.archivedStats.archivedIds).toEqual(
        expect.arrayContaining(['a0', 'a1', 'a2', 'b0', 'b1', 'b2']),
      );
    });

    test('returns 0 when nothing to archive', () => {
      const now = new Date('2026-12-03T00:00:00.000Z');
      const cutoff = getHistoryArchiveCutoff(now);
      const history = [makeHistoryItem({ watchedAt: '2026-01-15T00:00:00.000Z' })];
      const result = buildHistoryArchive(history, [], [], cutoff);
      expect(result.archivedCount).toBe(0);
    });
  });

  describe('shouldPromptHistoryArchive', () => {
    test('prompts when never archived', () => {
      const state = {
        lastHistoryArchiveAt: undefined,
        historyArchiveCutoff: undefined,
      };
      expect(shouldPromptHistoryArchive(state as any)).toBe(true);
    });

    test('does not prompt when recently archived', () => {
      const state = {
        lastHistoryArchiveAt: new Date().toISOString(),
        historyArchiveCutoff: getHistoryArchiveCutoff(),
      };
      expect(shouldPromptHistoryArchive(state as any)).toBe(false);
    });

    test('prompts again after 365 days', () => {
      const state = {
        lastHistoryArchiveAt: new Date(Date.now() - 400 * 24 * 60 * 60 * 1000).toISOString(),
        historyArchiveCutoff: getHistoryArchiveCutoff(),
      };
      expect(shouldPromptHistoryArchive(state as any)).toBe(true);
    });
  });

  describe('selectArchivedScope', () => {
    test('returns null when no archived stats', () => {
      expect(selectArchivedScope(undefined, 'all')).toBeNull();
      expect(selectArchivedScope(undefined, 'current')).toBeNull();
    });

    test('returns merged scope for all mode', () => {
      const stats = emptyArchivedStats('2025-12-01T00:00:00.000Z', '2026-12-03T00:00:00.000Z');
      stats.years['2025'] = {
        year: 2025,
        current: { movieEntries: 5, seriesEntries: 3, uniqueSeriesIds: [], rewatchCount: 0, bulkRuntimeMinutes: 0, ratings: {}, ratingSum: 40, ratingCount: 5, movieRatingSum: 40, movieRatingCount: 5, taggedItems: 0, genreMovie: {}, genreSeries: {}, seriesScores: {}, dayOfWeek: [0, 0, 0, 0, 0, 0, 0], timeBuckets: { morning: 0, afternoon: 0, evening: 0, night: 0 }, notesCount: 0, noteWords: 0, reviewTags: {}, criteria: {}, busiestDay: { date: '-', count: 0 }, maxStreakEver: 0 },
        past: { movieEntries: 10, seriesEntries: 7, uniqueSeriesIds: [], rewatchCount: 2, bulkRuntimeMinutes: 0, ratings: {}, ratingSum: 70, ratingCount: 10, movieRatingSum: 70, movieRatingCount: 10, taggedItems: 0, genreMovie: {}, genreSeries: {}, seriesScores: {}, dayOfWeek: [0, 0, 0, 0, 0, 0, 0], timeBuckets: { morning: 0, afternoon: 0, evening: 0, night: 0 }, notesCount: 0, noteWords: 0, reviewTags: {}, criteria: {}, busiestDay: { date: '-', count: 0 }, maxStreakEver: 0 },
        topRated: [],
      };

      const scope = selectArchivedScope(stats, 'all');
      expect(scope).not.toBeNull();
      expect(scope!.movieEntries).toBe(15);
      expect(scope!.seriesEntries).toBe(10);
    });

    test('returns only past scope for past mode', () => {
      const stats = emptyArchivedStats('2025-12-01T00:00:00.000Z', '2026-12-03T00:00:00.000Z');
      stats.years['2025'] = {
        year: 2025,
        current: { movieEntries: 5, seriesEntries: 3, uniqueSeriesIds: [], rewatchCount: 0, bulkRuntimeMinutes: 0, ratings: {}, ratingSum: 0, ratingCount: 0, movieRatingSum: 0, movieRatingCount: 0, taggedItems: 0, genreMovie: {}, genreSeries: {}, seriesScores: {}, dayOfWeek: [0, 0, 0, 0, 0, 0, 0], timeBuckets: { morning: 0, afternoon: 0, evening: 0, night: 0 }, notesCount: 0, noteWords: 0, reviewTags: {}, criteria: {}, busiestDay: { date: '-', count: 0 }, maxStreakEver: 0 },
        past: { movieEntries: 10, seriesEntries: 7, uniqueSeriesIds: [], rewatchCount: 2, bulkRuntimeMinutes: 0, ratings: {}, ratingSum: 0, ratingCount: 0, movieRatingSum: 0, movieRatingCount: 0, taggedItems: 0, genreMovie: {}, genreSeries: {}, seriesScores: {}, dayOfWeek: [0, 0, 0, 0, 0, 0, 0], timeBuckets: { morning: 0, afternoon: 0, evening: 0, night: 0 }, notesCount: 0, noteWords: 0, reviewTags: {}, criteria: {}, busiestDay: { date: '-', count: 0 }, maxStreakEver: 0 },
        topRated: [],
      };

      const scope = selectArchivedScope(stats, 'past');
      expect(scope!.movieEntries).toBe(10);
      expect(scope!.seriesEntries).toBe(7);
    });

    test('returns only current scope for current mode', () => {
      const stats = emptyArchivedStats('2025-12-01T00:00:00.000Z', '2026-12-03T00:00:00.000Z');
      stats.years['2025'] = {
        year: 2025,
        current: { movieEntries: 5, seriesEntries: 3, uniqueSeriesIds: [], rewatchCount: 0, bulkRuntimeMinutes: 0, ratings: {}, ratingSum: 0, ratingCount: 0, movieRatingSum: 0, movieRatingCount: 0, taggedItems: 0, genreMovie: {}, genreSeries: {}, seriesScores: {}, dayOfWeek: [0, 0, 0, 0, 0, 0, 0], timeBuckets: { morning: 0, afternoon: 0, evening: 0, night: 0 }, notesCount: 0, noteWords: 0, reviewTags: {}, criteria: {}, busiestDay: { date: '-', count: 0 }, maxStreakEver: 0 },
        past: { movieEntries: 10, seriesEntries: 7, uniqueSeriesIds: [], rewatchCount: 2, bulkRuntimeMinutes: 0, ratings: {}, ratingSum: 0, ratingCount: 0, movieRatingSum: 0, movieRatingCount: 0, taggedItems: 0, genreMovie: {}, genreSeries: {}, seriesScores: {}, dayOfWeek: [0, 0, 0, 0, 0, 0, 0], timeBuckets: { morning: 0, afternoon: 0, evening: 0, night: 0 }, notesCount: 0, noteWords: 0, reviewTags: {}, criteria: {}, busiestDay: { date: '-', count: 0 }, maxStreakEver: 0 },
        topRated: [],
      };

      const scope = selectArchivedScope(stats, 'current');
      expect(scope!.movieEntries).toBe(5);
      expect(scope!.seriesEntries).toBe(3);
    });
  });

  describe('getArchivedYear', () => {
    test('returns year stats when present', () => {
      const emptyScope = {
        movieEntries: 0, seriesEntries: 0, uniqueSeriesIds: [], rewatchCount: 0,
        bulkRuntimeMinutes: 0, ratings: {}, ratingSum: 0, ratingCount: 0,
        movieRatingSum: 0, movieRatingCount: 0, taggedItems: 0,
        genreMovie: {}, genreSeries: {}, seriesScores: {},
        dayOfWeek: [0,0,0,0,0,0,0], timeBuckets: {morning:0,afternoon:0,evening:0,night:0},
        notesCount: 0, noteWords: 0, reviewTags: {}, criteria: {},
        busiestDay: { date: '-', count: 0 }, maxStreakEver: 0,
      };
      const stats = emptyArchivedStats('2025-12-01T00:00:00.000Z', '2026-12-03T00:00:00.000Z');
      stats.years['2025'] = { year: 2025, current: emptyScope, past: emptyScope, topRated: [] };
      const year = getArchivedYear(stats, 2025);
      expect(year).not.toBeNull();
      expect(year!.year).toBe(2025);
    });

    test('returns null when year absent', () => {
      const stats = emptyArchivedStats('2025-12-01T00:00:00.000Z', '2026-12-03T00:00:00.000Z');
      expect(getArchivedYear(stats, 2024)).toBeNull();
    });
  });
});

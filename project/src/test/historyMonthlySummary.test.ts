import { describe, expect, it } from 'vitest';
import {
  buildHistoryMonthlySummaries,
  formatHistoryMonthLabel,
  getHistoryMonthKey,
} from '../lib/historyMonthlySummary';
import type { WatchHistoryItem } from '../types';

function makeItem(overrides: Partial<WatchHistoryItem>): WatchHistoryItem {
  return {
    id: 'h1',
    kind: 'movie',
    title: 'Film',
    rating: null,
    note: '',
    watchedAt: '2026-12-01T12:00:00',
    genres: [],
    ...overrides,
  } as WatchHistoryItem;
}

describe('historyMonthlySummary', () => {
  it('uses ratingChangedAt over watchedAt for month key', () => {
    const key = getHistoryMonthKey({
      watchedAt: '2026-11-28T12:00:00',
      ratingChangedAt: '2026-12-02T10:00:00',
    });
    expect(key).toBe('2026-12');
  });

  it('returns null for invalid dates', () => {
    expect(getHistoryMonthKey({ watchedAt: 'not-a-date' })).toBeNull();
  });

  it('formats month keys as Turkish month + year', () => {
    expect(formatHistoryMonthLabel('2026-12').toLowerCase()).toContain('2026');
    expect(formatHistoryMonthLabel('2026-12').toLowerCase()).toContain('aralık');
    expect(formatHistoryMonthLabel('bad')).toBe('bad');
  });

  it('aggregates movie/episode counts and average rating per month', () => {
    const items: WatchHistoryItem[] = [
      makeItem({ id: 'm1', kind: 'movie', rating: 8, watchedAt: '2026-12-01T12:00:00' }),
      makeItem({ id: 'm2', kind: 'movie', rating: 9.5, watchedAt: '2026-12-05T12:00:00' }),
      makeItem({ id: 'e1', kind: 'series', rating: 7, watchedAt: '2026-12-06T12:00:00' }),
      makeItem({ id: 'e2', kind: 'series', rating: null, watchedAt: '2026-12-07T12:00:00' }),
      makeItem({ id: 'old', kind: 'movie', rating: 10, watchedAt: '2026-11-30T12:00:00' }),
    ];
    const summaries = buildHistoryMonthlySummaries(items);

    const dec = summaries.get('2026-12')!;
    expect(dec.movieCount).toBe(2);
    expect(dec.episodeCount).toBe(2);
    expect(dec.totalCount).toBe(4);
    expect(dec.ratedCount).toBe(3);
    expect(dec.averageRating).toBe(8.2); // (8 + 9.5 + 7) / 3 = 8.1666 -> 8.2

    const nov = summaries.get('2026-11')!;
    expect(nov.movieCount).toBe(1);
    expect(nov.episodeCount).toBe(0);
    expect(nov.averageRating).toBe(10);
  });

  it('sets averageRating to null when no item is rated', () => {
    const summaries = buildHistoryMonthlySummaries([
      makeItem({ id: 'x', kind: 'series', rating: null, watchedAt: '2026-10-03T12:00:00' }),
    ]);
    const oct = summaries.get('2026-10')!;
    expect(oct.ratedCount).toBe(0);
    expect(oct.averageRating).toBeNull();
  });
});

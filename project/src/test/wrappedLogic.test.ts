import { describe, expect, test } from 'vitest';
import type { ExtendedAppData } from '../context/AppContext';
import type { Movie, Series, WatchHistoryItem } from '../types';
import { buildHistoryArchive } from '../lib/historyArchive';
import {
  buildWrappedSnapshot,
  getWrappedPeriodLabel,
  isWithinWrappedPeriod,
} from '../lib/wrappedLogic';

const NOW = new Date('2026-12-25T12:00:00');

function makeMovie(overrides: Partial<Movie> = {}): Movie {
  return {
    id: 'm1',
    title: 'Film',
    year: '2024',
    genres: ['Dram'],
    collectionId: null,
    watched: true,
    rating: null,
    note: '',
    watchedAt: null,
    addedAt: '2024-01-01T00:00:00',
    ...overrides,
  } as Movie;
}

function makeSeries(overrides: Partial<Series> = {}): Series {
  return {
    id: 's1',
    title: 'Dizi',
    genres: ['Dram'],
    episodes: [],
    addedAt: '2024-01-01T00:00:00',
    ...overrides,
  } as Series;
}

function makeHistory(overrides: Partial<WatchHistoryItem> = {}): WatchHistoryItem {
  return {
    id: 'h1',
    itemId: 'm1',
    kind: 'movie',
    title: 'Film',
    rating: 8,
    watchedAt: '2026-06-01T20:00:00',
    genres: ['Dram'],
    note: '',
    ...overrides,
  } as WatchHistoryItem;
}

function makeData(overrides: Partial<ExtendedAppData> = {}): ExtendedAppData {
  return {
    movies: [],
    series: [],
    history: [],
    collections: [],
    criteria: [],
    achievements: [],
    ...overrides,
  } as unknown as ExtendedAppData;
}

describe('wrappedLogic', () => {
  describe('dönem yardımcıları', () => {
    test('yıl ve son 30 gün penceresi sınırlarını doğru hesaplar', () => {
      expect(isWithinWrappedPeriod('2026-01-01T00:00:00', 'year', NOW)).toBe(true);
      expect(isWithinWrappedPeriod('2025-12-31T23:59:59', 'year', NOW)).toBe(false);
      expect(isWithinWrappedPeriod('2026-11-25T12:00:00', 'month', NOW)).toBe(true); // tam 30 gün
      expect(isWithinWrappedPeriod('2026-11-25T11:59:59', 'month', NOW)).toBe(false);
      expect(isWithinWrappedPeriod('2027-01-05T00:00:00', 'month', NOW)).toBe(false);
      expect(isWithinWrappedPeriod(null, 'month', NOW)).toBe(false);
      expect(isWithinWrappedPeriod('geçersiz', 'year', NOW)).toBe(false);
      expect(isWithinWrappedPeriod('geçersiz', 'all', NOW)).toBe(true);
    });

    test('dönem etiketleri Türkçe döner', () => {
      expect(getWrappedPeriodLabel('year', 2026)).toBe('2026 Yılı');
      expect(getWrappedPeriodLabel('month', 2026)).toBe('Son 30 Gün');
      expect(getWrappedPeriodLabel('all', 2026)).toBe('Tüm Zamanlar');
    });
  });

  describe('kapsam ayrımı: Güncel / Tümü önceden izlenenleri dışlar', () => {
    const data = makeData({
      movies: [
        makeMovie({ id: 'm1', title: 'Güncel Film', runtime: 120, watchedAt: '2026-06-01T20:00:00', rating: 8 }),
        makeMovie({ id: 'm2', title: 'Eski Güncel Film', runtime: 100, watchedAt: '2024-03-01T20:00:00', rating: 5 }),
        makeMovie({ id: 'm3', title: 'Yakın Film', runtime: 90, watchedAt: '2026-12-20T20:00:00', rating: 6 }),
        makeMovie({ id: 'p1', title: 'Önceden Film', runtime: 200, watchedAt: '2026-06-01T20:00:00', isPastWatch: true, rating: 2 }),
      ],
      history: [
        makeHistory({ id: 'h1', itemId: 'm1', title: 'Güncel Film', rating: 8, watchedAt: '2026-06-01T20:00:00' }),
        makeHistory({ id: 'h2', itemId: 'm2', title: 'Eski Güncel Film', rating: 5, watchedAt: '2024-03-01T20:00:00' }),
        makeHistory({ id: 'h3', itemId: 'm3', title: 'Yakın Film', rating: 6, watchedAt: '2026-12-20T20:00:00' }),
        makeHistory({ id: 'hp', itemId: 'p1', title: 'Önceden Film', rating: 2, watchedAt: '2026-06-01T20:00:00', isPastWatch: true }),
      ],
    });

    test('Güncel (Bu Yıl) yalnızca güncel kayıtları dönem içinde sayar', () => {
      const snap = buildWrappedSnapshot(data, { scope: 'current', period: 'year', now: NOW });
      expect(snap.period).toBe('year');
      expect(snap.isPast).toBe(false);
      expect(snap.counts.movies).toBe(2); // m1 + m3
      expect(snap.totalMinutes).toBe(210); // 120 + 90
      expect(snap.counts.rated).toBe(2);
      expect(snap.rating.average).toBe(7); // (8 + 6) / 2
      expect(snap.topPicks.map((p) => p.title)).not.toContain('Önceden Film');
      expect(snap.topPicks[0].title).toBe('Güncel Film');
      expect(snap.rating.bars.find((b) => b.score === 2)?.count).toBe(0);
    });

    test('Güncel (Son 30 Gün) yalnızca son 30 gündeki güncel kayıtları sayar', () => {
      const snap = buildWrappedSnapshot(data, { scope: 'current', period: 'month', now: NOW });
      expect(snap.period).toBe('month');
      expect(snap.counts.movies).toBe(1); // m3
      expect(snap.totalMinutes).toBe(90);
      expect(snap.rating.average).toBe(6);
      expect(snap.topPicks.map((p) => p.title)).toEqual(['Yakın Film']);
    });

    test('Tümü tüm zamanların güncel kayıtlarını alır, önceden izlenenleri asla katmaz', () => {
      const snap = buildWrappedSnapshot(data, { scope: 'all', period: 'month', now: NOW });
      expect(snap.scope).toBe('all');
      expect(snap.period).toBe('all'); // dönem yok sayılır
      expect(snap.isPast).toBe(false);
      expect(snap.counts.movies).toBe(3); // m1 + m2 + m3
      expect(snap.totalMinutes).toBe(310); // 120 + 100 + 90
      expect(snap.counts.rated).toBe(3);
      expect(snap.rating.average).toBeCloseTo(19 / 3, 5); // (8+5+6)/3
      expect(snap.topPicks.map((p) => p.title)).not.toContain('Önceden Film');
      expect(snap.topPicks.map((p) => p.title)).toContain('Eski Güncel Film');
    });

    test('Güncel (Tüm Zamanlar) ile Tümü aynı güncel veriyi verir', () => {
      const currentAll = buildWrappedSnapshot(data, { scope: 'current', period: 'all', now: NOW });
      const all = buildWrappedSnapshot(data, { scope: 'all', now: NOW });
      expect(currentAll.counts).toEqual(all.counts);
      expect(currentAll.totalMinutes).toBe(all.totalMinutes);
      expect(currentAll.rating.average).toBe(all.rating.average);
    });

    test('Önceden yalnızca önceden izlenenleri toplar ve tarih filtresini yok sayar', () => {
      const month = buildWrappedSnapshot(data, { scope: 'past', period: 'month', now: NOW });
      const year = buildWrappedSnapshot(data, { scope: 'past', period: 'year', now: NOW });
      for (const snap of [month, year]) {
        expect(snap.isPast).toBe(true);
        expect(snap.period).toBe('all');
        expect(snap.counts.movies).toBe(1);
        expect(snap.totalMinutes).toBe(200);
        expect(snap.counts.rated).toBe(1);
        expect(snap.rating.average).toBe(2);
        expect(snap.topPicks.map((p) => p.title)).toEqual(['Önceden Film']);
        expect(snap.topPicks.map((p) => p.title)).not.toContain('Güncel Film');
        expect(snap.isEmpty).toBe(false);
      }
      expect(month.counts).toEqual(year.counts);
    });

    test('boş kapsamda dostça boş durum ve varsayılan profil döner', () => {
      const empty = buildWrappedSnapshot(makeData(), { scope: 'current', period: 'year', now: NOW });
      expect(empty.isEmpty).toBe(true);
      expect(empty.totalMinutes).toBe(0);
      expect(empty.persona.title).toBe('Yeni Başlayan Sinefil');
      expect(empty.profile.nickname).toBe('Ajan');
      expect(empty.profile.agentId).toBe('SNV-0000');
      expect(empty.profile.level).toBe(1);
      expect(empty.pastYearDistribution).toEqual([]);
    });

    test('sadece geçmiş kaydı olan kullanıcıda Güncel/Tümü boş, Önceden dolu olur', () => {
      const onlyPast = makeData({
        movies: [makeMovie({ id: 'p1', title: 'Eski', isPastWatch: true, runtime: 100, watchedAt: '2026-05-01T20:00:00', rating: 8 })],
        history: [makeHistory({ id: 'hp', itemId: 'p1', title: 'Eski', isPastWatch: true, watchedAt: '2026-05-01T20:00:00', rating: 8 })],
      });
      expect(buildWrappedSnapshot(onlyPast, { scope: 'current', period: 'year', now: NOW }).isEmpty).toBe(true);
      expect(buildWrappedSnapshot(onlyPast, { scope: 'all', now: NOW }).isEmpty).toBe(true);
      const past = buildWrappedSnapshot(onlyPast, { scope: 'past', now: NOW });
      expect(past.isEmpty).toBe(false);
      expect(past.counts.movies).toBe(1);
      expect(past.totalMinutes).toBe(100);
    });
  });

  describe('dizi bölümleri ve dönem filtreleme', () => {
    const data = makeData({
      movies: [makeMovie({ id: 'm1', title: 'Bu Yılın Filmi', runtime: 100, watchedAt: '2026-02-01T20:00:00', rating: 8, keywords: ['güncelanahtar'] })],
      series: [
        makeSeries({
          id: 's1',
          title: 'Güncel Dizi',
          originalLanguage: 'en',
          cast: ['Güncel Oyuncu'],
          keywords: ['dizianahtar'],
          episodes: [
            { id: 'e1', season: 1, episode: 1, watched: true, rating: 7, note: '', watchedAt: '2025-05-01T20:00:00' },
            { id: 'e2', season: 1, episode: 2, watched: true, rating: 9, note: '', watchedAt: '2026-03-01T20:00:00' },
          ],
        }),
        makeSeries({
          id: 's2',
          title: 'Eski Dizi',
          isPastWatch: true,
          originalLanguage: 'ko',
          cast: ['Geçmiş Oyuncu'],
          episodes: [
            { id: 'e3', season: 1, episode: 1, watched: true, rating: 6, note: '', watchedAt: '2026-04-01T20:00:00' },
          ],
        }),
      ],
      history: [
        makeHistory({ id: 'hm', itemId: 'm1', title: 'Bu Yılın Filmi', rating: 8, watchedAt: '2026-02-01T20:00:00', genres: ['Dram'] }),
        makeHistory({ id: 'he1', itemId: 'e1', seriesId: 's1', kind: 'series', type: 'series', title: 'Güncel Dizi', rating: 7, watchedAt: '2025-05-01T20:00:00', genres: ['Dram'] }),
        makeHistory({ id: 'he2', itemId: 'e2', seriesId: 's1', kind: 'series', type: 'series', title: 'Güncel Dizi', rating: 9, watchedAt: '2026-03-01T20:00:00', genres: ['Dram'] }),
        makeHistory({ id: 'he3', itemId: 'e3', seriesId: 's2', kind: 'series', type: 'series', title: 'Eski Dizi', rating: 6, watchedAt: '2026-04-01T20:00:00', genres: ['Dram'], isPastWatch: true }),
      ],
    });

    test('Bu Yıl dönemi yalnızca bu yıl izlenen bölümleri sayar', () => {
      const snap = buildWrappedSnapshot(data, { scope: 'current', period: 'year', now: NOW });
      expect(snap.counts.movies).toBe(1);
      expect(snap.counts.episodes).toBe(1); // e2
      expect(snap.totalMinutes).toBe(142); // 100 + 42
      expect(snap.counts.series).toBe(1);
    });

    test('Tümü tüm güncel bölümleri sayar, önceden izlenen diziyi dışlar', () => {
      const snap = buildWrappedSnapshot(data, { scope: 'all', now: NOW });
      expect(snap.counts.movies).toBe(1);
      expect(snap.counts.episodes).toBe(2); // e1 + e2
      expect(snap.totalMinutes).toBe(184); // 100 + 2*42
      expect(snap.counts.series).toBe(1);
      expect(snap.rating.average).toBe(8); // film 8 tek puan + dizi temsilî 8
    });

    test('Önceden kapsamı yalnızca geçmiş diziyi ve bölümünü sayar', () => {
      const snap = buildWrappedSnapshot(data, { scope: 'past', now: NOW });
      expect(snap.counts.movies).toBe(0);
      expect(snap.counts.episodes).toBe(1);
      expect(snap.totalMinutes).toBe(42);
      expect(snap.topPicks.map((p) => p.title)).toEqual(['Eski Dizi']);
    });

    test('Güncel kapsamda geçmiş dizinin oyuncusu/dili/anahtar kelimesi sızmaz', () => {
      const snap = buildWrappedSnapshot(data, { scope: 'current', period: 'year', now: NOW });
      expect(snap.actors.map((a) => a.name)).not.toContain('Geçmiş Oyuncu');
      expect(snap.actors.map((a) => a.name)).toContain('Güncel Oyuncu');
      expect(snap.languages.map((l) => l.code)).not.toContain('ko');
      expect(snap.languages.map((l) => l.code)).toContain('en');
      expect(snap.keywords).toContain('güncelanahtar');
      expect(snap.keywords).toContain('dizianahtar');
    });
  });

  describe('arşiv birleştirme, tekrar izleme, DNF ve düello', () => {
    const cutoff = '2025-12-25T12:00:00';

    function buildArchivedFixture() {
      const movies = [
        makeMovie({ id: 'old-cur', title: 'Arşiv Güncel', isPastWatch: false, runtime: 100, watchedAt: '2024-04-01T20:00:00', rating: 9 }),
        makeMovie({ id: 'old-past', title: 'Arşiv Önceden', isPastWatch: true, runtime: 110, watchedAt: '2024-05-01T20:00:00', rating: 3 }),
        makeMovie({ id: 'new-cur', title: 'Canlı Güncel', isPastWatch: false, runtime: 120, watchedAt: '2026-06-01T20:00:00', rating: 7 }),
        makeMovie({ id: 'new-past', title: 'Canlı Önceden', isPastWatch: true, runtime: 90, watchedAt: '2026-07-01T20:00:00', rating: 4 }),
      ];
      const history = [
        makeHistory({ id: 'h-old-cur', itemId: 'old-cur', title: 'Arşiv Güncel', rating: 9, watchedAt: '2024-04-01T20:00:00', isPastWatch: false }),
        makeHistory({ id: 'h-old-past', itemId: 'old-past', title: 'Arşiv Önceden', rating: 3, watchedAt: '2024-05-01T20:00:00', isPastWatch: true }),
        makeHistory({ id: 'h-new-cur', itemId: 'new-cur', title: 'Canlı Güncel', rating: 7, watchedAt: '2026-06-01T20:00:00', isPastWatch: false }),
        makeHistory({ id: 'h-new-past', itemId: 'new-past', title: 'Canlı Önceden', rating: 4, watchedAt: '2026-07-01T20:00:00', isPastWatch: true }),
      ];
      // Aynı film için ikinci izleme (canlı güncel) + eski arşivde bir tekrar sayacı
      history.push(makeHistory({ id: 'h-new-rewatch', itemId: 'new-cur', title: 'Canlı Güncel', rating: 8, watchedAt: '2026-08-01T20:00:00', isRewatch: true }));
      const archived = buildHistoryArchive(history, movies, [], cutoff);
      return {
        movies,
        data: makeData({ movies, history: archived.keptHistory, archivedStats: archived.archivedStats }),
        archivedStats: archived.archivedStats,
      };
    }

    test('Güncel kapsam arşivdeki güncel kayıtları ekler, arşiv geçmişini katmaz', () => {
      const { data } = buildArchivedFixture();
      const snap = buildWrappedSnapshot(data, { scope: 'current', period: 'all', now: NOW });
      expect(snap.counts.rated).toBe(3); // 9 (arşiv güncel) + 7 + 8 (canlı güncel; tekrar dahil)
      // StatsPage ile aynı motor: avgTotal canlı puanlardan hesaplanır (7 + 8) / 2.
      expect(snap.rating.average).toBeCloseTo(7.5, 5);
      expect(snap.topPicks.map((p) => p.title)).toContain('Arşiv Güncel');
      expect(snap.topPicks.map((p) => p.title)).not.toContain('Arşiv Önceden');
      expect(snap.topPicks.map((p) => p.title)).not.toContain('Canlı Önceden');
      expect(snap.rating.bars.find((b) => b.score === 3)?.count).toBe(0);
    });

    test('Önceden kapsamı arşivdeki geçmiş kayıtları canlı geçmişle birleştirir', () => {
      const { data } = buildArchivedFixture();
      const snap = buildWrappedSnapshot(data, { scope: 'past', now: NOW });
      expect(snap.counts.movies).toBe(2); // old-past + new-past
      expect(snap.counts.rated).toBe(2);
      // avgTotal canlı geçmiş puanından gelir (arşiv puanı dağılımda ve avgMovie'de korunur).
      expect(snap.rating.average).toBeCloseTo(4, 5);
      expect(snap.topPicks.map((p) => p.title)).toEqual(expect.arrayContaining(['Arşiv Önceden', 'Canlı Önceden']));
      expect(snap.topPicks.map((p) => p.title)).not.toContain('Arşiv Güncel');
    });

    test('Arşiv toplamları ikinci kez sayılmaz (idempotent birleştirme)', () => {
      const { data, archivedStats } = buildArchivedFixture();
      const before = buildWrappedSnapshot(data, { scope: 'current', period: 'all', now: NOW });
      const again = buildHistoryArchive(data.history, data.movies, [], cutoff, archivedStats);
      const after = buildWrappedSnapshot({ ...data, archivedStats: again.archivedStats }, { scope: 'current', period: 'all', now: NOW });
      expect(after.counts.rated).toBe(before.counts.rated);
      expect(after.rating.average).toBe(before.rating.average);
      expect(after.totalMinutes).toBe(before.totalMinutes);
    });

    test('Tekrar izlemeler kapsam ve döneme göre sayılır', () => {
      const { data } = buildArchivedFixture();
      const snap = buildWrappedSnapshot(data, { scope: 'current', period: 'all', now: NOW });
      expect(snap.rewatches.total).toBe(1);
      expect(snap.rewatches.archivedCount).toBe(0);
      expect(snap.rewatches.items[0].title).toBe('Canlı Güncel');
      expect(snap.rewatches.items[0].count).toBe(1);
      expect(snap.rewatches.items[0].firstRating).toBe(7);
      expect(snap.rewatches.items[0].lastRating).toBe(8);

      const outsidePeriod = buildWrappedSnapshot(data, { scope: 'current', period: 'year', now: NOW });
      expect(outsidePeriod.rewatches.total).toBe(1);

      const past = buildWrappedSnapshot(data, { scope: 'past', now: NOW });
      expect(past.rewatches.total).toBe(0);
    });

    test('DNF ve düello istatistikleri kapsam dışındaki kayıtları karıştırmaz', () => {
      const movies = [
        makeMovie({ id: 'cur', title: 'Güncel', abandoned: true, autopsyReasons: ['Sıkıcı'], rating: 6, calibratedScore: 4, duelCount: 1 }),
        makeMovie({ id: 'past', title: 'Geçmiş', isPastWatch: true, abandoned: true, autopsyReasons: ['Çok uzun'], rating: 8, calibratedScore: 9, duelCount: 1 }),
      ];
      const data = makeData({ movies });
      const current = buildWrappedSnapshot(data, { scope: 'current', period: 'all', now: NOW });
      expect(current.dnf.count).toBe(1);
      expect(current.dnf.topReason).toEqual({ reason: 'Sıkıcı', count: 1 });
      expect(current.duels.total).toBe(1);
      expect(current.duels.mostShifted?.title).toBe('Güncel');
      expect(current.duels.maxShift).toBe(2);

      const past = buildWrappedSnapshot(data, { scope: 'past', now: NOW });
      expect(past.dnf.count).toBe(1);
      expect(past.dnf.topReason).toEqual({ reason: 'Çok uzun', count: 1 });
      expect(past.duels.total).toBe(1);
      expect(past.duels.mostShifted?.title).toBe('Geçmiş');
    });

    test('Önceden yıl dağılımı yalnızca arşivdeki geçmiş kayıtlardan gelir', () => {
      const movies = [
        makeMovie({ id: 'p23', title: '2023 Film', isPastWatch: true, watchedAt: '2023-03-01T20:00:00' }),
        makeMovie({ id: 'p24', title: '2024 Film', isPastWatch: true, watchedAt: '2024-03-01T20:00:00' }),
        makeMovie({ id: 'c24', title: '2024 Güncel', isPastWatch: false, watchedAt: '2024-04-01T20:00:00' }),
        makeMovie({ id: 'p26', title: 'Canlı Geçmiş', isPastWatch: true, watchedAt: '2026-05-01T20:00:00' }),
      ];
      const history = [
        makeHistory({ id: 'h23', itemId: 'p23', title: '2023 Film', isPastWatch: true, watchedAt: '2023-03-01T20:00:00', rating: 8 }),
        makeHistory({ id: 'h24', itemId: 'p24', title: '2024 Film', isPastWatch: true, watchedAt: '2024-03-01T20:00:00', rating: 7 }),
        makeHistory({ id: 'hc24', itemId: 'c24', title: '2024 Güncel', isPastWatch: false, watchedAt: '2024-04-01T20:00:00', rating: 9 }),
        makeHistory({ id: 'h26', itemId: 'p26', title: 'Canlı Geçmiş', isPastWatch: true, watchedAt: '2026-05-01T20:00:00', rating: 6 }),
      ];
      const archived = buildHistoryArchive(history, movies, [], '2025-12-25T12:00:00');
      const snap = buildWrappedSnapshot(
        makeData({ movies, history: archived.keptHistory, archivedStats: archived.archivedStats }),
        { scope: 'past', now: NOW },
      );
      expect(snap.pastYearDistribution).toEqual([
        { year: '2023', count: 1, movieEntries: 1, seriesEntries: 0 },
        { year: '2024', count: 1, movieEntries: 1, seriesEntries: 0 },
      ]);
      expect(snap.counts.movies).toBe(3); // arşiv 2 + canlı 1
    });
  });

  describe('profil ve kişilik', () => {
    test('profil bilgileri ve açılan kademe sayısı veriden gelir', () => {
      const data = makeData({
        nickname: 'Erhan',
        agentId: 'SNV-ABCD-1234',
        level: 12,
        totalXp: 3456,
        achievements: [
          { achievementId: 'movie_add', current: 10, unlockedTiers: ['bronze', 'silver'], lastNotifiedTier: 'silver' },
          { achievementId: 'series_add', current: 1, unlockedTiers: ['bronze'], lastNotifiedTier: 'bronze' },
        ] as unknown as ExtendedAppData['achievements'],
      });
      const snap = buildWrappedSnapshot(data, { scope: 'current', period: 'year', now: NOW });
      expect(snap.profile).toEqual({
        nickname: 'Erhan',
        agentId: 'SNV-ABCD-1234',
        level: 12,
        totalXp: 3456,
        unlockedTierCount: 3,
      });
    });

    test('gece izlemeleri Gece Baykuşu kişiliğini tetikler', () => {
      const watchedAt = '2026-06-01T02:00:00';
      const movies = [1, 2, 3].map((index) =>
        makeMovie({ id: `m${index}`, title: `Gece Filmi ${index}`, watchedAt, runtime: 90 })
      );
      const history = movies.map((movie) =>
        makeHistory({ id: `h-${movie.id}`, itemId: movie.id, title: movie.title, watchedAt, rating: 8 })
      );
      const data = makeData({ movies, history });
      const snap = buildWrappedSnapshot(data, { scope: 'current', period: 'year', now: NOW });
      expect(snap.persona.title).toBe('Gece Baykuşu');
    });
  });
});

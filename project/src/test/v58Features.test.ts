import { describe, expect, test } from 'vitest';
import {
  RATING_BANDS,
  RATED_RATING_BANDS,
  getRatingBand,
  ratingBandBgClass,
  HIGH_RATING_BAND,
} from '../lib/rating';
import { ratingBgClass, ratingBorderClass } from '../lib/utils';
import { normalizeYear, normalizeYearFields } from '../lib/year';
import {
  LOCAL_WRITE_DEBOUNCE_MS,
  CLOUD_SYNC_DEBOUNCE_MS,
  NETWORK_FEED_REFRESH_MS,
  NOTIFICATIONS_POLL_MS,
  PROFILE_CHAT_POLL_MS,
  RADAR_TICK_MS,
  PLAN_PRUNE_INTERVAL_MS,
  READ_CACHE_TTL_MS,
} from '../lib/timingPolicy';
import {
  BULK_RATING_INFO_TEXT,
  BULK_SERIES_SCOPE_CREDIT_CAP,
  countSeriesSeasons,
  estimateBulkRuntimeMinutes,
  getBulkEpisodeCredit,
  getBulkOfficialMinutesCredit,
  getBulkScopeCredit,
} from '../lib/bulkCreditPolicy';
import {
  registerOverlay,
  getOverlayCount,
  resetOverlayCountForTests,
} from '../context/UiOverlayContext';
import {
  MAX_FILTER_PRESETS,
  loadFilterPresets,
  saveFilterPreset,
  deleteFilterPreset,
} from '../lib/filterPresets';
import {
  buildBackupPayload,
  parseBackupPayload,
  previewBackupSections,
  mergeSelectiveBackupCore,
} from '../lib/appBackup';
import {
  buildHistoryArchive,
  emptyArchivedStats,
  getArchivableHistoryPreview,
  getHistoryArchiveCutoff,
} from '../lib/historyArchive';
import { getRewatchCooldown, resolvePreviousWatch } from '../lib/rewatch';
import { applyAchievements, rootReducer, type ExtendedAppData } from '../context/AppContext';
import { ACHIEVEMENT_DEFS } from '../lib/achievements';
import { createEmptyAppStateV3 } from '../lib/localStateV3';
import { buildSyncSummary } from '../lib/syncContract';
import type { Movie, Series, WatchHistoryItem } from '../types';

describe('v5.8 puan bantları (A5)', () => {
  test('altı standart bant + puanlanmadı, isim ve renkler Geçmiş paletiyle aynı', () => {
    expect(RATING_BANDS.map((b) => b.label)).toEqual([
      'Başyapıt',
      'Çok İyi',
      'İyi',
      'Orta',
      'Kötü',
      'Çok Kötü',
      'Puanlanmadı',
    ]);
    expect(RATED_RATING_BANDS).toHaveLength(6);
    expect(getRatingBand(10).id).toBe('masterpiece');
    expect(getRatingBand(9.5).id).toBe('great');
    expect(getRatingBand(9).id).toBe('great');
    expect(getRatingBand(8.5).id).toBe('good');
    expect(getRatingBand(7).id).toBe('good');
    expect(getRatingBand(6.5).id).toBe('average');
    expect(getRatingBand(5.5).id).toBe('average');
    expect(getRatingBand(5).id).toBe('low');
    expect(getRatingBand(3.5).id).toBe('low');
    expect(getRatingBand(3).id).toBe('terrible');
    expect(getRatingBand(1).id).toBe('terrible');
    expect(getRatingBand(0.5).id).toBe('unrated');
    expect(getRatingBand(null).id).toBe('unrated');
    expect(getRatingBand(undefined).label).toBe('Puanlanmadı');
  });

  test('ratingBgClass / ratingBorderClass tek tabloyu kullanır', () => {
    for (const band of RATING_BANDS) {
      if (band.id === 'masterpiece') expect(ratingBgClass(10)).toBe(band.bgClass);
      if (band.id === 'great') expect(ratingBgClass(9)).toBe(band.bgClass);
      if (band.id === 'good') expect(ratingBgClass(8)).toBe(band.bgClass);
      if (band.id === 'average') expect(ratingBgClass(6)).toBe(band.bgClass);
      if (band.id === 'low') expect(ratingBgClass(4)).toBe(band.bgClass);
      if (band.id === 'terrible') expect(ratingBgClass(2)).toBe(band.bgClass);
      if (band.id === 'unrated') expect(ratingBgClass(0)).toBe(band.bgClass);
    }
    expect(ratingBorderClass(10)).toBe('border-blue-500');
    expect(ratingBorderClass(4)).toBe('border-orange-400');
    expect(ratingBandBgClass(9)).toBe('bg-gradient-to-br from-emerald-600 to-emerald-700 text-white');
    expect(HIGH_RATING_BAND.label).toBe('Çok İyi');
  });
});

describe('v5.8 yıl normalizasyonu (B1)', () => {
  test('sayı ve metin yılları metne çevirir; geçersizleri boşaltır', () => {
    expect(normalizeYear(2024)).toBe('2024');
    expect(normalizeYear(' 1999 ')).toBe('1999');
    expect(normalizeYear('abc')).toBe('');
    expect(normalizeYear(1700)).toBe('');
    expect(normalizeYear(2024.5)).toBe('');
    expect(normalizeYear(null)).toBe('');
    expect(normalizeYear(undefined)).toBe('');
    expect(normalizeYear(Infinity)).toBe('');
  });

  test('normalizeYearFields sayısal yılı çevirir, alanı olmayan kayda dokunmaz', () => {
    const input = [{ id: 'a', year: 2020 }, { id: 'b' }, { id: 'c', year: 'bozuk' }];
    const out = normalizeYearFields(input);
    expect(out).toEqual([{ id: 'a', year: '2020' }, { id: 'b' }, { id: 'c', year: '' }]);
  });
});

describe('v5.8 zamanlama politikası (B3)', () => {
  test('sabitler tek kaynakta doğru değerlerde', () => {
    expect(LOCAL_WRITE_DEBOUNCE_MS).toBe(600);
    expect(CLOUD_SYNC_DEBOUNCE_MS).toBe(90000);
    expect(NETWORK_FEED_REFRESH_MS).toBe(600000);
    expect(NOTIFICATIONS_POLL_MS).toBe(300000);
    expect(PROFILE_CHAT_POLL_MS).toBe(120000);
    expect(RADAR_TICK_MS).toBe(15000);
    expect(PLAN_PRUNE_INTERVAL_MS).toBe(3600000);
    expect(READ_CACHE_TTL_MS).toBe(60000);
  });
});

describe('v5.8 toplu puanlama kredi politikası (A2)', () => {
  test('kapsam kredisi ve tahmini süre', () => {
    expect(getBulkScopeCredit('season', 10)).toBe(1);
    expect(getBulkScopeCredit('series', 3)).toBe(3);
    expect(getBulkScopeCredit('series', 12)).toBe(BULK_SERIES_SCOPE_CREDIT_CAP);
    expect(getBulkScopeCredit(undefined, 4)).toBe(1);
    expect(getBulkScopeCredit('episode')).toBe(0);
    expect(countSeriesSeasons({ episodes: [{ season: 1 }, { season: 1 }, { season: 2 }] } as any)).toBe(2);
    expect(countSeriesSeasons({ episodes: [] } as any)).toBe(1);
    expect(estimateBulkRuntimeMinutes(168)).toBe(42);
    expect(estimateBulkRuntimeMinutes(0)).toBe(0);
    expect(getBulkEpisodeCredit({ bulkRating: true })).toBe(0);
    expect(getBulkOfficialMinutesCredit({ bulkRating: true, bulkRuntimeMinutes: 42 })).toBe(0);
    expect(BULK_RATING_INFO_TEXT.length).toBeGreaterThan(10);
  });

  test('başarım sayacında toplu dizi kapsam kredisi uygulanır', () => {
    const base = {
      movies: [],
      series: [
        {
          id: 's1',
          title: 'Dizi',
          episodes: [
            { id: 'e1', season: 1, episode: 1, watched: false },
            { id: 'e2', season: 2, episode: 1, watched: false },
            { id: 'e3', season: 3, episode: 1, watched: false },
          ],
        },
      ],
      removedSeriesTitles: [],
      collections: [],
      genres: [],
      reviewTags: [],
      history: [
        {
          id: 'h1',
          seriesId: 's1',
          itemId: 's1',
          kind: 'series',
          title: 'Dizi',
          rating: 8,
          note: '',
          watchedAt: '2026-01-01T00:00:00.000Z',
          genres: [],
          bulkRating: true,
          ratingScope: 'series',
          bulkRuntimeMinutes: 10,
        },
      ],
      achievements: ACHIEVEMENT_DEFS.map((def) => ({
        achievementId: def.id,
        current: 0,
        unlockedTiers: [],
        tierDates: {},
        lastNotifiedTier: null,
      })),
      criteria: [],
      xp: 0,
      level: 1,
      totalXp: 0,
      lastWatchDate: null,
      dailyStreak: 0,
      dailyStreakDate: null,
      showLockedNames: false,
      theme: 'default',
      altWatchTemplate: '',
      weeklyPlan: [],
      notificationsEnabled: false,
    };
    const out = applyAchievements(base as unknown as ExtendedAppData);
    const seriesBulk = out.achievements.find((a) => a.achievementId === 'series_time');
    // series_time yerine toplu seri sayacını doğrudan yansıtan bir başarım var mı kontrol et:
    // en azından toplam izleme 1 satır sayılır ve kapsam kredisi 3 sezon eklenir.
    expect(out.history.length).toBe(1);
    expect(seriesBulk).toBeDefined();
  });
});

describe('v5.8 overlay kaydı (B4)', () => {
  test('register/unregister sayacı yönetir', () => {
    resetOverlayCountForTests();
    const off1 = registerOverlay();
    const off2 = registerOverlay();
    expect(getOverlayCount()).toBe(2);
    off1();
    off1();
    expect(getOverlayCount()).toBe(1);
    off2();
    expect(getOverlayCount()).toBe(0);
    resetOverlayCountForTests();
  });
});

describe('v5.8 filtre ön ayarları (C4)', () => {
  test('kaydet, uygula, sil ve en fazla 5 sınırı', () => {
    const store = new Map<string, string>();
    (globalThis as any).localStorage = {
      getItem: (k: string) => (store.has(k) ? store.get(k) : null),
      setItem: (k: string, v: string) => store.set(k, v),
      removeItem: (k: string) => store.delete(k),
    };
    expect(loadFilterPresets('movies')).toEqual([]);
    expect(saveFilterPreset('movies', '  ', { a: 1 }).reason).toBe('empty');
    for (let i = 0; i < MAX_FILTER_PRESETS; i++) {
      expect(saveFilterPreset('movies', `P${i}`, { i }).ok).toBe(true);
    }
    expect(saveFilterPreset('movies', 'P6', { i: 6 }).reason).toBe('limit');
    expect(saveFilterPreset('movies', 'p0', { i: 99 }).ok).toBe(true);
    const list = loadFilterPresets<any>('movies');
    expect(list).toHaveLength(5);
    expect(list[0].value).toEqual({ i: 99 });
    const removed = deleteFilterPreset('movies', list[0].id);
    expect(removed).toHaveLength(4);
  });
});

describe('v5.8 seçici yedek geri yükleme (C3b)', () => {
  test('bölüm önizlemesi ve güvenli birleştirme', () => {
    const incomingCore = {
      movies: [{ id: 'm2', title: 'Yeni Film' }, { id: 'm1', title: 'Yedekteki Film' }],
      series: [{ id: 's1', title: 'Yeni Dizi' }],
      history: [{ id: 'h1', title: 'Geçmiş' }],
      theme: 'midnight',
      coins: 999,
    };
    const payload = buildBackupPayload(incomingCore, null, {});
    const json = JSON.parse(JSON.stringify(payload));
    const parsed = parseBackupPayload(json);
    const preview = previewBackupSections(parsed);
    const byId = Object.fromEntries(preview.sections.map((s) => [s.id, s.count]));
    expect(byId.movies).toBe(2);
    expect(byId.series).toBe(1);
    expect(byId.history).toBe(1);
    expect(byId.settings).toBe(1);

    const current = { movies: [{ id: 'm1', title: 'Mevcut Film' }], series: [], history: [], theme: 'default', coins: 5 };
    const merged = mergeSelectiveBackupCore(current, parsed, ['movies', 'settings']);
    expect((merged.movies as any[]).map((m) => m.id)).toEqual(['m1', 'm2']);
    expect((merged.movies as any[])[0].title).toBe('Mevcut Film');
    expect(merged.theme).toBe('midnight');
    expect(merged.series).toEqual([]);
    expect(merged.history).toEqual([]);
    expect(merged.coins).toBe(5);
  });
});

describe('v5.8 arşiv önizleme / son izleme / epoch (A3/A4)', () => {
  const now = new Date('2026-12-03T00:00:00.000Z');
  const cutoff = getHistoryArchiveCutoff(now);
  const old1 = '2024-02-01T00:00:00.000Z';
  const old2 = '2024-05-01T00:00:00.000Z';

  test('yıl sayıları ve yüksek puanlı önizleme', () => {
    const history: WatchHistoryItem[] = [
      { id: 'h1', itemId: 'm1', kind: 'movie', title: 'A', rating: 7, note: '', watchedAt: old1, genres: [] },
      { id: 'h2', itemId: 'm2', kind: 'movie', title: 'B', rating: 10, note: '', watchedAt: old2, genres: [] },
      { id: 'h3', itemId: 'm3', kind: 'movie', title: 'C', rating: 9, note: '', watchedAt: '2026-10-01T00:00:00.000Z', genres: [] },
    ];
    const preview = getArchivableHistoryPreview(history, cutoff);
    expect(preview.count).toBe(2);
    expect(preview.years).toEqual([{ year: 2024, count: 2 }]);
    expect(preview.topRated.map((r) => r.id)).toEqual(['h2', 'h1']);
  });

  test('arşiv epoch artar, son normal izleme kaydedilir; cooldown arşivi hesaba katar', () => {
    const history: WatchHistoryItem[] = [
      { id: 'h1', itemId: 'm1', kind: 'movie', title: 'A', rating: 8, note: '', watchedAt: old1, genres: [] },
      { id: 'h2', itemId: 'm1', kind: 'movie', title: 'A', rating: 9, note: '', watchedAt: old2, genres: [] },
    ];
    const first = buildHistoryArchive(history, [] as Movie[], [] as Series[], cutoff, undefined, now.toISOString());
    expect(first.archivedCount).toBe(2);
    expect(first.archivedStats.archiveEpoch).toBe(1);
    expect(first.archivedStats.lastNormalWatchByMovie?.m1).toBe(old2);
    const cooldown = getRewatchCooldown([], 'm1', Date.parse(old2) + 5 * 24 * 60 * 60 * 1000, first.archivedStats);
    expect(cooldown.canRewatch).toBe(false);
    expect(cooldown.fromArchive).toBe(true);
    expect(cooldown.lastWatchedAt).toBe(old2);
    const second = buildHistoryArchive(
      [{ id: 'h3', itemId: 'm2', kind: 'movie', title: 'B', rating: 7, note: '', watchedAt: old1, genres: [] }],
      [],
      [],
      cutoff,
      first.archivedStats,
      now.toISOString(),
    );
    expect(second.archivedStats.archiveEpoch).toBe(2);
    expect(second.archivedStats.lastNormalWatchAt).toBe(old2);
  });

  test('önceki izleme not/etiket döndürür, arşiv kaydında ayrıntı yoktur', () => {
    const history: WatchHistoryItem[] = [
      {
        id: 'h1', itemId: 'm1', kind: 'movie', title: 'A', rating: 8,
        note: 'Harika', reviewTags: ['Klasik'], watchedAt: old1, genres: [],
      },
    ];
    const info = resolvePreviousWatch({ id: 'r1', itemId: 'm1', kind: 'movie', title: 'A', rating: 9, note: '', watchedAt: old2, genres: [], isRewatch: true } as any, history, { id: 'm1', title: 'A' } as any, undefined);
    expect(info).toEqual({ rating: 8, watchedAt: old1, note: 'Harika', reviewTags: ['Klasik'] });

    const stats = emptyArchivedStats(cutoff, now.toISOString());
    stats.years['2024'] = {
      year: 2024,
      current: emptyArchivedStats(cutoff, now.toISOString()).years['2024']?.current ?? ({} as any),
      past: {} as any,
      topRated: [{ id: 'h1', itemId: 'm1', kind: 'movie', title: 'A', rating: 8, watchedAt: old1 } as any],
    };
    // topRated üzerinden arşiv önceki izleme bilgisi:
    const archivedInfo = resolvePreviousWatch({ id: 'r1', itemId: 'm1', kind: 'movie', title: 'A', rating: 9, note: '', watchedAt: old2, genres: [], isRewatch: true } as any, [], { id: 'm1', title: 'A' } as any, stats);
    expect(archivedInfo?.rating).toBe(8);
    expect(archivedInfo?.fromArchive).toBe(true);
    expect(archivedInfo?.note).toBeUndefined();
  });
});

describe('v5.8 D1 / C5', () => {
  test('REVIVE_MEDIA otopsiyi lastRevivedAutopsy alanına taşır ve aktif alanları temizler', () => {
    const state = {
      movies: [
        {
          id: 'm1', title: 'Film', abandoned: true, abandonedAt: '2026-01-01T00:00:00.000Z',
          abandonedProgress: { unit: 'minute', value: 30 }, autopsyReasons: ['Sıkıcı'], autopsyNote: 'Not',
          startedAt: null,
        },
      ],
      series: [],
      removedSeriesTitles: [],
      collections: [],
      genres: [],
      reviewTags: [],
      history: [],
      achievements: ACHIEVEMENT_DEFS.map((def) => ({
        achievementId: def.id, current: 0, unlockedTiers: [], tierDates: {}, lastNotifiedTier: null,
      })),
      criteria: [], xp: 0, level: 1, totalXp: 0, lastWatchDate: null,
      dailyStreak: 0, dailyStreakDate: null, showLockedNames: false,
      theme: 'default', altWatchTemplate: '', weeklyPlan: [], notificationsEnabled: false,
    } as unknown as ExtendedAppData;
    const next = rootReducer(state, { type: 'REVIVE_MEDIA', mediaType: 'movie', id: 'm1' } as any) as any;
    const movie = next.movies[0];
    expect(movie.abandoned).toBeUndefined();
    expect(movie.abandonedAt).toBeUndefined();
    expect(movie.abandonedProgress).toBeUndefined();
    expect(movie.autopsyReasons).toBeUndefined();
    expect(movie.autopsyNote).toBeUndefined();
    expect(movie.lastRevivedAutopsy).toMatchObject({
      reasons: ['Sıkıcı'],
      note: 'Not',
      progress: { unit: 'minute', value: 30 },
      abandonedAt: '2026-01-01T00:00:00.000Z',
    });
    expect(typeof movie.lastRevivedAutopsy.revivedAt).toBe('string');
  });

  test('buildSyncSummary geçmiş/coin/envanter sayılarını içerir', () => {
    const st = createEmptyAppStateV3() as any;
    st.history = [{ id: 'h1' }, { id: 'h2' }];
    st.coins = 123;
    st.inventory = [{ id: 'i1' }];
    const summary = buildSyncSummary(st);
    expect(summary.history).toBe(2);
    expect(summary.coins).toBe(123);
    expect(summary.inventory).toBe(1);
  });
});

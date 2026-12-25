import type {
  AchievementProgress,
  HistoryEntryCore,
  ActiveContract,
  ActiveEffect,
  CoinTx,
  Collection,
  ContractHistoryEntry,
  EquippedItems,
  ExternalActionTemplate,
  InventoryEntry,
  MarketStats,
  Movie,
  RatingCriterion,
  Series,
  WatchHistoryItem,
  WeeklyPlanItem,
} from '../types';
import type { DeletedItem } from '../lib/syncMerge';

/* =========================================================================
   GEÇMİŞ ARŞİVİ — 1 YAŞINDAN ESKİ KAYITLARIN ÖZETİ
   -------------------------------------------------------------------------
   Ayrıntılı geçmiş kayıtları silinirken istatistiklerin, Wrapped yıllarının
   ve başarım sayaçlarının geriye dönük bozulmaması için tutulan hafif özet.
   `history` yalnız son 365 günü taşır; bu blok daha eski yılların toplamlarını
   ve başarım sayaçlarını saklar.
   ========================================================================= */

/** Yıl/arşiv içindeki tek bir kapsamın (current veya past) toplamları. */
export interface ArchivedScopeStats {
  movieEntries: number;
  seriesEntries: number;
  /** Aynı dizinin tekrar sayılmaması için benzersiz dizi kimlikleri. */
  uniqueSeriesIds: string[];
  rewatchCount: number;
  bulkRuntimeMinutes: number;
  /** Puan → kayıt sayısı. */
  ratings: Record<string, number>;
  ratingSum: number;
  ratingCount: number;
  /** Yalnız film puanları: avgMovie arşivden de hesaplanabilsin. */
  movieRatingSum: number;
  movieRatingCount: number;
  /** En az bir inceleme etiketi taşıyan kayıt sayısı. */
  taggedItems: number;
  genreMovie: Record<string, { count: number; ratingSum: number; ratedCount: number }>;
  genreSeries: Record<string, { count: number; ratingSum: number; ratedCount: number }>;
  /** Dizi başına temsilî puan (genel > sezon > bölüm ortalaması). */
  seriesScores: Record<string, number>;
  dayOfWeek: number[];
  timeBuckets: { morning: number; afternoon: number; evening: number; night: number };
  notesCount: number;
  noteWords: number;
  reviewTags: Record<string, { count: number; ratingSum: number; ratedCount: number }>;
  criteria: Record<string, { sum: number; count: number }>;
  busiestDay: { date: string; count: number };
  maxStreakEver: number;
}

/** Wrapped'te eski yılların boş kalmaması için yılın öne çıkan kayıtları. */
export interface ArchivedTopItem extends HistoryEntryCore {}

export interface ArchivedYearStats {
  year: number;
  current: ArchivedScopeStats;
  past: ArchivedScopeStats;
  topRated: ArchivedTopItem[];
}

/**
 * Başarım motorunun geçmişten ürettiği sayaçların arşiv katkısı.
 * `applyAchievements` bu değerleri canlı geçmişten hesapladığı `M` nesnesine
 * ekler; böylece eski kayıtlar silindiğinde kazanılmış kademeler geri alınmaz.
 */
export interface ArchivedActivity {
  tens: number;
  nines: number;
  low3: number;
  low2: number;
  rated: number;
  ratedWithNote: number;
  noted: number;
  epicNotes: number;
  emptyNotes: number;
  trashNotes: number;
  capsNotes: number;
  nightOwl: number;
  weekendWatcher: number;
  newYearLonely: number;
  lightSpeed: number;
  morningSweet: number;
  nostalgia: number;
  movieRated: number;
  movieHasTen: boolean;
  seriesBulkCount: number;
  marathonDays: number;
  maxSeriesDay: number;
  maxWeekendMovies: number;
  caveman: number;
  maxLoyalty: number;
  maxGap: number;
  couchPotatoDays: number;
  /** Puan değerleri (tekilleştirme için küçük liste). */
  uniqueRatings: number[];
  movieGenreCounts: Record<'action' | 'comedy' | 'drama' | 'horror' | 'scifi', number>;
  seriesGenreCounts: Record<'action' | 'comedy' | 'drama' | 'horror' | 'scifi', number>;
  uniqueGenres: string[];
  maxMovieDayStreak: number;
  maxSeriesDayStreak: number;
  shortDayProfit: number;
  totalWatch: number;
  moviesHistory: number;
  seriesHistory: number;
  rewatchCount: number;
}

export interface ArchivedStats {
  version: 1;
  /** Bu tarihten (ISO) eski kayıtlar arşivdedir. */
  cutoff: string;
  years: Record<string, ArchivedYearStats>;
  activity: ArchivedActivity;
  lastArchivedAt: string;
  /**
   * Özete dahil edilmiş geçmiş kayıtlarının kimlikleri. Bulut birleştirmeleri
   * aynı kaydı ikinci kez özetlemesin diye tutulur. Eski arşivlerde yoktur.
   */
  archivedIds?: string[];
  /** Arşiv sürüm sayacı; eski epoch'un cutoff öncesi kayıtları birleştirmede reddedilir. */
  archiveEpoch?: number;
  /** Arşivdeki en son normal (past olmayan) izleme tarihi. */
  lastNormalWatchAt?: string;
  /** Film bazında arşivdeki son normal izleme tarihi (tekrar izleme beklemesi için). */
  lastNormalWatchByMovie?: Record<string, string>;
}

/* =========================================================================
   UYGULAMA DURUMU (V3) — TEK KANONİK YEREL KAYIT
   -------------------------------------------------------------------------
   Bu dosya SADECE tipleri tanımlar (davranış yok). V3'e geçişin amacı:

   1) XP artık TÜRETİLMEZ. Tek kaynak `xpEvents` defteridir (ledger).
      `totalXp = sum(xpEvents.amount)` — başka hiçbir alan (başarım listesi,
      görev listesi, bonusXp, xpBaseline, bulut toplamı) XP'yi beslemez.
   2) Yerel kayıt sürüm numarası taşır (`schemaVersion`) ve sunucu revizyonu
      ile karşılaştırılabilir (`revision`). Senkron protokolü için bkz.
      `src/types/sync.ts` ve `docs/sync-contract.md`.

   GÖÇ (migration) NOTU:
   V2 durumu (ExtendedAppData + 'sinevia-quests-v1' + 'sinevia-tutorial-v1'
   + 'sinevia-academy-ui-v1') düz alanlar halinde bu tipe taşınır. Eski
   türetilmiş XP alanları (`totalXp`, `xp`, `bonusXp`, `xpBaseline`) BİLEREK
   bu tipte yoktur; göç sırasında tek seferlik `xpEvents` kayıtlarına çevrilir
   (kaynak: 'legacy' / 'legacy-cloud' / 'adjustment'). Eşlenemeyen eski
   alanlar `legacy` torbasına konur — böylece hiçbir veri sessizce kaybolmaz.
   ========================================================================= */

/** XP defteri kaydının kaynağı. Yeni kaynak eklemek şema değişikliğidir. */
export type XpEventSource =
  /** Başarım kademesi açıldı (sourceId = `ach:<achievementId>:<tier>`). */
  | 'achievement'
  /** Görev tamamlandı (sourceId = `quest:<questId>`). */
  | 'quest'
  /** Sözleşme (contract) tamamlandı (sourceId = `contract:<instanceId>`). */
  | 'contract'
  /** Pazar alışverişi / dönüşüm (sourceId = `<itemId>:<refId>` gibi tekil anahtar). */
  | 'market'
  /** Sistem ödülü: karşılama, streak, telafi (sourceId = sistem anahtarı). */
  | 'system'
  /** V2 yerel durumundan devralınan toplam XP. */
  | 'legacy'
  /** Bulut arşivinden devralınan toplam XP. */
  | 'legacy-cloud'
  /** Elle yapılan düzeltme (pozitif veya negatif olabilir). */
  | 'adjustment';

/**
 * Tek bir XP hareketi. Defter APPEND-ONLY'dir; silme/düzenleme yerine
 * karşı kayıt ('adjustment') yazılır.
 *
 * `amount = Math.round(base * multiplier)` — yuvarlama kuralı burada sabittir.
 */
export interface XpEvent {
  /** UUID benzeri tekil kayıt kimliği (idempotency için ASIL anahtar değil). */
  id: string;
  source: XpEventSource;
  /**
   * Kaynağa özgü tekil anahtar. İdempotency `(source, sourceId)` çifti ile
   * sağlanır: aynı çiftten ikinci kayıt YAZILMAZ.
   * Örnek: achievement → 'ach:first_watch:gold', quest → 'quest:daily_watch_3',
   * contract → 'contract:<instanceId>', legacy → 'migration-v3'.
   */
  sourceId: string;
  /** İnsan okur etiket (toast / geçmiş listesi için). */
  label: string;
  /** Çarpan uygulanmadan önceki taban XP. Negatif olabilir (düzeltme). */
  base: number;
  /** Etkinlik çarpanı (streak, etkinlik vb.). Varsayılan 1. */
  multiplier: number;
  /** Deftere yazılan nihai değer: Math.round(base * multiplier). */
  amount: number;
  /** ISO 8601 zaman damgası. */
  createdAt: string;
  /** Kaynağa özgü serbest ek veri (örn. { tier: 'gold' }); hash'e girer. */
  meta?: Record<string, unknown>;
}

/** Defterin türetilmiş özeti (asla kalıcı yazılmaz, her zaman yeniden hesaplanır). */
export interface XpLedgerSummary {
  totalXp: number;
  count: number;
  /** Kaynak başına toplam XP; tüm kaynaklar 0 ile başlar. */
  bySource: Record<XpEventSource, number>;
}

/** Görev deposunun kalıcı şekli (V2 'sinevia-quests-v1' ile aynı). */
export interface QuestStateV3 {
  activeQuestId: string | null;
  questAcceptedAt: number | null;
  questRejects: number;
  questCooldownUntil: number | null;
  /** Tamamlanan görev kimlikleri — V3'te XP kaynağı DEĞİL, yalnız kayıt. */
  completedQuests: string[];
  activeBadgeId: string | null;
  isPenaltyEnabled: boolean;
  activeContract?: ActiveContract | null;
  contractHistory?: ContractHistoryEntry[];
  freeDailyUsage?: { date: string; count: number };
  freePinnedUsage?: { week: string; contractId: string };
}

/** Eğitim (tutorial) ilerlemesi (V2 'sinevia-tutorial-v1'). */
export interface TutorialProgressV3 {
  welcomeDone: boolean;
  welcomeStep: number;
  completed: string[];
  pageVisited: string[];
  modalSeen: string[];
  academyStarted: boolean;
  academyStep: number;
  academyDone: string[];
  events: string[];
  eventCounts: Record<string, number>;
}

/** Akademi arayüz tercihleri (V2 'sinevia-academy-ui-v1', gevşek tutulur). */
export interface AcademyProgressV3 {
  started: boolean;
  step: number;
  /** Tamamlanan akademi dersleri. */
  done: string[];
  /** Arayüz tarafı serbest alanlar (eski sürümlerden gelen bilinmeyenler). */
  ui?: Record<string, unknown>;
}

/** Kullanıcı/görünüm tercihleri — site verisinden ayrılmış ayar bloğu. */
export interface AppSettingsV3 {
  theme: string;
  nickname?: string;
  notificationsEnabled?: boolean;
  shareWatchedInFeed?: boolean;
  sharePastWatchedInFeed?: boolean;
  notifyMessages?: boolean;
  notifyFriendRequests?: boolean;
  notifyLists?: boolean;
  showLockedNames?: boolean;
  showBadgeDetails?: boolean;
  reducedMotion?: boolean;
  fastCelebrations?: boolean;
  altWatchTemplate?: string;
  externalActions?: ExternalActionTemplate[];
  reviewTags?: string[];
  tagSentiments?: Record<string, 'positive' | 'negative'>;
  /** Kör kalibrasyon tur sayısı: 10 / 15 / 20 / 30 / 50. */
  duelRounds?: number;
}

/** V3'te artık kullanılmayan, göçte `xpEvents`'e çevrilen V2 XP alanları. */
export interface LegacyXpFields {
  xp?: number;
  level?: number;
  totalXp?: number;
  bonusXp?: number;
  xpBaseline?: number;
}

/**
 * V3 KANONİK YEREL KAYIT.
 *
 * Bu nesne "doğru"nun yerel kopyasıdır (canonical local record). Bulut kopyası
 * `SaveEnvelope.payload` içinde aynı şekilde taşınır; `saveHash` bu gövdenin
 * deterministik parmak izidir.
 *
 * `updatedAt` her içerik değişiminde yenilenir; `revision` ise SENKRON
 * commit'i başarılı olduğunda sunucudan gelen değere eşitlenir (bkz.
 * `src/lib/syncContract.ts` revizyon kuralları).
 */
export interface AppStateV3 {
  /** Şema sürümü — sabit 3. */
  schemaVersion: 3;
  /** Kaydın sahibi (SNV-xxxx-xxxx veya Supabase agent id); sahipsiz yerel kayıt null. */
  ownerAgentId: string | null;
  /** Sunucu otoritesindeki revizyon; commit başarılı olduğunda güncellenir. */
  revision: number;
  /** Son içerik değişikliğinin ISO zaman damgası. */
  updatedAt: string;
  /** Kaydı en son yazan cihaz kimliği (göç/telemetri için). */
  deviceId: string;
  /** XP'nin TEK kaynağı. totalXp türetilir: sum(amount). */
  xpEvents: XpEvent[];

  /* ---------------- Kütüphane ---------------- */
  movies: Movie[];
  series: Series[];
  collections: Collection[];
  history: WatchHistoryItem[];
  /**
   * 365 günden eski geçmiş kayıtlarının hafif özeti. `history` yalnız son
   * yılı taşır; istatistik/Wrapped/başarım bu özeti de okur.
   */
  archivedStats?: ArchivedStats;
  /** Arşiv kesim tarihi (ISO). Bu tarihten eski `history` kayıtları arşivdedir. */
  historyArchiveCutoff?: string;
  /** Son arşiv çalıştırması (ISO) — yıllık hatırlatma için. */
  lastHistoryArchiveAt?: string;
  genres: string[];
  /** Kaldırılan dizi başlıkları (Eksikleri Bul telafisi). */
  removedSeriesTitles: string[];
  /**
   * Silinen kayıtların "mezar taşları" (sync Merge V2). Bir cihazda silinen
   * film/dizi/koleksiyon/geçmiş kaydı, diğer cihazın eski kopyasından geri
   * gelmez. Opsiyoneldir; eski istemciler göndermez.
   */
  deletedItems?: DeletedItem[];
  criteria: RatingCriterion[];
  showcase: {
    id: string;
    title: string;
    type: 'movie' | 'series';
    posterUrl?: string | null;
    year?: string;
    rating?: number | null;
  }[];

  /* ---------------- Oyunlaştırma (XP hariç) ---------------- */
  achievements: AchievementProgress[];
  quests: QuestStateV3;
  coins: number;
  coinLedger: CoinTx[];
  inventory: InventoryEntry[];
  equipped: EquippedItems;
  activeEffects: ActiveEffect[];
  perks: string[];
  marketStats?: MarketStats;
  pinnedContract?: { week: string; contractId: string } | null;
  marketIntroSeen?: boolean;
  marketRerollNonce?: number;
  marketDailyNonce?: number;
  marketWeeklyNonce?: number;
  dailyStreak: number;
  dailyStreakDate: string | null;
  lastWatchDate: string | null;
  totalDuelsCompleted?: number;
  giantSlayerWins?: number;
  /** Kör kalibrasyon: zaten karşılaşan (veya atlanan) çiftlerin kalıcı kaydı. */
  duelSeenPairs?: string[];

  /* ---------------- Planlama ---------------- */
  weeklyPlan: WeeklyPlanItem[];
  externalActions: ExternalActionTemplate[];

  /* ---------------- Eğitim ---------------- */
  tutorial: TutorialProgressV3;
  academy: AcademyProgressV3;

  /* ---------------- Ayarlar ---------------- */
  settings: AppSettingsV3;

  /* ---------------- Geçici / eşitlenmeyen ---------------- */
  /** Yalnız yerel: son bulut senkronu (hash'e girmez). */
  lastCloudSync?: number;
  /** Yalnız yerel: AI sohbet geçmişi (hash'e girmez, buluta yazılmaz). */
  aiChatHistory?: { id: string; sender: 'user' | 'ai'; text: string; timestamp: number; actionItems?: unknown[] }[];

  /** Eşlenemeyen eski alanlar — göçte olduğu gibi korunur. */
  legacy?: Record<string, unknown>;
}

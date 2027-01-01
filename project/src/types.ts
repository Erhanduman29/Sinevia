/** Yil degeri her zaman metindir (v5.8). Eski sayisal yillar migrasyonda cevrilir. */
export type YearValue = string;

/** Puan kaydinin kapsami. */
export type RatingScope = 'episode' | 'season' | 'series';

/** Toplu puanlamada izin verilen kapsamlar. */
export type BulkRatingScope = Exclude<RatingScope, 'episode'>;

/** Sezon toplu puan kaydi (Series.seasonRatings degeri). */
export interface SeasonRating {
  rating: number;
  originalRating?: number;
  note: string;
  ratedAt: string;
  detailedRating?: Record<string, number>;
  reviewTags?: string[];
}

/** Gecmis kaydi ve arsiv ozetinin ortak kimlik/baslik alanlari. */
export interface HistoryEntryCore {
  id: string;
  itemId?: string;
  seriesId?: string;
  kind: 'movie' | 'series';
  type?: 'movie' | 'series';
  title: string;
  rating: number | null;
  watchedAt: string;
  year?: YearValue;
  genres?: string[];
  isPastWatch?: boolean;
}

/** Geri alinan DNF (Sinematik Otopsi) kaydinin korunan izi. */
export interface RevivedAutopsy {
  reasons?: string[];
  note?: string;
  progress?: AbandonedProgress;
  abandonedAt?: string | null;
  revivedAt: string;
}

export interface WatchProvider {
  logoUrl: string;
  providerName: string;
  link?: string;
}

export interface RatingCriterion {
  id: string;
  name: string;
  weight: number;
  appliesTo: 'movie' | 'series' | 'both';
  genres: string[];
}

/** Yarım bırakma ilerlemesi (Sinematik Otopsi / DNF). */
export interface AbandonedProgress {
  unit: 'minute' | 'episode';
  value: number;
  season?: number;
}

/** Hızlı aksiyon köprüsü şablonu (Çoklu Hızlı Aksiyon Köprüsü). */
export interface ExternalActionTemplate {
  id: string;
  label: string;
  /** Placeholder'lar: {title} {title_slug} {title_plus} {year} {imdbId} {tmdbId} */
  urlTemplate: string;
  /** Lucide ikon adı (örn. ExternalLink, Play, Search). */
  icon: string;
  targetScope: 'all' | 'movie' | 'series';
  isPrimary?: boolean;
}

export interface Movie {
  id: string;
  title: string;
  year: YearValue;
  genres: string[];
  collectionId: string | null;
  inPastQueue?: boolean;
  runtime?: number;
  startedAt?: string | null;
  actualRuntime?: number | null;
  /** Sinematik Otopsi: yarım bırakılan film. */
  abandoned?: boolean;
  abandonedAt?: string | null;
  abandonedProgress?: AbandonedProgress;
  autopsyReasons?: string[];
  autopsyNote?: string;
  /** Geri alınan DNF otopsisi: aktif alanlar temizlense de bilgi kaybolmaz. */
  lastRevivedAutopsy?: RevivedAutopsy;
  /** Kör kalibrasyon: düello ile düzeltilen puan (rating'ten bağımsız sapma korunur). */
  calibratedScore?: number;
  duelCount?: number;
  duelWins?: number;
  duelLosses?: number;
  /** Bu filmin daha önce düelloda karşılaştığı filmlerin id'leri (maksimum 200 kayıt). */
  duelOpponents?: string[];
  /** Tekrar izleme sayacı (ISO veya PAUSED:<sn>). */
  rewatchStartedAt?: string | null;
  /** Bu film kaç kez tekrar izlendi. */
  rewatchCount?: number;
  /**
   * İlk izleme kaydının geçmiş kimliği. Orijinal kayıt arşivlense bile yeni
   * tekrar izlemeler bu kimliğe bağlanabilsin diye film üzerinde saklanır.
   */
  firstHistoryId?: string;
  /** Puan enflasyonu panelinden uygulanan kalibrasyon sayısı (başarım sayacı). */
  calibrationChanges?: number;
  posterUrl?: string;
  overview?: string;
  tmdbId?: number;
  customUrl?: string;
  imdbId?: string;
  watchProviders?: WatchProvider[];
  keywords?: string[];
  directors?: string[];
  cast?: string[];
  studios?: string[];
  originalLanguage?: string;
  watched: boolean;
  isPastWatch?: boolean;
  /** Harici CSV aktarımıyla oluşturulduysa aktarım zamanı (ISO). */
  importedAt?: string;
  rating: number | null;
  /** İlk kez verilen puan — puan düzenlemelerinde başarım sayımlarını bozmamak için korunur. */
  originalRating?: number;
  detailedRating?: Record<string, number>;
  reviewTags?: string[];
  note: string;
  watchedAt: string | null;
  addedAt: string;
  /** Son değişiklik zamanı (ISO) — senkron birleştirmede "daha yeni kazanır". */
  updatedAt?: string;
}

export interface Episode {
  id: string;
  season: number;
  episode: number;
  /** Bölüm süresi (dakika) — TMDB'den çekilir. */
  runtime?: number;
  watched: boolean;
  rating: number | null;
  detailedRating?: Record<string, number>;
  reviewTags?: string[];
  note: string;
  watchedAt: string | null;
  /** Bölüm silindiği zaman (ISO) — 30 günden eski deletedEpisodes temizliği için. */
  deletedAt?: string;
}

export interface Series {
  id: string;
  title: string;
  year?: YearValue;
  genres: string[];
  episodes: Episode[];
  /** Yanlışlıkla silinen bölümler — Eksikleri Bul ile puanı/notu korunarak geri gelir. */
  deletedEpisodes?: Episode[];
  posterUrl?: string;
  overview?: string;
  tmdbId?: number;
  customUrl?: string;
  imdbId?: string;
  watchProviders?: WatchProvider[];
  keywords?: string[];
  creators?: string[];
  cast?: string[];
  studios?: string[];
  originalLanguage?: string;
  /** Ortalama bölüm süresi (dakika) — TMDB'den çekilir. */
  episodeRuntime?: number;
  addedAt: string;
  /** Sinematik Otopsi: yarım bırakılan dizi. */
  abandoned?: boolean;
  abandonedAt?: string | null;
  abandonedProgress?: AbandonedProgress;
  autopsyReasons?: string[];
  autopsyNote?: string;
  /** Geri alınan DNF otopsisi (aktif alanlar temizlenir, bilgi burada korunur). */
  lastRevivedAutopsy?: RevivedAutopsy;
  /** Kör kalibrasyon (dizilerde film gibi puanlanabilir ep yok — alan opsiyonel). */
  calibratedScore?: number;
  duelCount?: number;
  duelWins?: number;
  /** Dizilerde kalibre puan eşleşmesi için kaybediş sayısı. */
  duelLosses?: number;
  /** Düelloda karşılaştığı yapımlar (eski kayıtlarla geriye uyumluluk; maksimum 200 kayıt). */
  duelOpponents?: string[];
  /** Filmlerdeki Eskiden İzlenenler sırasının dizi karşılığı. */
  inPastQueue?: boolean;
  /** Önceden izlenen dizi: istatistiklerde yalnız "Önceden" kapsamında sayılır. */
  isPastWatch?: boolean;
  /** Önceden izlenen dizi puanlandığında "Bitenler"de ayrı işaretlenir. */
  pastCompleted?: boolean;
  /** Harici CSV aktarımıyla oluşturulduysa aktarım zamanı (ISO). */
  importedAt?: string;
  /** Dizinin genel (toptan) puanı. */
  overallRating?: number | null;
  /** İlk kez verilen genel puan — puan düzenlemelerinde başarım sayımlarını bozmamak için korunur. */
  originalOverallRating?: number | null;
  overallNote?: string;
  overallRatedAt?: string | null;
  overallDetailedRating?: Record<string, number>;
  overallReviewTags?: string[];
  /** Sezon bazlı toptan puanlar. */
  seasonRatings?: Record<number, SeasonRating>;
  /** Son değişiklik zamanı (ISO) — senkron birleştirmede "daha yeni kazanır". */
  updatedAt?: string;
}

export interface Collection {
  id: string;
  name: string;
  /** Son değişiklik zamanı (ISO) — senkron birleştirmede "daha yeni kazanır". */
  updatedAt?: string;
}

export interface WatchHistoryItem extends HistoryEntryCore {
  detailedRating?: Record<string, number>;
  reviewTags?: string[];
  note: string;
  /** Harici CSV aktarımıyla oluşturulduysa aktarım zamanı (ISO). */
  importedAt?: string;
  startedAt?: string | null;
  actualRuntime?: number | null;
  originalRuntime?: number | null;
  genres: string[];
  year?: YearValue;
  season?: number;
  episode?: number;
  /** DNF işareti: bu kayıt "yarım bırakma" otopsisinden geliyorsa true. */
  abandoned?: boolean;
  /** Puan düzenleme: önceki puan (yalnız sonradan yapılan değişimlerde yazılır). */
  previousRating?: number;
  /** Puan düzenleme: ilk verilen puan. Başarımlar revizyonlarda bu değeri esas alır. */
  originalRating?: number;
  /** Puan değişiminin yapıldığı an — sıralama/tarih önceliğinde kullanılır. */
  ratingChangedAt?: string;
  /** Notun son değiştirildiği an (görev ilerlemesi için). */
  noteChangedAt?: string;
  /** Kayıtta herhangi bir düzenlemenin yapıldığı son an. */
  editedAt?: string;
  /** Toptan puan kaydı: bölüm / sezon / tüm dizi. */
  ratingScope?: RatingScope;
  /** Toptan puanlama kaydı mı? (bölüm sayısı/süre hesaplarına girmez) */
  bulkRating?: boolean;
  /** Toptan puanlamada istatistiğe eklenen %25 süre (dakika). */
  bulkRuntimeMinutes?: number;
  /** Bu kayıt bir tekrar izleme mi? */
  isRewatch?: boolean;
  /** Tekrar izlemenin bağlı olduğu ilk izleme kaydının id'si. */
  rewatchOfId?: string;
  /** Bu film/dizi için kaçıncı izleme (ilk izleme = 1). */
  watchNumber?: number;
  /** Tekrar izleme, "önceden izlenenler" kaydından mı başlatıldı? */
  rewatchedFromPast?: boolean;
  /**
   * Tekrar izlemede bir önceki izlemenin puanı. `previousRating` yalnız puan
   * düzenlemesini anlatır; bu alan "önceki izleme" bilgisini ayrı tutar.
   */
  previousWatchRating?: number;
  /** Tekrar izlemede bir önceki izlemenin tarihi (ISO). */
  previousWatchAt?: string;
  /** Son değişiklik zamanı (ISO) — senkron birleştirmede "daha yeni kazanır". */
  updatedAt?: string;
}

export interface AchievementProgress {
  achievementId: string;
  current: number;
  unlockedTiers: string[];
  lastNotifiedTier: string | null;
  unlockedAt?: string;
  tierDates?: Record<string, string>;
}

export interface WeeklyPlanItem {
  id: string;
  movieId: string;
  title: string;
  year?: string;
  posterUrl?: string;
  genres: string[];
  runtime?: number;
  date: string; // "YYYY-MM-DD"
  time: string; // "HH:mm"
  createdAt: string;
}

export interface CoinTx {
  id: string;
  /** Pozitif kazanç, negatif harcama. */
  amount: number;
  kind: 'achievement' | 'lifetime_quest' | 'contract' | 'purchase' | 'welcome' | 'bonus' | 'refund' | 'xp_conversion' | 'penalty' | 'streak';
  label: string;
  /** Aynı ödülün iki kez yazılmasını engelleyen tekil anahtar. */
  refId: string;
  itemId?: string;
  createdAt: string;
}

export interface InventoryEntry {
  itemId: string;
  quantity: number;
  acquiredAt: string;
}

export interface EquippedItems {
  frameId?: string | null;
  titleId?: string | null;
  badgeId?: string | null;
  badgeId2?: string | null;
  backgroundId?: string | null;
  nameEffectId?: string | null;
}

export interface ActiveEffect {
  itemId: string;
  charges?: number;
  expiresAt?: string;
}

export interface ActiveContract {
  instanceId: string;
  contractId: string;
  startedAt: number;
  expiresAt: number;
  /** Günlük ücretsiz görev veya sabitlenmiş ücretsiz görev. */
  free?: boolean;
  freeSource?: 'daily' | 'pin';
}

export interface ContractHistoryEntry {
  instanceId: string;
  contractId: string;
  startedAt: number;
  completedAt: number;
  xp: number;
  coins: number;
  free?: boolean;
}

export interface MarketStats {
  purchases: number;
  coinsSpent: number;
  contractsCompleted: number;
  contractsFailed: number;
  weeklyContractsFailed: number;
  contractsCancelled: number;
}

export interface AppData {
  movies: Movie[];
  series: Series[];
  removedSeriesTitles: string[];
  collections: Collection[];
  genres: string[];
  reviewTags?: string[];
  history: WatchHistoryItem[];
  achievements: AchievementProgress[];
  criteria?: RatingCriterion[];
  /** SineCoin bakiyesi (ledger toplamıyla senkron tutulur). */
  coins?: number;
  coinLedger?: CoinTx[];
  inventory?: InventoryEntry[];
  equipped?: EquippedItems;
  activeEffects?: ActiveEffect[];
  /** Pazar vitrinini haftalık yeniden karıştırma sayacı. */
  marketRerollNonce?: number;
  /** Yalnız günlük görevleri yenileyen sayaç. */
  marketDailyNonce?: number;
  /** Yalnız haftalık görevleri yenileyen sayaç. */
  marketWeeklyNonce?: number;
  /** Kalıcı gelişim avantajları (vitrin yuvası, rozet yuvası, ek görev). */
  perks?: string[];
  /** Bir sonraki hafta için sabitlenen görev. */
  pinnedContract?: { week: string; contractId: string } | null;
  /** Pazar tanıtım/backfill ekranı gösterildi mi. */
  marketIntroSeen?: boolean;
  /** Pazar başarımları için sayaçlar. */
  marketStats?: MarketStats;
  xp: number;
  level: number;
  totalXp: number;
  lastWatchDate: string | null;
  dailyStreak: number;
  dailyStreakDate: string | null;
  showLockedNames?: boolean;
  /** Rozet vitrininde isim/açıklama/XP detayları görünsün mü. */
  showBadgeDetails?: boolean;
  /** Süsleme animasyonlarını ve geçişleri sakinleştirir; sesler etkilenmez. */
  reducedMotion?: boolean;
  /** XP ve seviye atlama sahnelerini kısaltır; sesler etkilenmez. */
  fastCelebrations?: boolean;
  altWatchTemplate?: string;
  weeklyPlan?: WeeklyPlanItem[];
  /** Çoklu hızlı aksiyon köprüsü şablonları (varsa altWatchTemplate'i temsil eder). */
  externalActions?: ExternalActionTemplate[];
  /** Kör kalibrasyon: tamamlanan düello sayısı (Terazi Ustası başarımı için). */
  totalDuelsCompleted?: number;
  /** Kör kalibrasyon: kullanıcı başına seçilen tur sayısı (10/15/20/30/50). */
  duelRounds?: number;
  /** Kör kalibrasyon: zaten karşılaşan (veya atlanan) çiftlerin kalıcı kaydı. */
  duelSeenPairs?: string[];
  /** Kör kalibrasyon: "Taht Deviren" gizli başarımı için — orijinal puanı düşük olan kazanan düello sayısı. */
  giantSlayerWins?: number;
  pendingToasts?: {
    achievementId: string;
    tier: string;
    xp: number;
    name: string;
    icon: string;
    description: string;
  }[];
  pendingLevelUp?: { newLevel: number };
  /** Sıradaki seviye kutlamaları (tetikten sonraki ara seviyeler; PROMOTE_LEVEL_UP ile sırayla açılır). */
  pendingLevelUpQueue?: number[];
  pendingXpGain?: {
    gained: number;
    oldTotal: number;
    newTotal: number;
    /** Defter kaynağı (XpGainOverlay etiketi için). */
    source?: import('./types/appState').XpEventSource;
    label?: string;
  };
  /** XP barı animasyonu sıraya giren ek kazanımlar (ilk parça pendingXpGain'dedir). */
  pendingXpGainQueue?: NonNullable<AppData['pendingXpGain']>[];
  /** Başarım coin animasyonu için geçici kuyruk kaydı (buluta yazılmaz). */
  pendingCoinGain?: { amount: number; label: string; final?: boolean };
}
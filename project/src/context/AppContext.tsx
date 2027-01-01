import { createContext, useContext, useEffect, useReducer, useCallback, useRef, useState, useMemo } from 'react';
import type { ReactNode } from 'react';
import type { AppData, Movie, Series, Episode, Collection, WatchHistoryItem, AchievementProgress, RatingCriterion, WatchProvider, WeeklyPlanItem, ExternalActionTemplate, AbandonedProgress, CoinTx } from '../types';
import { normalize, uid, todayStr, daysBetween, localDayKey, withRetry, enqueueLogOp, dequeueLogOp, readLogQueue } from '../lib/utils';
import { ACHIEVEMENT_DEFS } from '../lib/achievements';
import {
  appendCoinTx,
  addEffectCharge,
  addInventoryItem,
  awardLevelCoins,
  awardStreakCoins,
  awardWeeklyActivityCoins,
  coinBalance,
  activeEffectCharges,
  consumeEffectCharge,
  grantCoins as grantCoinsToData,
  hasCoinTx,
  inventoryQuantity,
  LIFETIME_QUEST_COINS,
  pendingLevelCoinTotal,
  removeInventoryItem,
  streakDayCoinReward,
  syncCoinLedger,
  syncMilestoneItems,
  TIER_COIN_REWARDS,
  WEEKLY_ACTIVITY_REQUIRED_DAYS,
} from '../lib/coins';
import { getMarketItem, isPermanentItem, showcaseLimit, type MarketItemKind } from '../lib/marketItems';
import { CONTRACT_MAP, type ContractRarity } from '../lib/contracts';
import { QUEST_DEFS } from '../lib/quests';
import { isSoundBusy, getSoundBusyKind, getSoundBusyRemainingMs } from '../lib/sound';
import { weekKey } from '../lib/contractLogic';
import { getRewatchCooldown, formatRewatchRemaining } from '../lib/rewatch';
import { roundHalfRating } from '../lib/rating';
import { countSeriesSeasons, estimateBulkRuntimeMinutes, getBulkScopeCredit } from '../lib/bulkCreditPolicy';
import { CLOUD_SYNC_DEBOUNCE_MS, NOTIFICATIONS_POLL_MS, PLAN_PRUNE_INTERVAL_MS, isDocumentVisible } from '../lib/timingPolicy';
import { createTombstone, type DeletedItem } from '../lib/syncMerge';
import { levelFromXp } from '../lib/xp';
import {
  appendXpEvent,
  hasXpEvent,
  makeXpEvent,
  mergeXpLedgers,
  migrateLegacyXp,
  normalizeXpEvents,
  sumXpEvents,
  XP_SOURCE_LABELS,
} from '../lib/xpLedger';
import type { ArchivedStats, XpEvent, XpEventSource } from '../types/appState';
import { buildHistoryArchive, getHistoryArchiveCutoff, resolveHistoryPast } from '../lib/historyArchive';
import { disableHistoryArchivePrompt } from '../lib/historyArchivePrompt';
import { calculateEloDelta, calculateEloTie, duelPairKey, effectiveSeriesRating } from '../lib/calibrationEngine';
import { normalizeActionLabel, rewriteLegacyTemplate } from '../lib/actionBridge';
import {
  applyBackupExtras,
  buildBackupPayload,
  mergeSelectiveBackupCore,
  parseBackupPayload,
  readBackupExtras,
  readQuestState,
  writeQuestState,
  type BackupRestoreSection,
} from '../lib/appBackup';
import { pruneExpiredPlanItems } from '../lib/planPrune';
import { applyLegacyImport, type LegacyImportPayload } from '../lib/reducerActions';
import { supabase, SUPABASE_URL } from '../lib/supabase';
import { networkGetMe } from '../lib/networkAuth';
import { ensurePushSubscription, saveNotificationPrefs, showAppNotification } from '../lib/notifications';
import {
  idbGet,
  idbDel,
  loadStateV3WithSource,
  saveStateV3,
  saveStateV3Immediate,
  readBootSnapshotV3,
  readLegacyExtras,
  migrateToIdbIfNeeded,
  setStorageErrorHandler,
  PREV_ACCOUNT_KEY,
  isFullAppRecord,
  isIdbAvailable,
} from '../lib/storageService';
import {
  fromLegacyCore,
  isAppStateV3,
  migrateLegacyToV3,
  mergeQuestStates,
  normalizeQuestStateValue,
  sameQuestState,
  toLegacyCoreView,
} from '../lib/localStateV3';
import {
  createSupabaseSyncClient,
  createSyncEngine,
  needsOwnerUploadConfirmation,
  shouldRunSync,
  type SyncEngine,
  type SyncMetaStore,
  type SyncRpcClient,
} from '../lib/syncEngine';
import { makeContentHash, makeSaveHash } from '../lib/syncContract';
import type { AppStateV3 } from '../types/appState';
import type { ConflictChoice, SyncConflict, SyncResult } from '../types/sync';
import { LibraryContext, GamificationContext, SettingsContext, TimerContext, ActionsContext, MarketContext } from './slices';
import type { LibrarySlice, GamificationSlice, SettingsSlice, TimerSlice, ActionsSlice, MarketSlice } from './slices';

const STORAGE_KEY = 'sinevia-v1';
const QUEST_STORAGE_KEY = 'sinevia-quests-v1';
/**
 * Bildirim tercihleri ayrı ve SENKRON bir localStorage anahtarında tutulur.
 * IndexedDB yazımı 250ms gecikebildiği / uygulama anında kapatılabildiği için
 * tam veri hidrasyonu eski `false` değerini geri getirebiliyordu. Bu anahtar
 * kullanıcının bu cihazdaki açık tercihini her zaman kazanır.
 */
const NOTIFICATION_PREFS_KEY = 'sinevia_notification_prefs';
type NotificationPrefs = {
  notificationsEnabled?: boolean;
  notifyMessages?: boolean;
  notifyFriendRequests?: boolean;
  notifyLists?: boolean;
};

function readNotificationPrefs(): NotificationPrefs {
  try {
    const raw = localStorage.getItem(NOTIFICATION_PREFS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return {};
    const prefs: NotificationPrefs = {};
    if (typeof parsed.notificationsEnabled === 'boolean') prefs.notificationsEnabled = parsed.notificationsEnabled;
    if (typeof parsed.notifyMessages === 'boolean') prefs.notifyMessages = parsed.notifyMessages;
    if (typeof parsed.notifyFriendRequests === 'boolean') prefs.notifyFriendRequests = parsed.notifyFriendRequests;
    if (typeof parsed.notifyLists === 'boolean') prefs.notifyLists = parsed.notifyLists;
    return prefs;
  } catch {
    return {};
  }
}

function rememberNotificationPrefs(prefs: NotificationPrefs) {
  try {
    const next = { ...readNotificationPrefs(), ...prefs };
    localStorage.setItem(NOTIFICATION_PREFS_KEY, JSON.stringify(next));
  } catch { /* kota / gizli mod */ }
}

function applyNotificationPrefs<T extends Record<string, any>>(input: T): T {
  const prefs = readNotificationPrefs();
  return Object.keys(prefs).length > 0 ? { ...input, ...prefs } : input;
}

/** localStorage'daki görev kaydını yalnız geçerli bir nesne ise döndür. */
function readValidQuestState(): unknown | null {
  const raw = readQuestState();
  return raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : null;
}

export const PAST_WATCH_COLLECTION_NAME = 'Önceden İzlenenler';
const DEFAULT_GENRES = ['Aksiyon', 'Macera', 'Komedi', 'Dram', 'Korku', 'Bilim Kurgu', 'Fantastik', 'Romantik', 'Gerilim', 'Suç', 'Belgesel', 'Animasyon'];
export const DEFAULT_REVIEW_TAGS = ['🔥 Başyapıt', '🎭 Oyunculuk Muazzam', '🤯 Ters Köşe Final', '🎵 Müzikler Efsane', '🎬 Görsellik Şahane', '🍿 Akıcı & Keyifli', '🧠 Beyin Yakan Kurgu', '💪 Tempo Yavaştı', '📉 Beklentimin Altında', '💩 Bok Gibi'];

const POSITIVE_TAG_EMOJIS = ['🔥', '🎭', '🤯', '🎵', '🎬', '🍿', '🧠', '⭐', '💎', '🏆', '✨', '💪', '🌟', '🥇', '👏', '😍', '❤️', '🤩', '👍'];
const NEGATIVE_TAG_EMOJIS = ['💤', '📉', '💩', '😴', '🤮', '👎', '😩', '😤', '🤦', '💔', '⚠', '🗑️', '🤢', '😈', '💀', '😱'];

export function isPositiveTag(tag: string, sentiments?: Record<string, 'positive' | 'negative'>): boolean {
  if (sentiments && sentiments[tag] !== undefined) return sentiments[tag] === 'positive';
  const code = tag.trim().codePointAt(0);
  if (code === undefined) return true;
  const firstChar = String.fromCodePoint(code);
  if (NEGATIVE_TAG_EMOJIS.includes(firstChar)) return false;
  if (POSITIVE_TAG_EMOJIS.includes(firstChar)) return true;
  return true;
}

export const DISPLAY_DURATION_MS = 4000;
/** XP barı kartı ne kadar ekranda KALIR: bileşen 3200ms'de çıkış animasyonunu
 *  başlatır (380ms sürer) → 3200+380+20 tampon. Bu süre context'ten KISA
 *  kesilirse çıkış animasyonu hiç oynamadan kart yok olur (senkron bozukluğu). */
export const XP_OVERLAY_DURATION_MS = 3600;
const QUEUE_STEP_DURATION_MS = 4100; // toast 4000ms görünür + 100ms nefes payı
// Açılış uzlaşma penceresi: hidrate/bulut senkronu yeniden hesaplamalarının seviye
// "kutlaması" üretmesi yasak (her yenilemede sahte seviye atlama animasyonu engeli).
const BOOT_RECONCILE_WINDOW_MS = 5000;

export interface AIMessage { id: string; sender: 'user' | 'ai'; text: string; timestamp: number; actionItems?: any[]; }
interface MovieExtraData { keywords?: string[]; directors?: string[]; cast?: string[]; studios?: string[]; originalLanguage?: string; inPastQueue?: boolean; }
interface SeriesExtraData { keywords?: string[]; creators?: string[]; cast?: string[]; studios?: string[]; originalLanguage?: string; }

export interface ShowcaseItem {
  id: string;
  title: string;
  type: 'movie' | 'series';
  posterUrl?: string | null;
  year?: string;
  rating?: number | null;
}

export interface ExtendedAppData extends AppData {
  aiChatHistory?: AIMessage[];
  theme?: string;
  reviewTags: string[];
  tagSentiments?: Record<string, 'positive' | 'negative'>;
  notificationsEnabled?: boolean;
  shareWatchedInFeed?: boolean;
  sharePastWatchedInFeed?: boolean;
  notifyMessages?: boolean;
  notifyFriendRequests?: boolean;
  notifyLists?: boolean;
  agentId?: string;      
  nickname?: string;     
  recoveryKey?: string;  
  showcase?: ShowcaseItem[];
  lastCloudSync?: number;
  /**
   * XP'nin TEK kaynağı (append-only). `totalXp` bu defterden TÜRETİLİR:
   * `totalXp = sum(xpEvents.amount)`. V2 kayıtlarında yoktur; göç
   * `migrateLegacyXp` ile tek seferlik `legacy`/`legacy-cloud`/`adjustment`
   * kayıtları üretir. (bkz. src/lib/xpLedger.ts)
   */
  xpEvents?: XpEvent[];
  /** Wrapped/Pazar özetlerinde kullanılan isteğ bağlı ek ekonomi verileri. */
  stats?: {
    totalCoinsSpent?: number;
    completedEpicContracts?: number;
  };
  /**
   * Silinen kayıtların "mezar taşları" (sync Merge V2). Bir cihazda silinen
   * film/dizi/koleksiyon/geçmiş kaydı, diğer cihazın eski kopyasından geri
   * gelmez. Opsiyoneldir; eski kayıtlarda yoktur.
   */
  deletedItems?: DeletedItem[];
  /** 365 günden eski geçmiş kayıtlarının özeti. Ayrıntılı kayıtlar arşivlenir. */
  archivedStats?: ArchivedStats;
  /** Bu tarihten eski geçmiş kayıtları arşivlenmiş sayılır (senkron filtresi). */
  historyArchiveCutoff?: string;
  /** Son arşivleme zamanı; yıllık hatırlatma için kullanılır. */
  lastHistoryArchiveAt?: string;
}

function generateAgentId() {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  const p1 = Array.from({length: 4}, () => chars[Math.floor(Math.random() * chars.length)]).join('');
  const p2 = Array.from({length: 4}, () => chars[Math.floor(Math.random() * chars.length)]).join('');
  return `SNV-${p1}-${p2}`;
}

function generateRecoveryKey() {
  return `${uid()}-${uid()}`;
}

/**
 * Bu cihazın kalıcı kimliği (zarf `deviceId`). İlk çağrıda üretilir.
 * `localStorage` erişilemezse sabit bir yedek değer döner (senkron bozulmaz).
 */
function readDeviceId(): string {
  try {
    const existing = localStorage.getItem('sinevia_device_id');
    if (existing) return existing;
    const id = `dev-${uid()}`;
    localStorage.setItem('sinevia_device_id', id);
    return id;
  } catch {
    return 'unknown-device';
  }
}

export function getMovieTimerInfo(movie: Movie, nowMs = Date.now()) {
  const maxMins = movie.runtime && movie.runtime > 0 ? movie.runtime : 115;
  const totalSec = maxMins * 60;
  const minRequiredMins = Math.max(5, Math.ceil(maxMins * 0.15));

  if (!movie.startedAt) {
    return { isActive: false, isPaused: false, elapsedSec: 0, remainingSec: totalSec, elapsedMins: 0, maxMins, minRequiredMins, canRateWithTimer: true, formattedRemaining: '' };
  }

  let elapsedSec = 0;
  let isPaused = false;

  if (movie.startedAt.startsWith('PAUSED:')) {
    isPaused = true;
    elapsedSec = Math.min(totalSec, Math.max(0, parseInt(movie.startedAt.slice(7), 10) || 0));
  } else {
    const startMs = new Date(movie.startedAt).getTime();
    if (!isNaN(startMs)) {
      elapsedSec = Math.min(totalSec, Math.max(0, Math.floor((nowMs - startMs) / 1000)));
    }
  }

  const remainingSec = Math.max(0, totalSec - elapsedSec);
  const elapsedMins = Math.floor(elapsedSec / 60);
  const canRateWithTimer = elapsedMins >= minRequiredMins;

  const hrs = Math.floor(remainingSec / 3600);
  const mins = Math.floor((remainingSec % 3600) / 60);
  const secs = remainingSec % 60;
  const formattedRemaining = hrs > 0
    ? `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
    : `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;

  return { isActive: true, isPaused, elapsedSec, remainingSec, elapsedMins, maxMins, minRequiredMins, canRateWithTimer, formattedRemaining };
}

/** Tekrar izleme sayacı: aynı kurallar, başlangıç alanı `rewatchStartedAt`. */
export function getRewatchTimerInfo(movie: Movie, nowMs = Date.now()) {
  return getMovieTimerInfo({ ...movie, startedAt: movie.rewatchStartedAt ?? null }, nowMs);
}

function planItemMinuteRange(time: string, runtime?: number): { start: number; end: number } {
  const [h, m] = time.split(':').map((n) => parseInt(n, 10) || 0);
  const start = h * 60 + m;
  const end = start + (runtime && runtime > 0 ? runtime : 115);
  return { start, end };
}

function planItemsOverlap(dateA: string, timeA: string, runtimeA: number | undefined, dateB: string, timeB: string, runtimeB: number | undefined): boolean {
  if (dateA !== dateB) return false;
  const A = planItemMinuteRange(timeA, runtimeA);
  const B = planItemMinuteRange(timeB, runtimeB);
  return A.start < B.end && B.start < A.end;
}

export function computeEndTime(time: string, runtime?: number): string {
  const { end } = planItemMinuteRange(time, runtime);
  const normalizedEnd = ((end % 1440) + 1440) % 1440;
  const h = Math.floor(normalizedEnd / 60);
  const m = normalizedEnd % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function createInitialAchievements(existingList?: AchievementProgress[]): AchievementProgress[] {
  const existingMap = new Map((existingList || []).map((a) => [a.achievementId, a]));
  return ACHIEVEMENT_DEFS.map((def) => {
    const ex = existingMap.get(def.id);
    if (ex) return { ...ex, unlockedTiers: Array.isArray(ex.unlockedTiers) ? [...ex.unlockedTiers] : [], tierDates: ex.tierDates ? { ...ex.tierDates } : {} };
    return { achievementId: def.id, current: 0, unlockedTiers: [], tierDates: {}, lastNotifiedTier: null };
  });
}

function migrateLegacyPastCollection(movies: Movie[] = [], collections: Collection[] = []): { movies: Movie[]; collections: Collection[] } {
  const pastColIds = new Set(
    collections
      .filter((c) => normalize(c.name) === normalize(PAST_WATCH_COLLECTION_NAME))
      .map((c) => c.id)
  );
  const cleanedCollections = collections.filter((c) => normalize(c.name) !== normalize(PAST_WATCH_COLLECTION_NAME));

  const cleanedMovies = movies.map((m) => {
    if (m.collectionId && pastColIds.has(m.collectionId)) {
      return {
        ...m,
        collectionId: null,
        inPastQueue: !m.watched,
        isPastWatch: m.watched ? true : m.isPastWatch,
      };
    }
    if (m.watched && m.inPastQueue) {
      return { ...m, inPastQueue: false };
    }
    return m;
  });

  return { movies: cleanedMovies, collections: cleanedCollections };
}

function defaultData(): ExtendedAppData {
  return {
    agentId: generateAgentId(),
    nickname: 'Yeni Üye',
    recoveryKey: generateRecoveryKey(),
    movies: [], series: [], removedSeriesTitles: [], collections: [],
    genres: DEFAULT_GENRES, reviewTags: DEFAULT_REVIEW_TAGS, history: [],
    archivedStats: undefined, historyArchiveCutoff: undefined, lastHistoryArchiveAt: undefined,
    achievements: createInitialAchievements(),
    criteria: [
      { id: 'crit_1', name: 'Senaryo ve Hikaye', weight: 10, appliesTo: 'both', genres: [] },
      { id: 'crit_2', name: 'Oyunculuk', weight: 8, appliesTo: 'both', genres: [] },
      { id: 'crit_3', name: 'Görsel Yönetim', weight: 7, appliesTo: 'both', genres: [] }
    ],
    xp: 0, level: 1, totalXp: 0, xpEvents: [], lastWatchDate: null, dailyStreak: 0, dailyStreakDate: null,
    showLockedNames: false, showBadgeDetails: false, reducedMotion: false, fastCelebrations: false, aiChatHistory: [], theme: 'premium-dark',
    altWatchTemplate: 'https://duckduckgo.com/?q=\\site:hdfilmcehennemi.nl+{title}+{year}+izle',
    externalActions: [], totalDuelsCompleted: 0, giantSlayerWins: 0,
    duelRounds: 10, duelSeenPairs: [],
    weeklyPlan: [], notificationsEnabled: false, shareWatchedInFeed: true, sharePastWatchedInFeed: true,
    notifyMessages: true, notifyFriendRequests: true, notifyLists: true,
    coins: 150, coinLedger: [{ id: 'welcome', amount: 150, kind: 'welcome', label: 'Pazar açılış hediyesi', refId: 'welcome', createdAt: new Date().toISOString() }], inventory: [], equipped: {}, activeEffects: [],
    marketRerollNonce: 0, marketIntroSeen: false,
    marketStats: { purchases: 0, coinsSpent: 0, contractsCompleted: 0, contractsFailed: 0, weeklyContractsFailed: 0, contractsCancelled: 0 },
    showcase: [],
    lastCloudSync: Date.now()
  };
}

/**
 * Kayıttaki XP defterini normalize eder ve türetilmiş alanları YENİDEN yazar.
 * - `xpEvents` varsa aynen korunur (append-only),
 * - yoksa V2 `totalXp` (ve varsa `bonusXp`/`xpBaseline`) tek seferlik göç eder,
 * - `totalXp`, `level`, `xp` her zaman defterden türetilir (otorite defterdir).
 */
function reconcileXpLedger(state: ExtendedAppData): ExtendedAppData {
  const raw = state as ExtendedAppData & { bonusXp?: number; xpBaseline?: number };
  const events = migrateLegacyXp({
    events: raw.xpEvents,
    localTotalXp: raw.totalXp,
    bonusXp: raw.bonusXp,
    xpBaseline: raw.xpBaseline,
  });
  const totalXp = sumXpEvents(events);
  const levelInfo = levelFromXp(totalXp);
  const { bonusXp: _legacyBonus, xpBaseline: _legacyBaseline, ...rest } = raw;
  return {
    ...rest,
    xpEvents: events,
    totalXp,
    level: levelInfo.level,
    xp: levelInfo.currentLevelXp,
  };
}

/** Yalnız toplamları defterden yeniden hesaplar; göç YAPMAZ. */
function applyLedgerTotals(state: ExtendedAppData): ExtendedAppData {
  const events = normalizeXpEvents(state.xpEvents);
  const totalXp = sumXpEvents(events);
  const levelInfo = levelFromXp(totalXp);
  return {
    ...state,
    xpEvents: events,
    totalXp,
    level: levelInfo.level,
    xp: levelInfo.currentLevelXp,
  };
}

/** Verinin kullanıcıya ait gerçek ilerleme taşıyıp taşımadığını anlar. */
function hasMeaningfulProgress(source: any): boolean {
  if (!source || typeof source !== 'object') return false;
  const movies = Array.isArray(source.movies) ? source.movies.length : 0;
  const series = Array.isArray(source.series) ? source.series.length : 0;
  const history = Array.isArray(source.history) ? source.history.length : 0;
  const achievements = Array.isArray(source.achievements)
    ? source.achievements.reduce(
      (sum: number, item: any) => sum + (Array.isArray(item?.unlockedTiers) ? item.unlockedTiers.length : 0),
      0,
    )
    : 0;
  const totalXp = Array.isArray(source.xpEvents)
    ? sumXpEvents(source.xpEvents)
    : Number(source.totalXp || 0);
  return movies > 0 || series > 0 || history > 0 || achievements > 0 || totalXp > 0;
}

export function resolveTMDBGenres(incomingGenres: string[], existingGenres: string[]): string[] {
  const resolved = incomingGenres.map((incoming) => {
    const cleanIn = normalize(incoming).replace(/[\s-]/g, '');
    let match = existingGenres.find((g) => normalize(g).replace(/[\s-]/g, '') === cleanIn);
    if (match) return match;
    match = existingGenres.find((g) => {
      const cleanG = normalize(g).replace(/[\s-]/g, '');
      return cleanG.length >= 3 && cleanIn.length >= 3 && (cleanIn.startsWith(cleanG) || cleanG.startsWith(cleanIn));
    });
    return match || incoming;
  });
  return Array.from(new Set(resolved));
}

function addNewGenres(currentGenres: string[], incomingGenres: string[]): string[] {
  const newItems = incomingGenres.filter((inc) => !currentGenres.some((cur) => normalize(cur) === normalize(inc)));
  return newItems.length > 0 ? [...currentGenres, ...newItems] : currentGenres;
}

/**
 * XP/SEVİYE UZLAŞTIRMASI — otorite XP DEFTERİDİR.
 *
 * Eski sürüm başarım + görev listelerini yeniden topluyordu (çift sayım ve
 * bulut XP'sinin düşmesi). V3'te buradan HİÇBİR liste okunmaz:
 * `totalXp = sum(xpEvents.amount)`, `level = levelFromXp(totalXp).level`.
 * Defterde yoksa V2 toplamı tek seferlik `legacy` kaydına dönüşür.
 */
function synchronizeXPAndLevel(
  state: ExtendedAppData,
  isSilent = false,
  opts?: { deferLevelUp?: boolean }
): ExtendedAppData {
  const oldLevel = state.level || 1;
  const reconciled = reconcileXpLedger(state);
  const correctedLevelInfo = levelFromXp(reconciled.totalXp);

  const newState: ExtendedAppData = syncMilestoneItems(reconciled, correctedLevelInfo.level);

  // Seviye atlama tetiği: her ara seviye ayrı kutlamaya girer (deferLevelUp ile
  // başarım batch'inde ertelenir — seviyeler XP reveal'ından sırayla enqueue edilir).
  if (!isSilent && !opts?.deferLevelUp) {
    const withCoins = awardLevelCoins(newState, oldLevel, correctedLevelInfo.level);
    const ups = applyLevelUps(withCoins, oldLevel, correctedLevelInfo.level);
    withCoins.pendingLevelUp = ups.pendingLevelUp;
    withCoins.pendingLevelUpQueue = ups.pendingLevelUpQueue;
    return withCoins;
  }

  return newState;
}

function countActiveWatchDaysThisWeek(state: Pick<ExtendedAppData, 'history'>, week = weekKey()): number {
  const days = new Set<string>();
  for (const item of state.history || []) {
    if (item.isPastWatch || !item.watchedAt) continue;
    if (weekKey(item.watchedAt) !== week) continue;
    days.add(localDayKey(item.watchedAt));
  }
  return days.size;
}

/** Günlük seri ve haftalık 5 gün aktivite coinlerini uygular. */
function applyWatchEconomyRewards(state: ExtendedAppData, wasNewDay: boolean): ExtendedAppData {
  let next = state;
  if (wasNewDay) {
    next = awardStreakCoins(next, todayStr(), next.dailyStreak || 0);
  }
  return awardWeeklyActivityCoins(
    next,
    weekKey(),
    countActiveWatchDaysThisWeek(next),
  );
}

function withWatchEconomyRewards(state: ExtendedAppData, wasNewDay: boolean): ExtendedAppData {
  const before = coinBalance(state);
  const rewarded = applyWatchEconomyRewards(state, wasNewDay);
  const gained = coinBalance(rewarded) - before;
  if (gained <= 0) return rewarded;
  return {
    ...rewarded,
    pendingCoinGain: mergePendingCoinGain(
      rewarded.pendingCoinGain,
      gained,
      'İzleme ödülü',
      true,
    ),
  };
}

/**
 * Aynı anda/arka arkaya gelen coin kazanımlarını tek animasyonda birleştirir.
 * `final` yalnızca son parça işlendiğinde true olur; AppContext ara parçaları
 * tüketmez, böylece üst üste başarım/seviye ödülleri tek toplam olarak gösterilir.
 */
function mergePendingCoinGain(
  previous: AppData['pendingCoinGain'],
  addition: number,
  label: string,
  final: boolean
): AppData['pendingCoinGain'] {
  const amount = (previous?.amount ?? 0) + Math.max(0, addition);
  if (amount <= 0) return undefined;
  return {
    amount,
    label: previous?.label || label,
    final,
  };
}

/**
 * XP bar animasyonu kuyruğu: ilk kazanım pendingXpGain'de hemen gösterilir,
 * ardından gelenler pendingXpGainQueue'da sırayla bekler. Böylece art arda
 * gelen görev/başarım/kontrat XP'leri birbirini EZMEZ.
 */
function mergePendingXpGain(
  state: Pick<ExtendedAppData, 'pendingXpGain' | 'pendingXpGainQueue'>,
  payload: NonNullable<AppData['pendingXpGain']>
): Pick<ExtendedAppData, 'pendingXpGain' | 'pendingXpGainQueue'> {
  if (!state.pendingXpGain) {
    return { pendingXpGain: payload, pendingXpGainQueue: state.pendingXpGainQueue };
  }
  return {
    pendingXpGain: state.pendingXpGain,
    pendingXpGainQueue: [...(state.pendingXpGainQueue ?? []), payload],
  };
}

/**
 * Seviye atlama kuyruğu: oldLevel+1..newLevel aralığındaki HER ara seviye ayrı
 * kutlama olarak yazılır. trigger (pendingLevelUp) sıradaki ilk kutlamadır;
 * kalanlar pendingLevelUpQueue'da bekler ve modal her dismiss'te PROMOTE_LEVEL_UP
 * ile sıradaki açılır. existingTop sayesinde sync + reveal kesişiminde çift
 * kutlama oluşmaz (zaten kuyrukta/beğenilmiş olan seviyeler eklenmez).
 */
function applyLevelUps(
  state: Pick<ExtendedAppData, 'pendingLevelUp' | 'pendingLevelUpQueue'>,
  oldLevel: number,
  newLevel: number
): { pendingLevelUp?: { newLevel: number }; pendingLevelUpQueue?: number[] } {
  const keep = {
    pendingLevelUp: state.pendingLevelUp,
    pendingLevelUpQueue: state.pendingLevelUpQueue
  };
  if (newLevel <= oldLevel) return keep;

  const existingTop = Math.max(
    state.pendingLevelUp?.newLevel ?? 0,
    ...(state.pendingLevelUpQueue ?? []),
    0
  );
  const fresh: number[] = [];
  for (let lvl = oldLevel + 1; lvl <= newLevel; lvl++) {
    if (lvl > existingTop) fresh.push(lvl);
  }
  if (fresh.length === 0) return keep;

  if (!state.pendingLevelUp) {
    const [first, ...rest] = fresh;
    return {
      pendingLevelUp: { newLevel: first },
      pendingLevelUpQueue: [...(state.pendingLevelUpQueue ?? []), ...rest]
    };
  }
  return {
    pendingLevelUp: state.pendingLevelUp,
    pendingLevelUpQueue: [...(state.pendingLevelUpQueue ?? []), ...fresh]
  };
}

/**
 * Kör kalibrasyon senkronu: yeni rating'e göre calibratedScore türetir.
 * - Daha önce düelloya girmemişse (duelCount=0) kalibre puan = rating.
 * - Girdiyse kullanıcının puanı değişince BİÇİM bozulmaz: eski sapma
 *   (calibrated − rating) korunarak yeni rating'e eklenir.
 */
function syncCalibratedRating(oldRating: number | null, oldCalibrated: number | undefined, duelCount: number, newRating: number): number {
  const clamp = (n: number) => Math.min(10, Math.max(1, n));
  const r2 = (n: number) => Math.round(n * 100) / 100;
  if (!duelCount || oldCalibrated == null) return r2(clamp(newRating));
  const deviation = oldCalibrated - (oldRating ?? oldCalibrated);
  return r2(clamp(newRating + deviation));
}

type Action =
  | { type: 'ADD_MOVIE'; movie: Movie } | { type: 'DELETE_MOVIE'; id: string }
  | { type: 'START_WATCHING_MOVIE'; id: string; startedAt: string } | { type: 'CANCEL_WATCHING_MOVIE'; id: string }
  | { type: 'START_REWATCH_MOVIE'; id: string; startedAt: string } | { type: 'CANCEL_REWATCH_MOVIE'; id: string }
  | { type: 'WATCH_MOVIE'; id: string; rating: number; note: string; detailedRating?: Record<string, number>; reviewTags?: string[]; watchedAt: string; actualRuntime: number; isPastWatch?: boolean; isRewatch?: boolean; rewatchedFromPast?: boolean; historyItem: WatchHistoryItem }
  | { type: 'UNWATCH_MOVIE'; id: string }
  | { type: 'UPDATE_HISTORY_RATING'; historyId: string; rating: number; note: string; detailedRating?: Record<string, number>; reviewTags?: string[]; isPastWatch?: boolean }
  | { type: 'ADD_SERIES'; series: Series } | { type: 'DELETE_SERIES'; id: string } | { type: 'COMPLETE_SERIES'; id: string; title: string }
  | { type: 'ADD_EPISODES'; seriesId: string; episodes: Episode[] }
  | { type: 'RESTORE_EPISODES'; seriesId: string; episodes: Episode[] }
  | { type: 'WATCH_EPISODE'; seriesId: string; episodeId: string; rating: number; note: string; detailedRating?: Record<string, number>; reviewTags?: string[]; watchedAt: string; historyItem: WatchHistoryItem }
  | { type: 'UNWATCH_EPISODE'; seriesId: string; episodeId: string } | { type: 'DELETE_EPISODE'; seriesId: string; episodeId: string }
  | { type: 'SET_SERIES_PAST_QUEUE'; id: string; inPastQueue: boolean }
  /**
   * Dizi toplu puanlama aksiyonu. Seçili dizinin tüm bölümlerine (veya belirli bir
   *季ona) tek puan atar; historyItems ile ayrıntılı kayıt üretir. Ağ akışına
   * `network_logs` üzerinden yansır. (JSDoc: RATE_SERIES_BULK)
   */
  | { type: 'RATE_SERIES_BULK'; seriesId: string; scope: 'series' | 'season'; season?: number; rating: number; note: string; detailedRating?: Record<string, number>; reviewTags?: string[]; watchedAt: string; isPastWatch?: boolean; historyItems: WatchHistoryItem[]; bulkRuntimeMinutes: number }
  | { type: 'CLEAR_SERIES_RATINGS'; seriesId: string; scope: 'all' | 'series' | 'season'; season?: number }
  | { type: 'CLEAR_SERIES_EPISODE_RATINGS'; seriesId: string; seasons?: number[] }
  | { type: 'ADD_GENRE'; genre: string } | { type: 'DELETE_GENRE'; genre: string } | { type: 'RENAME_GENRE'; oldName: string; newName: string } | { type: 'RESTORE_GENRE'; genre: string; index?: number }
  | { type: 'ADD_REVIEW_TAG'; tag: string; sentiment?: 'positive' | 'negative' } | { type: 'DELETE_REVIEW_TAG'; tag: string } | { type: 'RESTORE_REVIEW_TAG'; tag: string; sentiment?: 'positive' | 'negative'; index?: number } | { type: 'RENAME_REVIEW_TAG'; oldTag: string; newTag: string; sentiment?: 'positive' | 'negative' } | { type: 'SET_TAG_SENTIMENT'; tag: string; sentiment: 'positive' | 'negative' }
  | { type: 'EDIT_MOVIE'; id: string; title: string; year: string; genres: string[]; runtime?: number; posterUrl?: string; overview?: string; tmdbId?: number; customUrl?: string; imdbId?: string; watchProviders?: WatchProvider[]; extra?: MovieExtraData }
  | { type: 'EDIT_SERIES'; id: string; title: string; genres: string[]; year?: string; posterUrl?: string; overview?: string; tmdbId?: number; customUrl?: string; imdbId?: string; watchProviders?: WatchProvider[]; extra?: SeriesExtraData }
  | { type: 'ADD_COLLECTION'; collection: Collection } | { type: 'DELETE_COLLECTION'; id: string } | { type: 'RENAME_COLLECTION'; id: string; name: string }
  | { type: 'SET_MOVIE_COLLECTION'; id: string; collectionId: string | null }
  | { type: 'SET_MOVIE_PAST_QUEUE'; id: string; inPastQueue: boolean }
  | { type: 'IMPORT_DATA'; data: ExtendedAppData } | { type: 'IMPORT_LEGACY_DATA'; payload: LegacyImportPayload } | { type: 'MERGE_SHARED_LIST'; movies: Movie[]; series: Series[]; collections: Collection[]; genres: string[] }
  | { type: 'HYDRATE_FROM_IDB'; data: ExtendedAppData; quests?: unknown }
  | { type: 'APPLY_HISTORY_ARCHIVE'; history: WatchHistoryItem[]; archivedStats: ArchivedStats; cutoff: string; lastArchivedAt: string }
  | { type: 'MARK_HISTORY_ARCHIVE_PROMPT'; at: string }
  | { type: 'SET_ACHIEVEMENT_PROGRESS'; progress: AchievementProgress[] }
  | { type: 'TOGGLE_LOCKED_NAMES' } | { type: 'TOGGLE_BADGE_DETAILS' } | { type: 'TOGGLE_REDUCED_MOTION' } | { type: 'TOGGLE_FAST_CELEBRATIONS' } | { type: 'CONSUME_NEXT_TOAST' } | { type: 'CLEAR_LEVELUP' } | { type: 'CLEAR_XP_GAIN' } | { type: 'PROMOTE_LEVEL_UP' } | { type: 'CLEAR_LEVEL_UP_QUEUE' } | { type: 'SYNC_ACHIEVEMENTS' }
  | { type: 'UPDATE_AI_HISTORY'; messages: AIMessage[] }
  | { type: 'ADD_CRITERION'; criterion: RatingCriterion } | { type: 'EDIT_CRITERION'; id: string; criterion: RatingCriterion } | { type: 'DELETE_CRITERION'; id: string } | { type: 'RESTORE_CRITERION'; criterion: RatingCriterion; index?: number }
  | { type: 'UPDATE_ALT_TEMPLATE'; template: string } | { type: 'SET_THEME'; theme: string }
  | {
      type: 'GRANT_XP';
      xp: number;
      /** Defter kaynağı; verilmezse 'system'. */
      source?: XpEventSource;
      /** İdempotency anahtarı. Verilmezse her çağrı tekil sayılır. */
      sourceId?: string;
      label?: string;
      /** Çarpan öncesi taban; verilmezse `xp`. */
      base?: number;
      multiplier?: number;
    }
  | { type: 'ADD_PLAN_ITEM'; item: WeeklyPlanItem }
  | { type: 'DELETE_PLAN_ITEM'; id: string } | { type: 'RESTORE_PLAN_ITEM'; item: WeeklyPlanItem; index?: number }
  | { type: 'UPDATE_PLAN_ITEM'; id: string; date: string; time: string }
  | { type: 'PRUNE_EXPIRED_PLAN_ITEMS'; today?: string }
  | { type: 'TOGGLE_NOTIFICATIONS'; enabled: boolean }
  | { type: 'TOGGLE_SHARE_WATCHED'; enabled: boolean }
  | { type: 'TOGGLE_SHARE_PAST_WATCHED'; enabled: boolean }
  | { type: 'SET_NICKNAME'; nickname: string }
  | { type: 'RECOVER_IDENTITY'; agentId: string; recoveryKey: string; nickname: string }
  | { type: 'TOGGLE_SPECIFIC_NOTIFICATION'; key: 'notifyMessages' | 'notifyFriendRequests' | 'notifyLists'; enabled: boolean }
  | { type: 'SET_SHOWCASE'; showcase: ShowcaseItem[] }
  | { type: 'FORCE_XP_SYNC' }
  | { type: 'RECONCILE_REWARDS'; quests?: unknown }
  | { type: 'REPLACE_FROM_CLOUD_STORAGE'; data: ExtendedAppData; questData?: any }
  | { type: 'ABANDON_MEDIA'; mediaType: 'movie' | 'series'; id: string; abandonedAt?: string; progress?: AbandonedProgress; reasons?: string[]; note?: string }
  | { type: 'REVIVE_MEDIA'; mediaType: 'movie' | 'series'; id: string }
  | { type: 'RESOLVE_DUEL'; winnerId: string; loserId: string; mediaType?: 'movie' | 'series' }
  | { type: 'RESOLVE_DUEL_TIE'; firstId: string; secondId: string; mediaType?: 'movie' | 'series' }
  | { type: 'SKIP_DUEL'; aId: string; bId: string; mediaType: 'movie' | 'series' }
  | { type: 'SET_DUEL_ROUNDS'; rounds: number }
  | { type: 'APPLY_CALIBRATION_SUGGESTION'; id: string; newRating: number }
  | { type: 'SET_EXTERNAL_ACTIONS'; actions: ExternalActionTemplate[] }
  | { type: 'GRANT_COINS'; amount: number; kind: CoinTx['kind']; label: string; refId: string; itemId?: string }
  | { type: 'GRANT_CONTRACT_REWARD'; xp: number; coins: number; refId: string; label: string; base?: number; multiplier?: number; sourceId?: string }
  | { type: 'PURCHASE_ITEM'; itemId: string; name: string; price: number; kind: string; consumable?: boolean; coupon?: boolean }
  | { type: 'EQUIP_ITEM'; slot: 'frameId' | 'titleId' | 'badgeId' | 'badgeId2' | 'backgroundId' | 'nameEffectId'; itemId: string | null }
  | { type: 'USE_ITEM'; itemId: string; effect: string; label: string }
  | { type: 'PIN_CONTRACT'; contractId: string; week: string }
  | { type: 'CONSUME_EFFECT'; itemId: string }
  | { type: 'SET_SERIES_RUNTIME'; seriesId: string; episodeRuntime?: number; runtimes?: Record<string, number> }
  | { type: 'MARK_MARKET_INTRO_SEEN' }
  | { type: 'REROLL_MARKET' }
  | { type: 'CLEAR_COIN_GAIN' }
  | { type: 'GRANT_ITEM'; itemId: string; label: string; refId: string }
  | { type: 'RECORD_MARKET_OUTCOME'; outcome: 'failed' | 'cancelled'; weekly: boolean; penalty: number; label: string; refId: string }
  | { type: 'RESTORE_MOVIE'; movie: Movie; index?: number; planItems?: WeeklyPlanItem[] }
  | { type: 'RESTORE_UNWATCH_MOVIE'; movie: Movie; historyItems?: Array<{ item: WatchHistoryItem; index: number }> }
  | { type: 'RESTORE_SERIES'; series: Series; index?: number }
  | { type: 'RESTORE_UNWATCH_EPISODE'; seriesId: string; episode: Episode; historyItems?: Array<{ item: WatchHistoryItem; index: number }> }
  | { type: 'RESTORE_COLLECTION'; collection: Collection; index?: number; movieIds?: string[] }
  | { type: 'WATCH_SERIES_UP_TO'; seriesId: string; targetSeason: number; targetEpisode: number; watchedAt: string; historyItems: WatchHistoryItem[] };

const FIXED_BUGGED_ACHIEVEMENTS = new Set(['selective_critic', 'weekend_cinema', 'loyalty_test', 'break_taker', 'lost_colony', 'final_phobia', 'ghost_viewer', 'secret_critic']);

// Tutorial ilerlemesini oku (gizli başarım için): adım-tutorial + akademi dersi toplamı
function readTutorialUnitCount(): number {
  try {
    const raw = localStorage.getItem('sinevia-tutorial-v1');
    if (!raw) return 0;
    const p = JSON.parse(raw);
    const stepDone = Array.isArray(p.completed) ? p.completed.length : 0;
    const academyDone = Array.isArray(p.academyDone) ? p.academyDone.length : 0;
    return stepDone + academyDone;
  } catch {
    return 0;
  }
}

/**
 * Puan (rating) değerine BAĞLI başarımlar: bir yapımın puanı değiştirildiğinde
 * (10 → 1 gibi) bu başarımların yeni kilitleri yeniden açılamaz. Örn. filmi 10
 * verip "10 puan verme" başarımını aldıktan sonra 1'e çevirmek "1 puan verme"
 * başarımını kazandırmaz. İlk puan ataması (WATCH_MOVIE) normal yoldan geçer.
 */
const RATING_SCOPED_ACHIEVEMENTS = new Set([
  'perfect_rating', 'high_rating', 'low_rating', 'hater', 'polarization',
  'selective_critic', 'secret_perfectionist', 'past_masterpiece', 'past_series_masterpiece',
]);

export function applyAchievements(state: ExtendedAppData, opts?: { skipRatingUnlocks?: boolean }): ExtendedAppData {
  const unlocked: { achievementId: string; tier: string; xp: number; name: string; icon: string; description: string }[] = [];

  const allValidHistory = [...(state.history || [])].filter((h) => {
    if (!h.watchedAt) return false;
    const t = new Date(h.watchedAt).getTime();
    return !isNaN(t) && t > 1262304000000;
  }).sort((a, b) => new Date(a.watchedAt).getTime() - new Date(b.watchedAt).getTime());

  const validHistory = allValidHistory.filter((h) => !resolveHistoryPast(h, state.movies || [], state.series || []));
  const moviesHistory = validHistory.filter((h) => h.type === 'movie' || h.kind === 'movie');
  const seriesHistory = validHistory.filter((h) => h.type === 'series' || h.kind === 'series');

  const maxConsecutiveDays = (dates: Iterable<string>) => {
    const unique = Array.from(new Set(dates)).sort();
    let max = 0, current = 0;
    for (let i = 0; i < unique.length; i++) {
      if (i === 0) { current = 1; max = 1; continue; }
      const diff = Math.round((new Date(unique[i]).getTime() - new Date(unique[i - 1]).getTime()) / 86400000);
      current = diff === 1 ? current + 1 : 1;
      if (current > max) max = current;
    }
    return max;
  };

  const newAchievements = createInitialAchievements(state.achievements);
  const progressMap = new Map(newAchievements.map((a) => [a.achievementId, a]));

  const watchedMovies = state.movies.filter((m) => m.watched && !m.isPastWatch);
  // Eski hesaplarda kütüphanede "izlendi" işaretli ama geçmiş kaydı olmayan
  // filmler olabilir (veya geçmiş arşivden düşmüş olabilir). İzleme sayısı ve
  // sinefil başarımları bu filmleri de saymalı; geçmişteki kayıtlarla aynı
  // filmi iki kez saymamak için film kimliği üzerinden tekilleştirilir.
  const watchedMovieIdsInHistory = new Set(
    moviesHistory.map((h) => h.itemId || h.id).filter(Boolean),
  );
  const unmatchedWatchedMoviesCount = watchedMovies.filter((m) => !watchedMovieIdsInHistory.has(m.id)).length;
  const watchedMoviesWithRuntime = watchedMovies.filter((m) => m.runtime);
  const pastWatchedMovies = state.movies.filter((m) => m.watched && m.isPastWatch);
  const pastWatchedSeries = state.series.filter((s) => s.isPastWatch);
  const movieById = new Map(state.movies.map((m) => [m.id, m]));
  const seriesById = new Map(state.series.map((s) => [s.id, s]));

  // Tek geçiş: tüm başarımların okuduğu ortak sayaçlar burada bir kez hesaplanır.
  const M = {
    tens: 0, nines: 0, low3: 0, low2: 0, rated: 0, ratedWithNote: 0, noted: 0,
    epicNotes: 0, emptyNotes: 0, trashNotes: 0, capsNotes: 0,
    nightOwl: 0, weekendWatcher: 0, newYearLonely: 0, lightSpeed: 0,
    morningSweet: 0, nostalgia: 0, movieRated: 0, movieHasTen: false,
    seriesBulkCount: 0, timeBender: 0, epicWatcher: 0, shortSweet: 0,
    liveTimer: 0, speedWatcher: 0, timeSaver: 0, patientPurist: 0, secretSpeedrunner: 0,
    marathonDays: 0, maxSeriesDay: 0, maxWeekendMovies: 0, caveman: 0,
    maxLoyalty: 0, maxGap: 0, couchPotatoDays: 0, uniqueRatings: 0,
    seriesTime: 0, seriesCompleteTime: 0, seriesBingeTime: 0,
    collectionComplete: 0, universeConqueror: 0,
    finalPhobia: 0, delayedGoodbye: 0,
  };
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
    action: new Set<string>(), comedy: new Set<string>(), drama: new Set<string>(),
    horror: new Set<string>(), scifi: new Set<string>(),
  };

  for (const h of validHistory) {
    const ts = new Date(h.watchedAt);
    const day = localDayKey(h.watchedAt);
    const isMovie = h.type === 'movie' || h.kind === 'movie';
    const isSeries = h.type === 'series' || h.kind === 'series';
    const rating = h.originalRating ?? h.rating;
    const note = h.note;
    const noteLen = note ? note.trim().length : 0;
    const bulk = Boolean(h.bulkRating);
    const hr = ts.getHours();
    const dow = ts.getDay();

    // Puan düzenlemesi (previousRating != null) başarım sayımlarını TETIKLEMEZ.
    // Yalnız ilk kez verilen puan (previousRating == null) sayılır; böylece
    // puan değiştirme yeni başarıma neden olmaz, eski kazanımlar korunur.
    const isFirstRating = h.previousRating == null;

    if (h.genres) for (const g of h.genres) uniqueGenres.add(g);

    if (isFirstRating && rating !== null && rating !== undefined) {
      M.rated++;
      uniqueRatings.add(rating);
      if (rating === 10) M.tens++;
      if (rating === 9 || rating === 9.5) M.nines++;
      if (rating <= 3) M.low3++;
      if (rating <= 2) M.low2++;
      if (noteLen > 0) M.ratedWithNote++;
    }
    if (noteLen > 0) M.noted++;
    if (noteLen >= 5000) M.epicNotes++;
    if (noteLen === 0) M.emptyNotes++;
    if (rating !== null && rating !== undefined && rating < 3 && noteLen >= 500) M.trashNotes++;
    if (noteLen >= 5) {
      const n = note!.trim();
      if (/[a-zA-ZğüşöçİĞÜŞÖÇ]/.test(n) && n === n.toLocaleUpperCase('tr-TR')) M.capsNotes++;
    }

    if (!bulk) {
      if (hr >= 0 && hr < 5) M.nightOwl++;
      if (dow === 0 || dow === 6) M.weekendWatcher++;
      if ((ts.getMonth() === 11 && ts.getDate() === 31 && hr >= 20) || (ts.getMonth() === 0 && ts.getDate() === 1 && hr <= 4)) M.newYearLonely++;
      allBulkFreeDayCounts[day] = (allBulkFreeDayCounts[day] || 0) + 1;
      if (isSeries) {
        seriesBulkFreeDayCounts[day] = (seriesBulkFreeDayCounts[day] || 0) + 1;
        M.seriesBulkCount++;
      }
    } else if (isSeries) {
      // Toplu puanlama tek degerlendirmedir; kapsam kredisi: sezon=1,
      // dizi=min(sezon sayisi, 5). Bolum/sure metriklerine katki yoktur.
      const sid = h.seriesId || h.itemId || h.id;
      const show = seriesById.get(sid);
      M.seriesBulkCount += getBulkScopeCredit(h.ratingScope, countSeriesSeasons(show));
    }

    if (h.genres) {
      let gAction = false, gComedy = false, gDrama = false, gHorror = false, gScifi = false;
      for (const g of h.genres) {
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
        const sid = h.seriesId || h.itemId || h.id;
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
      if (isFirstRating && rating !== null && rating !== undefined) M.movieRated++;
      if (isFirstRating && rating === 10) M.movieHasTen = true;
      if (hr >= 6 && hr < 9) M.morningSweet++;
      if (h.year && parseInt(h.year) <= 1980) M.nostalgia++;
      if (dow === 0 || dow === 6) {
        const sat = new Date(ts.getFullYear(), ts.getMonth(), ts.getDate() - (dow === 0 ? 1 : 0));
        const k = `${sat.getFullYear()}-${String(sat.getMonth() + 1).padStart(2, '0')}-${String(sat.getDate()).padStart(2, '0')}`;
        movieWeekendCounts[k] = (movieWeekendCounts[k] || 0) + 1;
      }
      const m = movieById.get(h.itemId || h.id);
      const mins = h.actualRuntime || m?.actualRuntime || m?.runtime;
      if (mins) couchPotatoDayMinutes[day] = (couchPotatoDayMinutes[day] || 0) + mins;
      if (rating !== null && rating !== undefined && m?.addedAt) {
        const addTime = new Date(m.addedAt).getTime(), watchTime = ts.getTime();
        if (!isNaN(addTime) && addTime > 1262304000000 && (watchTime - addTime) / 3600000 <= 24 && watchTime - addTime >= 0) M.lightSpeed++;
      }
    }

    if (isSeries) {
      seriesDays.add(day);
      const sid = h.seriesId || h.itemId || h.id;
      if (!loyaltyDaysBySeries[sid]) loyaltyDaysBySeries[sid] = new Set();
      loyaltyDaysBySeries[sid].add(day);
      if (!watchTimesBySeries[sid]) watchTimesBySeries[sid] = [];
      watchTimesBySeries[sid].push(ts.getTime());
      if (rating !== null && rating !== undefined) {
        const s = seriesById.get(sid);
        if (s?.addedAt) {
          const addTime = new Date(s.addedAt).getTime(), watchTime = ts.getTime();
          if (!isNaN(addTime) && addTime > 1262304000000 && (watchTime - addTime) / 3600000 <= 24 && watchTime - addTime >= 0) M.lightSpeed++;
        }
      }
    }
  }

  // Arşivlenen (365 günden eski) kayıtların geçmiş sayaçlarını canlı sayaçlara ekle.
  // `FIXED_BUGGED_ACHIEVEMENTS` kademeleri `currentVal` düşünce geri alındığı için
  // bu birleşim zorunludur; aksi hâlde arşivleme başarım kaybettirir.
  const archivedActivity = state.archivedStats?.activity;
  if (archivedActivity) {
    M.tens += archivedActivity.tens;
    M.nines += archivedActivity.nines;
    M.low3 += archivedActivity.low3;
    M.low2 += archivedActivity.low2;
    M.rated += archivedActivity.rated;
    M.ratedWithNote += archivedActivity.ratedWithNote;
    M.noted += archivedActivity.noted;
    M.epicNotes += archivedActivity.epicNotes;
    M.emptyNotes += archivedActivity.emptyNotes;
    M.trashNotes += archivedActivity.trashNotes;
    M.capsNotes += archivedActivity.capsNotes;
    M.nightOwl += archivedActivity.nightOwl;
    M.weekendWatcher += archivedActivity.weekendWatcher;
    M.newYearLonely += archivedActivity.newYearLonely;
    M.lightSpeed += archivedActivity.lightSpeed;
    M.morningSweet += archivedActivity.morningSweet;
    M.nostalgia += archivedActivity.nostalgia;
    M.movieRated += archivedActivity.movieRated;
    M.movieHasTen = M.movieHasTen || archivedActivity.movieHasTen;
    M.seriesBulkCount += archivedActivity.seriesBulkCount;
    M.maxSeriesDay = Math.max(M.maxSeriesDay, archivedActivity.maxSeriesDay);
    M.maxWeekendMovies = Math.max(M.maxWeekendMovies, archivedActivity.maxWeekendMovies);
    M.caveman = Math.max(M.caveman, archivedActivity.caveman);
    M.maxLoyalty = Math.max(M.maxLoyalty, archivedActivity.maxLoyalty);
    M.maxGap = Math.max(M.maxGap, archivedActivity.maxGap);
    M.couchPotatoDays += archivedActivity.couchPotatoDays;
    for (const key of ['action', 'comedy', 'drama', 'horror', 'scifi'] as const) {
      movieGenreCounts[key] += archivedActivity.movieGenreCounts[key] ?? 0;
    }
    for (const rating of archivedActivity.uniqueRatings) uniqueRatings.add(rating);
    for (const genre of archivedActivity.uniqueGenres) uniqueGenres.add(genre);
  }

  M.marathonDays = Object.values(allBulkFreeDayCounts).filter((c) => c >= 3).length + (archivedActivity?.marathonDays ?? 0);
  M.maxSeriesDay = Math.max(0, ...Object.values(seriesBulkFreeDayCounts), archivedActivity?.maxSeriesDay ?? 0);
  M.maxWeekendMovies = Math.max(0, ...Object.values(movieWeekendCounts), archivedActivity?.maxWeekendMovies ?? 0);
  M.uniqueRatings = uniqueRatings.size;
  M.couchPotatoDays = Object.values(couchPotatoDayMinutes).filter((m) => m > 300).length
    + (archivedActivity?.couchPotatoDays ?? 0);

  // "Caveman": günde 5+ izleme yapılan günlerin en uzun kesintisiz serisi.
  {
    const qualifying = Object.keys(allBulkFreeDayCounts).filter((d) => allBulkFreeDayCounts[d] >= 5).sort();
    let streak = 0;
    for (let i = 0; i < qualifying.length; i++) {
      if (i === 0) { streak = 1; M.caveman = 1; continue; }
      const diff = Math.round((new Date(qualifying[i]).getTime() - new Date(qualifying[i - 1]).getTime()) / 86400000);
      streak = diff === 1 ? streak + 1 : 1;
      if (streak > M.caveman) M.caveman = streak;
    }
    M.caveman = Math.max(M.caveman, archivedActivity?.caveman ?? 0);
  }

  Object.values(loyaltyDaysBySeries).forEach((daySet) => {
    const maxForSeries = maxConsecutiveDays(daySet);
    if (maxForSeries > M.maxLoyalty) M.maxLoyalty = maxForSeries;
  });
  Object.values(watchTimesBySeries).forEach((times) => {
    const sorted = [...times].sort((a, b) => a - b);
    for (let i = 1; i < sorted.length; i++) {
      const gap = Math.max(0, (sorted[i] - sorted[i - 1]) / 86400000);
      if (gap > M.maxGap) M.maxGap = gap;
    }
  });
  M.maxGap = Math.floor(M.maxGap);

  for (const m of watchedMovies) {
    if (m.actualRuntime != null && m.runtime != null && m.actualRuntime < m.runtime) {
      M.speedWatcher++;
      M.timeSaver += m.runtime - m.actualRuntime;
    }
    if (m.startedAt != null && m.actualRuntime != null) M.liveTimer++;
    if (m.startedAt != null && m.actualRuntime != null && m.runtime != null && m.actualRuntime >= m.runtime) M.patientPurist++;
    if (m.actualRuntime != null && m.runtime != null && m.runtime >= 90 && m.actualRuntime <= Math.floor(m.runtime / 2)) M.secretSpeedrunner++;
  }
  for (const m of watchedMoviesWithRuntime) {
    M.timeBender += m.actualRuntime && m.actualRuntime > 0 ? Math.min(m.actualRuntime, m.runtime || 110) : (m.runtime || 0);
    if ((m.runtime || 0) >= 180) M.epicWatcher++;
    if ((m.runtime || 0) > 0 && (m.runtime || 0) < 90) M.shortSweet++;
  }

  // Dizi sezonları: toplam izleme süresi, biten dizi süresi ve günlük binge rekoru.
  // Kural: TOPLU PUANLANAN sezon/diziler burada SAYILMAZ — izleme süresi
  // başarımları yalnızca teker teker izlenen bölümlerden kazanılır.
  {
    const bingeDayMinutes: Record<string, number> = {};
    for (const s of state.series.filter((x) => !x.isPastWatch)) {
      const eps = s.episodes || [];
      const ratedSeasons = new Set(Object.keys(s.seasonRatings || {}).map(Number));
      let total = 0;
      let completedAll = eps.length > 0;
      for (const ep of eps) {
        if (!ep.watched) { completedAll = false; continue; }
        // Toplu puanla işaretlenmiş bölüm: süre başarımına katkı VERMEZ.
        if (s.overallRating != null || ratedSeasons.has(ep.season)) continue;
        const mins = ep.runtime || s.episodeRuntime || 0;
        total += mins;
        if (mins > 0 && ep.watchedAt) {
          const key = localDayKey(ep.watchedAt);
          bingeDayMinutes[key] = (bingeDayMinutes[key] || 0) + mins;
        }
      }
      // Dizinin kendisi toplu puanlandıysa "bitmiş dizi süresi" de sayılmaz.
      if (s.overallRating != null) completedAll = false;
      M.seriesTime += total;
      if (completedAll) M.seriesCompleteTime += total;
    }
    M.seriesBingeTime = Math.max(0, ...Object.values(bingeDayMinutes));
  }

  // Koleksiyonlar: hem "tamamlanan" hem "3+ filmi tamamlanan evren" sayısı tek gezide.
  {
    const moviesByCollection = new Map<string, typeof state.movies>();
    for (const m of state.movies) {
      if (!m.collectionId) continue;
      const list = moviesByCollection.get(m.collectionId) || [];
      list.push(m);
      moviesByCollection.set(m.collectionId, list);
    }
    for (const col of state.collections || []) {
      if (normalize(col.name) === normalize(PAST_WATCH_COLLECTION_NAME)) continue;
      const cm = moviesByCollection.get(col.id) || [];
      if (cm.length > 0 && cm.every((m) => m.watched)) M.collectionComplete++;
      if (cm.length >= 3 && cm.every((m) => m.watched)) M.universeConqueror++;
    }
  }

  // Sezon finali fobisi / geç vedalaşma: her dizi tek kez gezilir.
  for (const s of state.series.filter((x) => !x.isPastWatch)) {
    if (!s.episodes || s.episodes.length < 2) continue;
    const eps = [...s.episodes].sort((a, b) => (a.season === b.season ? a.episode - b.episode : a.season - b.season));
    const finalEp = eps[eps.length - 1], penEp = eps[eps.length - 2];
    if (!(penEp.watched && penEp.watchedAt)) continue;
    const penTime = new Date(penEp.watchedAt).getTime();
    const finalTime = finalEp.watched && finalEp.watchedAt ? new Date(finalEp.watchedAt).getTime() : Date.now();
    if (isNaN(penTime) || penTime < 1262304000000 || isNaN(finalTime) || finalTime < 1262304000000) continue;
    const gap = Math.max(0, (finalTime - penTime) / 86400000);
    if (!finalEp.watched) M.finalPhobia = Math.max(M.finalPhobia, gap);
    if (finalEp.watched && gap >= 90) M.delayedGoodbye++;
  }
  M.finalPhobia = Math.floor(M.finalPhobia);

  const maxMovieDayStreak = Math.max(
    maxConsecutiveDays(movieDays),
    archivedActivity?.maxMovieDayStreak ?? 0,
  );
  const maxSeriesDayStreak = Math.max(
    maxConsecutiveDays(seriesDays),
    archivedActivity?.maxSeriesDayStreak ?? 0,
  );

  const ruthlessCritic = state.movies.filter((m) => m.abandoned && (m.runtime || 0) > 0 && m.abandonedProgress?.unit !== 'episode' && (m.abandonedProgress?.value ?? 0) <= (m.runtime || 0) / 2).length;
  const detailMaster = state.movies.filter((m) => m.detailedRating && Object.keys(m.detailedRating).length > 0).length;
  const reviewTagger = state.movies.filter((m) => (m.reviewTags || []).length > 0).length;
  const spiderSense = state.movies.filter((m) => !m.watched && m.year && parseInt(m.year) > new Date().getFullYear()).length;
  // "8+ sezon dizisini bitir" ve "100+ bölümlük diziyi bitir": TOPLU PUANLANAN
  // sezon/diziler bu tamamlama başarımlarını tetiklemez.
  const watchCompletionSeries = state.series.filter((s) => !s.isPastWatch
    && s.overallRating == null
    && Object.keys(s.seasonRatings || {}).length === 0
    && s.episodes && s.episodes.length > 0 && s.episodes.every((e) => e.watched));
  const patienceStone = watchCompletionSeries.filter((s) => Math.max(...s.episodes.map((e) => e.season)) >= 8).length;
  const halfCenturySeries = watchCompletionSeries.filter((s) => s.episodes.length > 100).length;
  const seasonComplete = (() => {
    let c = 0;
    state.series.filter((s) => !s.isPastWatch).forEach((s) => {
      const eps = s.episodes || [];
      const ratedSeasons = new Set(Object.keys(s.seasonRatings || {}).map(Number));
      const seas = new Set([...eps.map((e) => e.season), ...ratedSeasons]);
      seas.forEach((season) => {
        const sEps = eps.filter((e) => e.season === season);
        const bulkCompleted = s.overallRating != null || ratedSeasons.has(season);
        if (bulkCompleted || (sEps.length > 0 && sEps.every((e) => e.watched))) c++;
      });
    });
    return c;
  })();
  const tutorialUnits = readTutorialUnitCount();

  for (const def of ACHIEVEMENT_DEFS) {
    const prog = progressMap.get(def.id);
    if (!prog) continue;
    let currentVal = 0;

    switch (def.id) {
      case 'movie_add': currentVal = state.movies.filter((m) => !(m.isPastWatch && m.importedAt)).length; break;
      case 'series_add': currentVal = state.series.filter((s) => !(s.isPastWatch && s.importedAt)).length; break;
      case 'daily_movie': currentVal = maxMovieDayStreak; break;
      case 'daily_series': currentVal = maxSeriesDayStreak; break;
      case 'movie_genre_action': currentVal = movieGenreCounts.action; break;
      case 'series_genre_action': currentVal = seriesGenreIds.action.size + (archivedActivity?.seriesGenreCounts.action ?? 0); break;
      case 'movie_genre_comedy': currentVal = movieGenreCounts.comedy; break;
      case 'series_genre_comedy': currentVal = seriesGenreIds.comedy.size + (archivedActivity?.seriesGenreCounts.comedy ?? 0); break;
      case 'movie_genre_drama': currentVal = movieGenreCounts.drama; break;
      case 'series_genre_drama': currentVal = seriesGenreIds.drama.size + (archivedActivity?.seriesGenreCounts.drama ?? 0); break;
      case 'movie_genre_horror': currentVal = movieGenreCounts.horror; break;
      case 'series_genre_horror': currentVal = seriesGenreIds.horror.size + (archivedActivity?.seriesGenreCounts.horror ?? 0); break;
      case 'movie_genre_scifi': currentVal = movieGenreCounts.scifi; break;
      case 'series_genre_scifi': currentVal = seriesGenreIds.scifi.size + (archivedActivity?.seriesGenreCounts.scifi ?? 0); break;
      case 'perfect_rating': case 'secret_perfectionist': currentVal = M.tens; break;
      case 'high_rating': currentVal = M.nines; break;
      case 'low_rating': currentVal = M.low3; break;
      case 'secret_critic': case 'hater': currentVal = M.low2; break;
      case 'first_rating': currentVal = M.rated; break;
      case 'strict_critic': currentVal = M.ratedWithNote; break;
      case 'total_watch': case 'sinevia_legend': currentVal = validHistory.length + unmatchedWatchedMoviesCount + (archivedActivity?.totalWatch ?? 0); break;
      case 'genre_explorer': currentVal = uniqueGenres.size; break;
      case 'note_taker': currentVal = M.noted; break;
      case 'night_owl': currentVal = M.nightOwl; break;
      case 'weekend_watcher': currentVal = M.weekendWatcher; break;
      case 'marathon': currentVal = M.marathonDays; break;
      case 'secret_binge': currentVal = M.maxSeriesDay; break;
      case 'season_complete': currentVal = seasonComplete; break;
      case 'collection_complete': currentVal = M.collectionComplete; break;
      case 'caveman': currentVal = M.caveman; break;
      case 'epic_writer': currentVal = M.epicNotes; break;
      case 'ghost_viewer': currentVal = M.emptyNotes; break;
      case 'trash_lover': currentVal = M.trashNotes; break;
      case 'polarization': currentVal = M.tens >= 20 && M.low2 >= 20 ? 1 : 0; break;
      case 'new_year_lonely': currentVal = M.newYearLonely; break;
      case 'cinephile': currentVal = (seriesHistory.length + (archivedActivity?.seriesHistory ?? 0)) > 0
        ? 0
        : moviesHistory.length + unmatchedWatchedMoviesCount + (archivedActivity?.moviesHistory ?? 0); break;
      case 'short_day_profit': currentVal = Math.max(
        Object.values(movieDayCounts).filter((c) => c >= 3).length,
        archivedActivity?.shortDayProfit ?? 0,
      ); break;
      case 'selective_critic': currentVal = M.movieHasTen ? 0 : M.movieRated; break;
      case 'weekend_cinema': currentVal = M.maxWeekendMovies; break;
      case 'episode_monster': currentVal = M.seriesBulkCount; break;
      case 'patience_stone': currentVal = patienceStone; break;
      case 'loyalty_test': currentVal = M.maxLoyalty; break;
      case 'break_taker': case 'lost_colony': currentVal = M.maxGap; break;
      case 'morning_sweet': currentVal = M.morningSweet; break;
      case 'nostalgia_wind': currentVal = M.nostalgia; break;
      case 'universe_conqueror': currentVal = M.universeConqueror; break;
      case 'final_phobia': case 'delayed_goodbye': currentVal = def.id === 'final_phobia' ? M.finalPhobia : M.delayedGoodbye; break;
      case 'half_century_series': currentVal = halfCenturySeries; break;
      case 'series_time': currentVal = M.seriesTime; break;
      case 'series_binge_time': currentVal = M.seriesBingeTime; break;
      case 'series_complete_time': currentVal = M.seriesCompleteTime; break;
      case 'market_buyer': currentVal = state.marketStats?.purchases || 0; break;
      case 'market_spender': currentVal = state.marketStats?.coinsSpent || 0; break;
      case 'contract_finisher': currentVal = state.marketStats?.contractsCompleted || 0; break;
      case 'weekly_contract_fail': currentVal = state.marketStats?.weeklyContractsFailed || 0; break;
      case 'contract_cancelled': currentVal = state.marketStats?.contractsCancelled || 0; break;
      case 'light_speed': currentVal = M.lightSpeed; break;
      case 'color_palette': currentVal = M.uniqueRatings; break;
      case 'caps_lock': currentVal = M.capsNotes; break;
      case 'spider_sense': currentVal = spiderSense; break;
      case 'time_bender': currentVal = M.timeBender; break;
      case 'epic_watcher': currentVal = M.epicWatcher; break;
      case 'short_sweet': currentVal = M.shortSweet; break;
      case 'couch_potato': currentVal = M.couchPotatoDays; break;
      case 'live_timer': currentVal = M.liveTimer; break;
      case 'speed_watcher': currentVal = M.speedWatcher; break;
      case 'time_saver': currentVal = M.timeSaver; break;
      case 'patient_purist': currentVal = M.patientPurist; break;
      case 'secret_speedrunner': currentVal = M.secretSpeedrunner; break;
      case 'past_watcher': currentVal = pastWatchedMovies.length; break;
      case 'past_masterpiece': currentVal = pastWatchedMovies.filter((m) => (m.originalRating ?? m.rating) === 10).length; break;
      case 'past_critic': currentVal = pastWatchedMovies.filter((m) => (m.originalRating ?? m.rating) !== null && m.note && m.note.trim().length > 0).length; break;
      case 'past_series_watcher': currentVal = pastWatchedSeries.length; break;
      case 'past_series_masterpiece': currentVal = pastWatchedSeries.filter((s) => (s.originalOverallRating ?? s.overallRating) === 10).length; break;
      case 'past_series_critic': currentVal = pastWatchedSeries.filter((s) => s.overallNote && s.overallNote.trim().length > 0).length; break;
      case 'ruthless_critic': currentVal = ruthlessCritic; break;
      case 'scale_master': currentVal = state.totalDuelsCompleted || 0; break;
      case 'calibration_master': currentVal = (state.movies || []).reduce((sum, m) => sum + (m.calibrationChanges || 0), 0); break;
      case 'rewatch_master': currentVal = (state.history || []).filter((h) => h.isRewatch).length
        + (archivedActivity?.rewatchCount ?? 0); break;
      case 'secret_duelist': currentVal = (state.movies || []).reduce((sum, m) => sum + (m.duelWins || 0), 0); break;
      case 'secret_giant_slayer': currentVal = state.giantSlayerWins || 0; break;
      case 'detail_master': currentVal = detailMaster; break;
      case 'review_tagger': currentVal = reviewTagger; break;
      case 'tutorial_explorer': currentVal = tutorialUnits; break;
      case 'big_migration': currentVal = (state.movies.some((m) => m.importedAt) || state.series.some((s) => s.importedAt)) ? 1 : 0; break;
    }

    prog.current = currentVal;

    if (FIXED_BUGGED_ACHIEVEMENTS.has(def.id)) {
      prog.unlockedTiers = prog.unlockedTiers.filter((tName) => {
        const tDef = def.tiers.find((x) => x.tier === tName);
        const keep = tDef ? currentVal >= tDef.threshold : false;
        if (!keep && prog.tierDates) delete prog.tierDates[tName];
        return keep;
      });
    }

    for (const tier of def.tiers) {
      if (currentVal >= tier.threshold) {
        if (!prog.unlockedTiers.includes(tier.tier)) {
          // Puan değişim aksiyonlarında puan-bağılı yeni kilit açılmaz (ilerleme `current` güncellenir).
          if (opts?.skipRatingUnlocks && RATING_SCOPED_ACHIEVEMENTS.has(def.id)) continue;
          prog.unlockedTiers.push(tier.tier);
          if (!prog.tierDates) prog.tierDates = {};
          prog.tierDates[tier.tier] = new Date().toISOString();
          prog.unlockedAt = new Date().toISOString();
          prog.lastNotifiedTier = tier.tier;
          unlocked.push({ achievementId: def.id, tier: tier.tier, xp: tier.xp, name: tier.name || def.name, icon: def.icon, description: def.description.replace('{threshold}', String(tier.threshold)) });
        } else {
          if (!prog.tierDates) prog.tierDates = {};
          const d = prog.tierDates[tier.tier];
          if (!d || d.startsWith('2000-') || d.startsWith('1970-')) {
            const fb = allValidHistory.length > 0 ? allValidHistory[allValidHistory.length - 1].watchedAt : new Date().toISOString();
            prog.tierDates[tier.tier] = fb;
            if (!prog.unlockedAt || prog.unlockedAt.startsWith('2000-') || prog.unlockedAt.startsWith('1970-')) prog.unlockedAt = fb;
          }
        }
      }
    }
  }

  let stateWithAchievements = { ...state, achievements: newAchievements };
  // Başarım XP'si XP DEFTERİNE idempotent şekilde yazılır: (achievement, ach:<id>:<tier>).
  // Liste XP toplamı için ASLA yeniden taranmaz — defter tek doğrudur.
  let ledger = normalizeXpEvents(stateWithAchievements.xpEvents);
  const credited = unlocked.filter((entry) => {
    const appended = appendXpEvent(ledger, makeXpEvent({
      source: 'achievement',
      sourceId: `ach:${entry.achievementId}:${entry.tier}`,
      label: `${entry.name} · ${entry.tier}`,
      base: entry.xp,
      multiplier: 1,
      meta: { achievementId: entry.achievementId, tier: entry.tier },
    }));
    ledger = appended.events;
    return appended.added;
  });
  stateWithAchievements = { ...stateWithAchievements, xpEvents: ledger };
  // Başarım batch'inde seviye tetiği ERTELENİR: unlock XP'leri totalXp'ye yazılır ama
  // kutlama tetiklenmez — her toast reveal'ında CONSUME_NEXT_TOAST seviye farkını
  // kuyruğa yazar (causal sıra: başarım XP'si → o XP'nin seviye atlama animasyonu →
  // sıradaki başarım → … → sonraki seviye).
  stateWithAchievements = synchronizeXPAndLevel(
    stateWithAchievements,
    false,
    credited.length > 0 ? { deferLevelUp: true } : undefined
  );
  // Başarımlardan kazanılan SineCoin'ler ledger'a idempotent şekilde yazılır.
  stateWithAchievements = syncCoinLedger(stateWithAchievements);

  if (credited.length > 0) {
    const existingQueue = stateWithAchievements.pendingToasts || [];
    const uniqueUnlocked = credited.filter((u) => !existingQueue.some((eq) => eq.achievementId === u.achievementId && eq.tier === u.tier));
    return { ...stateWithAchievements, pendingToasts: [...existingQueue, ...uniqueUnlocked] };
  }
  return stateWithAchievements;
}

/**
 * Açılış / bulut indirme / elle eşitleme mutabakatı.
 * Kayıtlı verilerden türetilebilen TÜM ödülleri idempotent biçimde deftere yazar:
 * - Başarımlar (applyAchievements tüm tanımları tarar, film kitaplığındaki
 *   izlenmiş filmleri de izleme sayısına katar),
 * - Tamamlanmış görevler (XP + coin; eşya ödüllü görevde coin yazılmaz),
 * - Tamamlanmış kontratlar (contractHistory'deki her instance için XP + coin,
 *   marketStats.contractsCompleted en az geçmişteki kontrat sayısı olur).
 * Defterde aynı (source, sourceId) / refId varsa yeniden yazılmaz.
 * Tetiklenen yeni seviyelerin seviye coinleri de idempotent şekilde eklenir.
 */
export function reconcileRewards(state: ExtendedAppData, questsRaw?: unknown): ExtendedAppData {
  const raw = questsRaw !== undefined ? questsRaw : readValidQuestState();
  const questView = raw && typeof raw === 'object' && !Array.isArray(raw)
    ? raw as { completedQuests?: unknown; contractHistory?: unknown }
    : {};
  const completed = new Set(
    Array.isArray(questView.completedQuests)
      ? questView.completedQuests.filter((id): id is string => typeof id === 'string')
      : [],
  );
  const historyEntries = Array.isArray(questView.contractHistory) ? questView.contractHistory : [];

  let next = reconcileXpLedger(state);
  const oldLevel = levelFromXp(next.totalXp || 0).level;
  let events = next.xpEvents || [];

  const ensureXp = (
    source: XpEventSource,
    sourceId: string,
    label: string,
    amount: number,
    meta?: Record<string, unknown>,
  ) => {
    if (!Number.isFinite(amount) || amount <= 0) return;
    const appended = appendXpEvent(events, makeXpEvent({
      source,
      sourceId,
      label,
      base: amount,
      multiplier: 1,
      meta,
    }));
    if (appended.added) events = appended.events;
  };
  const ensureCoin = (refId: string, amount: number, kind: CoinTx['kind'], label: string) => {
    if (!Number.isFinite(amount) || amount <= 0) return;
    if (hasCoinTx(next.coinLedger, refId)) return;
    next = grantCoinsToData(next, amount, kind, label, refId);
  };

  // Tamamlanmış görevler: XP her görevde, coin yalnız eşya ödülü olmayanlarda.
  for (const def of QUEST_DEFS) {
    if (!completed.has(def.id)) continue;
    const refId = `quest:${def.id}`;
    ensureXp('quest', refId, def.title, def.xpReward, { refId });
    if (!def.itemReward) {
      ensureCoin(
        refId,
        def.coinReward ?? LIFETIME_QUEST_COINS[def.rarity] ?? 20,
        'lifetime_quest',
        `Görev: ${def.title}`,
      );
    }
  }

  // Tamamlanmış kontratlar: instanceId başına bir kez.
  const contractInstances = new Set<string>();
  for (const item of historyEntries) {
    if (!item || typeof item !== 'object') continue;
    const entry = item as Record<string, unknown>;
    const instanceId = typeof entry.instanceId === 'string' ? entry.instanceId : '';
    if (!instanceId || contractInstances.has(instanceId)) continue;
    contractInstances.add(instanceId);
    const contractId = typeof entry.contractId === 'string' ? entry.contractId : '';
    const def = CONTRACT_MAP.get(contractId);
    const label = def?.title || contractId || 'Kontrat';
    const refId = `contract:${instanceId}`;
    const xp = Number(entry.xp) || 0;
    const coins = Number(entry.coins) || 0;
    ensureCoin(refId, coins, 'contract', label);
    ensureXp('contract', refId, label, xp, { refId });
  }

  if (contractInstances.size > 0) {
    const currentStats = next.marketStats || {
      purchases: 0, coinsSpent: 0, contractsCompleted: 0,
      contractsFailed: 0, weeklyContractsFailed: 0, contractsCancelled: 0,
    };
    const contractsCompleted = Math.max(currentStats.contractsCompleted || 0, contractInstances.size);
    if (contractsCompleted !== (currentStats.contractsCompleted || 0)) {
      next = { ...next, marketStats: { ...currentStats, contractsCompleted } };
    }
  }

  if (events !== next.xpEvents) {
    next = { ...next, xpEvents: events };
  }
  const totalXp = sumXpEvents(events);
  const levelData = levelFromXp(totalXp);
  if (
    totalXp !== next.totalXp
    || levelData.level !== next.level
    || levelData.currentLevelXp !== next.xp
  ) {
    next = {
      ...next,
      totalXp,
      level: levelData.level,
      xp: levelData.currentLevelXp,
    };
  }

  let result = applyAchievements(next);
  const finalLevel = levelFromXp(result.totalXp || 0).level;
  if (finalLevel > oldLevel) {
    result = awardLevelCoins(result, oldLevel, finalLevel);
  }
  return result;
}

export function rootReducer(state: ExtendedAppData, action: Action): ExtendedAppData {
  if (action.type === 'REPLACE_FROM_CLOUD_STORAGE') {
    // "Bulutu bu cihaza indir" yolu: veri birebir buluttaki halidir. Burada
    // applyAchievements/synchronizeXPAndLevel'in XP listesi taraması ÇALIŞMAZ.
    // Defter kayıttan aynen korunur; yoksa V2 toplamı tek seferlik göç eder;
    // totalXp/level her hâlükârda defterden yeniden hesaplanır.
    if (localStorage.getItem('sinevia_zero_reset') === '1') return state;
    if (action.questData) {
      localStorage.setItem(QUEST_STORAGE_KEY, JSON.stringify(action.questData));
    }
    // Buluttan indirilen hesapta da eksik başarım/görev/kontrat ödülleri
    // idempotent şekilde tamamlanır; seviye kutlama kuyruğu oluşmaz.
    const reconciled = reconcileRewards(
      { ...defaultData(), ...action.data },
      action.questData ?? readValidQuestState(),
    );
    return {
      ...reconciled,
      pendingLevelUp: undefined,
      pendingLevelUpQueue: undefined,
    };
  }

  if (action.type === 'HYDRATE_FROM_IDB') {
    // IndexedDB'den gelen ana kütüphane verisini uygula. Mevcut state'teki kimlik/ayar
    // tercihleri koru (eğer IDB'de yoksa), achievements'ları yeniden uygula. Saf bir birleşim.
    const merged: ExtendedAppData = {
      ...defaultData(),
      ...(action.data as any),
      agentId: action.data.agentId || state.agentId,
      nickname: action.data.nickname || state.nickname,
      recoveryKey: action.data.recoveryKey || state.recoveryKey,
      theme: action.data.theme || state.theme,
    };
    // Defter korunur: hidrasyondaki kayıt + bu oturumdaki defter birleşir
    // ((source, sourceId) tekilleştirilir). Kayıtta defter yoksa V2 toplamı göç eder.
    const hydratedLedger = mergeXpLedgers(
      reconcileXpLedger(merged).xpEvents,
      normalizeXpEvents(state.xpEvents),
    );
    // Hidrasyon uzlaşması da seviye kutlaması üretmemeli (gerçek seviye atlama
    // sadece oyun içindedir): eksik başarım, görev ve kontrat ödülleri yazılır.
    const hydrated = reconcileRewards(
      { ...merged, xpEvents: hydratedLedger },
      action.quests ?? readValidQuestState(),
    );
    return applyNotificationPrefs({ ...hydrated, pendingLevelUp: undefined, pendingLevelUpQueue: undefined });
  }

  if (action.type === 'APPLY_HISTORY_ARCHIVE') {
    return applyAchievements({
      ...state,
      history: action.history,
      archivedStats: action.archivedStats,
      historyArchiveCutoff: action.cutoff,
      lastHistoryArchiveAt: action.lastArchivedAt,
    });
  }

  if (action.type === 'MARK_HISTORY_ARCHIVE_PROMPT') {
    return { ...state, lastHistoryArchiveAt: action.at };
  }

  if (action.type === 'RECOVER_IDENTITY') {
    return { ...state, agentId: action.agentId, recoveryKey: action.recoveryKey, nickname: action.nickname };
  }

  if (action.type === 'IMPORT_LEGACY_DATA') {
    const importedCount =
      action.payload.movies.length
      + action.payload.series.length
      + (action.payload.watchlistMovies?.length || 0)
      + (action.payload.watchlistSeries?.length || 0)
      + action.payload.history.length;
    if (importedCount === 0) return state;
    // Geçmiş izlemeler "önceden izlenen", izleme listesi kayıtları katalog ekleme
    // başarımlarını kazanabilir; günlük/haftalık görevler ise isPastWatch nedeniyle etkilenmez.
    return applyAchievements(applyLegacyImport(state, action.payload));
  }

  if (action.type === 'IMPORT_DATA') {
    const migrated = migrateLegacyPastCollection(action.data.movies, action.data.collections);
    const preservedIdentity = {
      agentId: state.agentId,
      nickname: state.nickname,
      recoveryKey: state.recoveryKey
    };
    return applyAchievements(
      reconcileXpLedger({
        ...defaultData(),
        ...action.data,
        ...preservedIdentity,
        collections: migrated.collections,
        movies: migrated.movies,
        achievements: createInitialAchievements(action.data.achievements),
      })
    );
  }
  if (action.type === 'FORCE_XP_SYNC') {
    // Bilinçli yeniden hesaplama: yalnız defterden türetilir. Başarım/görev
    // listeleri XP kaynağı DEĞİLDİR; defter yoksa V2 toplamı göç eder.
    return synchronizeXPAndLevel(state, false);
  }
  if (action.type === 'SYNC_ACHIEVEMENTS') {
    // Elle eşitleme de başarım + görev + kontrat mutabakatını çalıştırır.
    return reconcileRewards(state, readValidQuestState());
  }
  if (action.type === 'RECONCILE_REWARDS') {
    return reconcileRewards(state, action.quests ?? readValidQuestState());
  }
  if (action.type === 'CONSUME_NEXT_TOAST') {
    const queue = state.pendingToasts || [];
    if (queue.length === 0) return state;
    const currentToast = queue[0], remainingQueue = queue.slice(1);
    // Toplu açılmalarda tüm başarım XP'si unlock anında totalXp'ye HEPİSİ birden
    // yazılır. Barın 5 → 55 → 70 diye ADIM ADIM ilerlemesi için: henüz tüketilmemiş
    // kuyruk XP'si "açıklanmamış" sayılır → eski = toplam − kuyruk toplamı,
    // yeni = eski + bu toast'ın xp'si (tek toast'larda eski davranışla aynı).
    const totalXp = state.totalXp || 0;
    const queueTotal = queue.reduce((sum, t) => sum + (t.xp || 0), 0);
    const revealedBefore = Math.max(0, totalXp - queueTotal);
    const revealedAfter = revealedBefore + (currentToast.xp || 0);
    // Reveal sırasında seviye atlandıysa HER ara seviye kutlama kuyruğuna girer
    // (başarım XP reveal'ı ile seviye animasyonu arasında causal bağ).
    const oldLevel = levelFromXp(revealedBefore).level;
    const newLevel = levelFromXp(revealedAfter).level;
    const levelUps = applyLevelUps(state, oldLevel, newLevel);
    // Başarım coinleri + reveal sırasında atlanan seviyelerin coinleri adım adım
    // birikir; animasyon ancak son toast açıklandığında tetiklenir.
    const levelCoinTotal = pendingLevelCoinTotal(state, oldLevel, newLevel);
    const achievementCoin = TIER_COIN_REWARDS[currentToast.tier as keyof typeof TIER_COIN_REWARDS] || 0;
    const next = awardLevelCoins(state, oldLevel, newLevel);
    const pendingCoinGain = mergePendingCoinGain(
      state.pendingCoinGain,
      achievementCoin + levelCoinTotal,
      queue.length === 1 ? queue[0].name : `${queue.length} başarım ödülü`,
      remainingQueue.length === 0,
    );
    return {
      ...next,
      pendingToasts: remainingQueue,
      // Başarım toast'ları sıralı tüketilir (araya XP overlay'i girer); her adım
      // kendi XP reveal'ını gösterir. Görev/kontrat XP'si kuyruğa eklenir; burada
      // adımlamayı korumak için mevcut XP'ye doğrudan yazılır.
      pendingXpGain: {
        gained: currentToast.xp || 0,
        oldTotal: revealedBefore,
        newTotal: revealedAfter,
        source: 'achievement',
        label: currentToast.name,
      },
      pendingCoinGain,
      ...levelUps
    };
  }
  if (action.type === 'CLEAR_LEVELUP') return { ...state, pendingLevelUp: undefined };
  // Modal dismiss edilince sıradaki seviye kutlaması açılır (tetik CLEAR ile zaten temizlendi).
  if (action.type === 'PROMOTE_LEVEL_UP') {
    if (state.pendingLevelUp || !state.pendingLevelUpQueue?.length) return state;
    const [nextLevel, ...rest] = state.pendingLevelUpQueue;
    return { ...state, pendingLevelUp: { newLevel: nextLevel }, pendingLevelUpQueue: rest.length ? rest : undefined };
  }
  // Boot/hidrasyon tarafında bekleyen seviye kuyruğunu temizler.
  if (action.type === 'CLEAR_LEVEL_UP_QUEUE') {
    if (!state.pendingLevelUpQueue?.length) return state;
    return { ...state, pendingLevelUpQueue: undefined };
  }
  if (action.type === 'CLEAR_XP_GAIN') {
    const queue = state.pendingXpGainQueue || [];
    if (queue.length === 0) return { ...state, pendingXpGain: undefined, pendingXpGainQueue: undefined };
    const [nextXp, ...rest] = queue;
    return {
      ...state,
      pendingXpGain: nextXp,
      pendingXpGainQueue: rest.length ? rest : undefined,
    };
  }
  if (action.type === 'CLEAR_COIN_GAIN') return { ...state, pendingCoinGain: undefined };
  if (action.type === 'TOGGLE_LOCKED_NAMES') return { ...state, showLockedNames: !state.showLockedNames };
  if (action.type === 'TOGGLE_BADGE_DETAILS') return { ...state, showBadgeDetails: !state.showBadgeDetails };
  if (action.type === 'TOGGLE_REDUCED_MOTION') return { ...state, reducedMotion: !state.reducedMotion };
  if (action.type === 'TOGGLE_FAST_CELEBRATIONS') return { ...state, fastCelebrations: !state.fastCelebrations };
  if (action.type === 'SET_ACHIEVEMENT_PROGRESS') return { ...state, achievements: action.progress };
  if (action.type === 'UPDATE_AI_HISTORY') return { ...state, aiChatHistory: action.messages };
  if (action.type === 'UPDATE_ALT_TEMPLATE') return { ...state, altWatchTemplate: action.template };
  if (action.type === 'SET_THEME') return { ...state, theme: action.theme };
  if (action.type === 'TOGGLE_NOTIFICATIONS') return { ...state, notificationsEnabled: action.enabled };
  if (action.type === 'TOGGLE_SHARE_WATCHED') return { ...state, shareWatchedInFeed: action.enabled };
  if (action.type === 'TOGGLE_SHARE_PAST_WATCHED') return { ...state, sharePastWatchedInFeed: action.enabled };
  if (action.type === 'TOGGLE_SPECIFIC_NOTIFICATION') return { ...state, [action.key]: action.enabled };
  if (action.type === 'SET_NICKNAME') return { ...state, nickname: action.nickname };
  if (action.type === 'SET_SHOWCASE') return { ...state, showcase: action.showcase.slice(0, showcaseLimit(state.perks)) };
  if (action.type === 'SET_EXTERNAL_ACTIONS') return { ...state, externalActions: action.actions };

  if (action.type === 'GRANT_COINS') {
    const next = grantCoinsToData(state, action.amount, action.kind, action.label, action.refId, action.itemId);
    if (action.amount > 0) {
      const hasToasts = (next.pendingToasts?.length ?? 0) > 0;
      next.pendingCoinGain = mergePendingCoinGain(
        next.pendingCoinGain,
        action.amount,
        action.label,
        !hasToasts,
      );
    }
    return next;
  }
  if (action.type === 'GRANT_CONTRACT_REWARD') {
    // Coin ve XP idempotency'si AYRI değerlendirilir: coin kaydı olup XP'si
    // eksik kalmış bir kontratın XP'si yine de deftere eklenir; tamamen
    // yazılmış kontrat ise hiçbir şeyi değiştirmez.
    const reconciledBase = reconcileXpLedger(state);
    const sourceId = action.sourceId || (action.refId.startsWith('contract:') ? action.refId : `contract:${action.refId}`);
    const baseEvents = reconciledBase.xpEvents || normalizeXpEvents(state.xpEvents);
    const hadCoin = hasCoinTx(state.coinLedger, action.refId);
    const hadXp = hasXpEvent(baseEvents, 'contract', sourceId);
    if (hadCoin && hadXp) return state;
    const oldTotalXp = sumXpEvents(baseEvents);
    const oldLevel = levelFromXp(oldTotalXp).level;
    let next = reconciledBase;
    if (!hadCoin) {
      next = appendCoinTx(next, {
        id: action.refId,
        refId: action.refId,
        amount: action.coins,
        kind: 'contract',
        label: action.label,
        createdAt: new Date().toISOString(),
      });
    }
    // Kontrat XP'si deftere yazılır: (contract, contract:<instanceId>).
    // Çarpanlı kazançlarda base ve multiplier AYRI saklanır; amount nihaîdir.
    const base = Number.isFinite(Number(action.base)) ? Number(action.base) : action.xp;
    const multiplier = Number.isFinite(Number(action.multiplier))
      ? Number(action.multiplier)
      : (base !== 0 ? action.xp / base : 1);
    const appended = appendXpEvent(next.xpEvents, makeXpEvent({
      source: 'contract',
      sourceId,
      label: action.label,
      base,
      multiplier,
      meta: { refId: action.refId },
    }));
    next = { ...next, xpEvents: appended.events };
    const levelData = levelFromXp(sumXpEvents(appended.events));
    next = {
      ...next,
      totalXp: sumXpEvents(appended.events),
      xp: levelData.currentLevelXp,
      level: levelData.level,
      marketStats: {
        ...(next.marketStats || { purchases: 0, coinsSpent: 0, contractsCompleted: 0, contractsFailed: 0, weeklyContractsFailed: 0, contractsCancelled: 0 }),
        // Yeni conttract (coin + XP birlikte ilk kez) sayılır; yalnız eksik
        // parçayı onaran çağrı sayacı ikinci kez artırmaz.
        contractsCompleted: (next.marketStats?.contractsCompleted || 0) + ((!hadCoin && !hadXp) ? 1 : 0),
      },
    };
    // Başarımlar kontrat XP'siyle tetiklenebilir; seviye kutlaması ve seviye
    // coinleri başarım reveal'ına bırakılmadan burada açıkça hesaplanır.
    next = applyAchievements(next);
    const finalLevel = levelFromXp(next.totalXp).level;
    const levelCoinTotal = pendingLevelCoinTotal(next, oldLevel, finalLevel);
    const withLevels = awardLevelCoins(next, oldLevel, finalLevel);
    const hasToasts = (withLevels.pendingToasts?.length ?? 0) > 0;
    // Sadece bu çağrıda gerçekten eklenen coin animasyona girer.
    const contractCoinTotal = !hadCoin ? Math.max(0, action.coins || 0) : 0;
    const totalCoinGain = contractCoinTotal + levelCoinTotal;
    const pendingCoinGain = (totalCoinGain > 0 || state.pendingCoinGain)
      ? mergePendingCoinGain(
          state.pendingCoinGain,
          totalCoinGain,
          contractCoinTotal > 0 ? action.label : 'Seviye ödülleri',
          !hasToasts,
        )
      : undefined;
    const levelUps = applyLevelUps(withLevels, oldLevel, finalLevel);
    const gained = appended.added ? Math.round(base * multiplier) : 0;
    const pendingXp = gained > 0
      ? mergePendingXpGain(state, {
          gained,
          oldTotal: oldTotalXp,
          newTotal: oldTotalXp + gained,
          source: 'contract',
          label: action.label,
        })
      : {};
    return {
      ...withLevels,
      ...levelUps,
      ...pendingXp,
      pendingCoinGain,
    };
  }
  if (action.type === 'RECORD_MARKET_OUTCOME') {
    if (state.coinLedger?.some((tx) => tx.refId === action.refId)) return state;
    const stats = state.marketStats || { purchases: 0, coinsSpent: 0, contractsCompleted: 0, contractsFailed: 0, weeklyContractsFailed: 0, contractsCancelled: 0 };
    const penalty = Math.min(Math.max(0, Math.round(action.penalty)), coinBalance(state));
    let next = state;
    if (penalty > 0) {
      next = appendCoinTx(state, {
        id: action.refId,
        refId: action.refId,
        amount: -penalty,
        kind: 'penalty',
        label: action.label,
        createdAt: new Date().toISOString(),
      });
    }
    next = {
      ...next,
      marketStats: {
        ...stats,
        contractsFailed: stats.contractsFailed + 1,
        weeklyContractsFailed: stats.weeklyContractsFailed + (action.weekly ? 1 : 0),
        contractsCancelled: stats.contractsCancelled + (action.outcome === 'cancelled' ? 1 : 0),
      },
    };
    return applyAchievements(next);
  }
  if (action.type === 'GRANT_ITEM') {
    return addInventoryItem(state, action.itemId, 1);
  }
  if (action.type === 'PURCHASE_ITEM') {
    const def = getMarketItem(action.itemId);
    const currentWeek = weekKey();
    const purchaseCountThisWeek = (state.coinLedger || []).filter(
      (tx) =>
        tx.kind === 'purchase' &&
        tx.itemId === action.itemId &&
        weekKey(tx.createdAt) === currentWeek,
    ).length;
    // Bir kez alınan ürünler (kozmetik, koleksiyon, kalıcı gelişim) tekrar alınamaz.
    if (isPermanentItem(action.kind as MarketItemKind) && inventoryQuantity(state, action.itemId) > 0) {
      return state;
    }
    // Görevler haftada yalnızca bir kez satın alınabilir.
    if (action.kind === 'contract' && purchaseCountThisWeek > 0) return state;
    // Tüketilebilir ürünlerin haftalık alım sınırı vardır.
    if (def?.weeklyLimit && purchaseCountThisWeek >= def.weeklyLimit) return state;
    // İkinci vitrin yuvası ilk yuvadan sonra açılabilir.
    if (def?.perk === 'showcase_slot_2' && !(state.perks || []).includes('showcase_slot_1')) {
      return state;
    }
    const basePrice = Math.max(0, Math.round(action.price));
    const finalPrice = action.coupon ? Math.round(basePrice * 0.8) : basePrice;
    if (coinBalance(state) < finalPrice) return state;
    const refId = `buy:${action.itemId}:${Date.now()}:${uid()}`;
    let next = appendCoinTx(state, {
      id: refId,
      refId,
      amount: -finalPrice,
      kind: 'purchase',
      label: action.name,
      itemId: action.itemId,
      createdAt: new Date().toISOString(),
    });
    next = addInventoryItem(next, action.itemId, 1);
    if (def?.perk) {
      next = {
        ...next,
        perks: (next.perks || []).includes(def.perk)
          ? next.perks
          : [...(next.perks || []), def.perk],
      };
    }
    if (action.coupon) next = consumeEffectCharge(next, 'util_market_coupon');
    next = {
      ...next,
      marketStats: {
        ...(next.marketStats || { purchases: 0, coinsSpent: 0, contractsCompleted: 0, contractsFailed: 0, weeklyContractsFailed: 0, contractsCancelled: 0 }),
        purchases: (next.marketStats?.purchases || 0) + 1,
        coinsSpent: (next.marketStats?.coinsSpent || 0) + finalPrice,
      },
    };
    return applyAchievements(next);
  }
  if (action.type === 'EQUIP_ITEM') {
    if (action.itemId && inventoryQuantity(state, action.itemId) <= 0) return state;
    if (action.slot === 'badgeId2' && !(state.perks || []).includes('badge_slot')) return state;
    return { ...state, equipped: { ...(state.equipped || {}), [action.slot]: action.itemId } };
  }
  if (action.type === 'CONSUME_EFFECT') {
    return consumeEffectCharge(state, action.itemId);
  }
  if (action.type === 'USE_ITEM') {
    if (inventoryQuantity(state, action.itemId) <= 0) return state;
    let next = removeInventoryItem(state, action.itemId, 1);
    if (action.effect === 'contract_reroll') {
      next = { ...next, marketRerollNonce: (next.marketRerollNonce || 0) + 1 };
    } else if (action.effect === 'single_reroll') {
      next = { ...next, marketDailyNonce: (next.marketDailyNonce || 0) + 1 };
    } else if (action.effect === 'selective_reroll') {
      next = { ...next, marketWeeklyNonce: (next.marketWeeklyNonce || 0) + 1 };
    } else if (
      action.effect === 'streak_shield' ||
      action.effect === 'double_reward' ||
      action.effect === 'market_coupon' ||
      action.effect === 'penalty_waiver' ||
      action.effect === 'xp_boost' ||
      action.effect === 'contract_insurance'
    ) {
      next = addEffectCharge(next, action.itemId);
    } else if (action.effect === 'streak_freeze') {
      next = addEffectCharge(next, action.itemId);
      const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
      next = {
        ...next,
        activeEffects: (next.activeEffects || []).map((effect) =>
          effect.itemId === action.itemId ? { ...effect, expiresAt } : effect,
        ),
      };
    }
    return next;
  }
  if (action.type === 'PIN_CONTRACT') {
    return { ...state, pinnedContract: { week: action.week, contractId: action.contractId } };
  }
  if (action.type === 'SET_SERIES_RUNTIME') {
    const runtimeState = {
      ...state,
      series: state.series.map((series) => {
        if (series.id !== action.seriesId) return series;
        return {
          ...series,
          episodeRuntime: action.episodeRuntime || series.episodeRuntime,
          episodes: series.episodes.map((episode) => {
            const key = `${episode.season}:${episode.episode}`;
            const runtime = action.runtimes?.[key];
            return runtime ? { ...episode, runtime } : episode;
          }),
        };
      }),
    };
    return applyAchievements(runtimeState);
  }
  if (action.type === 'MARK_MARKET_INTRO_SEEN') return { ...state, marketIntroSeen: true };
  if (action.type === 'REROLL_MARKET') return { ...state, marketRerollNonce: (state.marketRerollNonce || 0) + 1 };

  let nextState = { ...state };
  // UPDATE_HISTORY_RATING / APPLY_CALIBRATION_SUGGESTION: puan değişiminde
  // puan-bağılı başarımların yeni kilitleri açılamaz (tail'de bu flag okunur).
  let skipRatingUnlocks = false;
  // Toplu bölüm işaretleme ödülsüzdür: başarım/XP/Coin tetiklenmemeli.
  let skipAchievements = false;
  switch (action.type) {
    case 'GRANT_XP': {
      // Tek XP yolu: deftere idempotent kayıt. Aynı (source, sourceId) ikinci
      // kez gelirse toplam ARTMAZ, kutlama da tekrar üretilmez.
      const events = normalizeXpEvents(state.xpEvents);
      const source: XpEventSource = action.source || 'system';
      const sourceId = action.sourceId || `system:${uid()}`;
      if (hasXpEvent(events, source, sourceId)) return state;
      const base = Number.isFinite(Number(action.base)) ? Number(action.base) : action.xp;
      const multiplier = Number.isFinite(Number(action.multiplier))
        ? Number(action.multiplier)
        : (base !== 0 ? action.xp / base : 1);
      const appended = appendXpEvent(events, makeXpEvent({
        source,
        sourceId,
        label: action.label || 'XP kazancı',
        base,
        multiplier,
      }));
      const oldTotal = sumXpEvents(events);
      const newTotal = oldTotal + (appended.events[appended.events.length - 1]?.amount || 0);
      const levelData = levelFromXp(newTotal);
      const oldLevel = levelFromXp(oldTotal).level;
      // Çoklu seviye atlamasında HER ara seviye ayrı kutlama kuyruğuna girer.
      const withLedger = { ...state, xpEvents: appended.events, totalXp: newTotal, xp: levelData.currentLevelXp, level: levelData.level };
      const levelUps = applyLevelUps(state, oldLevel, levelData.level);
      const levelCoinTotal = pendingLevelCoinTotal(state, oldLevel, levelData.level);
      const withLevels = awardLevelCoins(withLedger, oldLevel, levelData.level);
      const pendingCoinGain = (levelCoinTotal > 0 || state.pendingCoinGain)
        ? mergePendingCoinGain(state.pendingCoinGain, levelCoinTotal, 'Seviye ödülleri', !(withLevels.pendingToasts?.length))
        : undefined;
      return {
        ...withLevels,
        ...mergePendingXpGain(state, {
          gained: newTotal - oldTotal,
          oldTotal,
          newTotal,
          source,
          label: action.label || XP_SOURCE_LABELS[source],
        }),
        pendingCoinGain,
        ...levelUps,
      };
    }
    case 'ABANDON_MEDIA': {
      const nowIso = action.abandonedAt || new Date().toISOString();
      if (action.mediaType === 'movie') {
        nextState.movies = state.movies.map((m) => {
          if (m.id !== action.id) return m;
          let progress = action.progress;
          if (!progress) {
            // Otomatik ilerleme: aktif sayaç çalıştıysa geçen dakika, yoksa 0.
            let elapsed = 0;
            if (m.startedAt) {
              const t = new Date(m.startedAt).getTime();
              if (!isNaN(t)) elapsed = Math.max(0, Math.round((Date.now() - t) / 60000));
            }
            const runtime = m.runtime || 0;
            progress = { unit: 'minute', value: runtime > 0 ? Math.min(elapsed, runtime) : elapsed };
          }
          return { ...m, abandoned: true, abandonedAt: nowIso, abandonedProgress: progress, autopsyReasons: action.reasons, autopsyNote: action.note, startedAt: null };
        });
      } else {
        nextState.series = state.series.map((s) => (s.id === action.id
          ? { ...s, abandoned: true, abandonedAt: nowIso, abandonedProgress: action.progress, autopsyReasons: action.reasons, autopsyNote: action.note }
          : s));
      }
      // Mezarlığa ekleme artık XP kazandırmıyor.
      break;
    }
    case 'REVIVE_MEDIA': {
      const revivedAt = new Date().toISOString();
      const revive = <T extends Movie | Series>(item: T): T => {
        const hasAutopsy = Boolean(
          item.abandoned || item.abandonedAt || item.abandonedProgress || item.autopsyReasons || item.autopsyNote,
        );
        const { abandoned: _a, abandonedAt, abandonedProgress, autopsyReasons, autopsyNote, ...rest } = item;
        if (!hasAutopsy) return item;
        // D1: aktif alanlar temizlenir, otopsi izi lastRevivedAutopsy'de korunur.
        return {
          ...rest,
          lastRevivedAutopsy: {
            ...(autopsyReasons ? { reasons: autopsyReasons } : {}),
            ...(autopsyNote ? { note: autopsyNote } : {}),
            ...(abandonedProgress ? { progress: abandonedProgress } : {}),
            ...(abandonedAt ? { abandonedAt } : {}),
            revivedAt,
          },
        } as T;
      };
      if (action.mediaType === 'movie') {
        nextState.movies = state.movies.map((m) => (m.id === action.id ? revive(m) : m));
      } else {
        nextState.series = state.series.map((s) => (s.id === action.id ? revive(s) : s));
      }
      break;
    }
    case 'RESOLVE_DUEL': {
      const mediaType = action.mediaType || 'movie';
      const list = mediaType === 'series' ? state.series : state.movies;
      const winner = list.find((m) => m.id === action.winnerId);
      const loser = list.find((m) => m.id === action.loserId);
      if (!winner || !loser) break;
      const wOld =
        winner.calibratedScore ??
        (mediaType === 'series'
          ? effectiveSeriesRating(winner as Series)
          : (winner as Movie).rating) ??
        5;
      const lOld =
        loser.calibratedScore ??
        (mediaType === 'series'
          ? effectiveSeriesRating(loser as Series)
          : (loser as Movie).rating) ??
        5;
      const { winnerNew, loserNew } = calculateEloDelta(wOld, lOld);

      if (mediaType === 'series') {
        nextState.series = state.series.map((s) => {
          if (s.id === winner.id) {
            return {
              ...s,
              calibratedScore: winnerNew,
              duelCount: (s.duelCount || 0) + 1,
              duelWins: (s.duelWins || 0) + 1,
              duelOpponents: [...(s.duelOpponents || []), loser.id].slice(-200),
            };
          }
          if (s.id === loser.id) {
            return {
              ...s,
              calibratedScore: loserNew,
              duelCount: (s.duelCount || 0) + 1,
              duelLosses: (s.duelLosses || 0) + 1,
              duelOpponents: [...(s.duelOpponents || []), winner.id].slice(-200),
            };
          }
          return s;
        });
      } else {
        nextState.movies = state.movies.map((m) => {
          if (m.id === winner.id) {
            return {
              ...m,
              calibratedScore: winnerNew,
              duelCount: (m.duelCount || 0) + 1,
              duelWins: (m.duelWins || 0) + 1,
              duelOpponents: [...(m.duelOpponents || []), loser.id].slice(-200),
            };
          }
          if (m.id === loser.id) {
            return {
              ...m,
              calibratedScore: loserNew,
              duelCount: (m.duelCount || 0) + 1,
              duelLosses: (m.duelLosses || 0) + 1,
              duelOpponents: [...(m.duelOpponents || []), winner.id].slice(-200),
            };
          }
          return m;
        });
      }

      // Kalıcı eşleşme kaydı: bu çift tekrar gelmez.
      const seenPairs = new Set(state.duelSeenPairs || []);
      seenPairs.add(duelPairKey(mediaType, winner.id, loser.id));
      nextState.duelSeenPairs = Array.from(seenPairs);

      nextState.totalDuelsCompleted = (state.totalDuelsCompleted || 0) + 1;
      // GİZLİ BAŞARIM "Taht Deviren": orijinal puanı düşük olan kazandıysa sayaç +1
      const wRating = mediaType === 'series' ? effectiveSeriesRating(winner as Series) : (winner as Movie).rating;
      const lRating = mediaType === 'series' ? effectiveSeriesRating(loser as Series) : (loser as Movie).rating;
      if (wRating != null && lRating != null && wRating < lRating) {
        nextState.giantSlayerWins = (state.giantSlayerWins || 0) + 1;
      }
      break;
    }
    case 'RESOLVE_DUEL_TIE': {
      const mediaType = action.mediaType || 'movie';
      const list = mediaType === 'series' ? state.series : state.movies;
      const first = list.find((m) => m.id === action.firstId);
      const second = list.find((m) => m.id === action.secondId);
      if (!first || !second || first.id === second.id) break;
      const firstOld =
        first.calibratedScore ??
        (mediaType === 'series'
          ? effectiveSeriesRating(first as Series)
          : (first as Movie).rating) ??
        5;
      const secondOld =
        second.calibratedScore ??
        (mediaType === 'series'
          ? effectiveSeriesRating(second as Series)
          : (second as Movie).rating) ??
        5;
      const { aNew, bNew } = calculateEloTie(firstOld, secondOld);

      if (mediaType === 'series') {
        nextState.series = state.series.map((s) => {
          if (s.id === first.id) {
            return {
              ...s,
              calibratedScore: aNew,
              duelCount: (s.duelCount || 0) + 1,
              duelWins: (s.duelWins || 0) + 1,
              duelOpponents: [...(s.duelOpponents || []), second.id].slice(-200),
            };
          }
          if (s.id === second.id) {
            return {
              ...s,
              calibratedScore: bNew,
              duelCount: (s.duelCount || 0) + 1,
              duelWins: (s.duelWins || 0) + 1,
              duelOpponents: [...(s.duelOpponents || []), first.id].slice(-200),
            };
          }
          return s;
        });
      } else {
        nextState.movies = state.movies.map((m) => {
          if (m.id === first.id) {
            return {
              ...m,
              calibratedScore: aNew,
              duelCount: (m.duelCount || 0) + 1,
              duelWins: (m.duelWins || 0) + 1,
              duelOpponents: [...(m.duelOpponents || []), second.id].slice(-200),
            };
          }
          if (m.id === second.id) {
            return {
              ...m,
              calibratedScore: bNew,
              duelCount: (m.duelCount || 0) + 1,
              duelWins: (m.duelWins || 0) + 1,
              duelOpponents: [...(m.duelOpponents || []), first.id].slice(-200),
            };
          }
          return m;
        });
      }

      const seenPairs = new Set(state.duelSeenPairs || []);
      seenPairs.add(duelPairKey(mediaType, first.id, second.id));
      nextState.duelSeenPairs = Array.from(seenPairs);

      nextState.totalDuelsCompleted = (state.totalDuelsCompleted || 0) + 1;
      break;
    }
    case 'SKIP_DUEL': {
      // Atlama skor/duelCount/tur sayısını değiştirmez; yalnızca çifti
      // kalıcı olarak engeller (duelSeenPairs).
      const seenPairs = new Set(state.duelSeenPairs || []);
      seenPairs.add(duelPairKey(action.mediaType, action.aId, action.bId));
      nextState.duelSeenPairs = Array.from(seenPairs);
      break;
    }
    case 'SET_DUEL_ROUNDS': {
      nextState.duelRounds = action.rounds;
      break;
    }
    case 'APPLY_CALIBRATION_SUGGESTION': {
      skipRatingUnlocks = true; // kalibre önerisiyle puan değişir → puan-bağılı kilit açılamaz
      nextState.movies = state.movies.map((m) =>
        m.id === action.id && m.rating != null
          ? {
              ...m,
              rating: action.newRating,
              calibratedScore: action.newRating,
              // Bu sayaç yalnızca "Puan Düellosu Ustası" başarımını besler.
              // Puan-bağımlı diğer başarımlar skipRatingUnlocks ile korunur;
              // görevler/pazar görevleri history yazılmadığı için tetiklenmez.
              calibrationChanges:
                action.newRating === m.rating ? (m.calibrationChanges || 0) : (m.calibrationChanges || 0) + 1,
            }
          : m
      );
      break;
    }
    case 'MERGE_SHARED_LIST':
      nextState.genres = addNewGenres(state.genres, action.genres);
      nextState.collections = [...state.collections, ...action.collections];
      nextState.movies = [...state.movies, ...action.movies];
      nextState.series = [...state.series, ...action.series]; break;
    case 'ADD_MOVIE': {
      const resolved = resolveTMDBGenres(action.movie.genres, state.genres);
      action.movie.genres = resolved; nextState.genres = addNewGenres(state.genres, resolved); nextState.movies = [...state.movies, action.movie]; break;
    }
    case 'DELETE_MOVIE':
      nextState.movies = state.movies.filter((m) => m.id !== action.id);
      nextState.weeklyPlan = (state.weeklyPlan || []).filter((p) => p.movieId !== action.id);
      // Merge V2: silinen film, diğer cihazın eski kopyasından geri gelmesin.
      nextState.deletedItems = createTombstone(state.deletedItems, 'movie', action.id);
      break;
    case 'START_WATCHING_MOVIE': nextState.movies = state.movies.map((m) => (m.id === action.id ? { ...m, startedAt: action.startedAt } : m)); break;
    case 'CANCEL_WATCHING_MOVIE': nextState.movies = state.movies.map((m) => (m.id === action.id ? { ...m, startedAt: null } : m)); break;
    case 'START_REWATCH_MOVIE': nextState.movies = state.movies.map((m) => (m.id === action.id ? { ...m, rewatchStartedAt: action.startedAt } : m)); break;
    case 'CANCEL_REWATCH_MOVIE': nextState.movies = state.movies.map((m) => (m.id === action.id ? { ...m, rewatchStartedAt: null } : m)); break;
    case 'WATCH_MOVIE':
      nextState.movies = state.movies.map((m) => {
        if (m.id !== action.id) return m;
        const isRewatch = Boolean(action.isRewatch);
        return {
          ...m, watched: true, inPastQueue: false, isPastWatch: Boolean(action.isPastWatch), rating: action.rating,
          calibratedScore: syncCalibratedRating(m.rating, m.calibratedScore, m.duelCount || 0, action.rating),
          detailedRating: action.detailedRating, reviewTags: action.reviewTags, note: action.note,
          watchedAt: action.watchedAt, actualRuntime: action.actualRuntime,
          startedAt: null,
          rewatchStartedAt: null,
          ...(isRewatch ? { rewatchCount: (m.rewatchCount || 0) + 1 } : {}),
          ...(m.rating === null ? { originalRating: action.rating } : {}),
          // İlk izleme kimliği filmde saklanır; orijinal geçmiş arşivlense bile
          // sonraki tekrar izlemeler bu kayda bağlanabilir.
          ...(!isRewatch && !m.watched && !m.firstHistoryId ? { firstHistoryId: action.historyItem.id } : {}),
          ...(isRewatch && !m.firstHistoryId && action.historyItem.rewatchOfId
            ? { firstHistoryId: action.historyItem.rewatchOfId }
            : {}),
        };
      });
      nextState.history = [action.historyItem, ...state.history];
      if (!action.isPastWatch) {
        const wasNewDay = state.dailyStreakDate !== todayStr();
        const streakUpdate = applyStreakForWatch(state);
        nextState.dailyStreak = streakUpdate.dailyStreak;
        if (streakUpdate.activeEffects) nextState.activeEffects = streakUpdate.activeEffects;
        nextState.dailyStreakDate = todayStr();
        nextState.lastWatchDate = todayStr();
        nextState = withWatchEconomyRewards(nextState, wasNewDay);
      }
      break;
    case 'UNWATCH_MOVIE': {
      nextState.movies = state.movies.map((m) => (m.id === action.id ? { ...m, watched: false, isPastWatch: false, rating: null, detailedRating: undefined, reviewTags: undefined, note: '', watchedAt: null, startedAt: null, actualRuntime: null } : m));
      const removedHistory = state.history.filter((h) => h.itemId === action.id || h.id === action.id);
      nextState.history = state.history.filter((h) => h.itemId !== action.id && h.id !== action.id);
      // Merge V2: izleme kayıtları silindi → diğer cihazdan geri gelmesin.
      let tombstones = state.deletedItems;
      for (const entry of removedHistory) tombstones = createTombstone(tombstones, 'history', entry.id);
      nextState.deletedItems = tombstones;
      break;
    }
    case 'UPDATE_HISTORY_RATING': {
      skipRatingUnlocks = true; // puan düzenleme → puan-bağılı yeni kilit açılamaz
      const hItem = state.history.find((h) => h.id === action.historyId); if (!hItem) break;
      const updatedIsPast = action.isPastWatch !== undefined ? action.isPastWatch : hItem.isPastWatch;
      // İlk kez puanlama (null → sayı) de bir değişimdir; timestamp yazılmalı.
      const ratingChanged = hItem.rating !== action.rating;
      const noteChanged = (hItem.note ?? '') !== (action.note ?? '');
      const changedAt = new Date().toISOString();
      nextState.history = state.history.map((h) => (h.id === action.historyId ? { ...h, rating: action.rating, detailedRating: action.detailedRating, reviewTags: action.reviewTags, note: action.note, isPastWatch: (h.kind === 'movie' || h.type === 'movie') ? Boolean(updatedIsPast) : h.isPastWatch, ...(ratingChanged ? { previousRating: hItem.rating ?? undefined, ratingChangedAt: changedAt } : {}), ...(ratingChanged && hItem.rating == null ? { originalRating: action.rating } : {}), ...(noteChanged ? { noteChangedAt: changedAt } : {}), ...(ratingChanged || noteChanged ? { editedAt: changedAt } : {}) } : h));
      const targetId = hItem.itemId || hItem.id;
      if (hItem.kind === 'movie' || hItem.type === 'movie') {
        nextState.movies = state.movies.map((m) => (m.id === targetId ? { ...m, rating: action.rating, calibratedScore: syncCalibratedRating(m.rating, m.calibratedScore, m.duelCount || 0, action.rating), detailedRating: action.detailedRating, reviewTags: action.reviewTags, note: action.note, isPastWatch: Boolean(updatedIsPast), ...(ratingChanged && m.rating == null ? { originalRating: action.rating } : {}) } : m));
      } else if (hItem.bulkRating) {
        nextState.series = state.series.map((s) => {
          if (s.id !== targetId && s.id !== hItem.seriesId) return s;
          if (hItem.ratingScope === 'season' && hItem.season !== undefined) {
            const sr = (s.seasonRatings || {})[hItem.season];
            return {
              ...s,
              seasonRatings: {
                ...(s.seasonRatings || {}),
                [hItem.season]: {
                  rating: action.rating,
                  ...(ratingChanged && sr?.rating == null ? { originalRating: action.rating } : {}),
                  note: action.note,
                  ratedAt: hItem.watchedAt,
                  detailedRating: action.detailedRating,
                  reviewTags: action.reviewTags,
                },
              },
            };
          }
          return {
            ...s,
            ...(ratingChanged && s.overallRating == null ? { originalOverallRating: action.rating } : {}),
            overallRating: action.rating,
            overallNote: action.note,
            overallRatedAt: hItem.watchedAt,
            overallDetailedRating: action.detailedRating,
            overallReviewTags: action.reviewTags,
          };
        });
      } else {
        nextState.series = state.series.map((s) => ({ ...s, episodes: s.episodes.map((e) => (e.id === targetId ? { ...e, rating: action.rating, detailedRating: action.detailedRating, reviewTags: action.reviewTags, note: action.note } : e)) }));
      }
      break;
    }
    case 'ADD_SERIES': {
      const resolved = resolveTMDBGenres(action.series.genres, state.genres);
      action.series.genres = resolved; nextState.genres = addNewGenres(state.genres, resolved); nextState.series = [...state.series, action.series]; break;
    }
    case 'DELETE_SERIES': nextState.series = state.series.filter((s) => s.id !== action.id); nextState.deletedItems = createTombstone(state.deletedItems, 'series', action.id); break;
    case 'COMPLETE_SERIES':
      nextState.series = state.series.map((s) => {
        if (s.id !== action.id) return s;
        const wasPast = Boolean(s.isPastWatch || s.inPastQueue);
        return {
          ...s,
          inPastQueue: false,
          pastCompleted: true,
          ...(wasPast ? { isPastWatch: true } : {}),
        };
      });
      break;
    case 'ADD_EPISODES': nextState.series = state.series.map((s) => (s.id === action.seriesId ? { ...s, episodes: [...s.episodes, ...action.episodes] } : s)); break;
    case 'RESTORE_EPISODES': nextState.series = state.series.map((s) => {
      if (s.id !== action.seriesId) return s;
      const existing = new Set(s.episodes.map((e) => `${e.season}:${e.episode}`));
      const toRestore = action.episodes.filter((e) => !existing.has(`${e.season}:${e.episode}`));
      if (toRestore.length === 0) return s;
      const restoredKeys = new Set(toRestore.map((e) => `${e.season}:${e.episode}`));
      return {
        ...s,
        episodes: [...s.episodes, ...toRestore].sort((a, b) => a.season - b.season || a.episode - b.episode),
        deletedEpisodes: (s.deletedEpisodes || []).filter((e) => !restoredKeys.has(`${e.season}:${e.episode}`)),
      };
    }); break;
    case 'WATCH_EPISODE':
      nextState.series = state.series.map((s) => (s.id === action.seriesId ? { ...s, episodes: s.episodes.map((e) => (e.id === action.episodeId ? { ...e, watched: true, rating: action.rating, detailedRating: action.detailedRating, reviewTags: action.reviewTags, note: action.note, watchedAt: action.watchedAt } : e)) } : s));
      nextState.history = [action.historyItem, ...state.history]; {
        const wasNewDay = state.dailyStreakDate !== todayStr();
        const streakUpdate = applyStreakForWatch(state);
        nextState.dailyStreak = streakUpdate.dailyStreak;
        if (streakUpdate.activeEffects) nextState.activeEffects = streakUpdate.activeEffects;
        nextState.dailyStreakDate = todayStr();
        nextState.lastWatchDate = todayStr();
        nextState = withWatchEconomyRewards(nextState, wasNewDay);
      } break;
    case 'UNWATCH_EPISODE':
      nextState.series = state.series.map((s) => (s.id === action.seriesId ? { ...s, episodes: s.episodes.map((e) => (e.id === action.episodeId ? { ...e, watched: false, rating: null, detailedRating: undefined, reviewTags: undefined, note: '', watchedAt: null } : e)) } : s));
      nextState.history = state.history.filter((h) => h.itemId !== action.episodeId && h.id !== action.episodeId); break;
    case 'DELETE_EPISODE': {
      const cutoff = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
      nextState.series = state.series.map((s) => {
        if (s.id !== action.seriesId) return s;
        const removed = s.episodes.find((e) => e.id === action.episodeId);
        if (!removed) return s;
        const removedWithDeletedAt = { ...removed, deletedAt: new Date().toISOString() };
        return {
          ...s,
          episodes: s.episodes.filter((e) => e.id !== action.episodeId),
          deletedEpisodes: [
            ...(s.deletedEpisodes || [])
              .filter((e) => !(e.season === removed.season && e.episode === removed.episode))
              .filter((e) => !e.deletedAt || e.deletedAt > cutoff),
            removedWithDeletedAt,
          ],
        };
      });
      break;
    }
    case 'SET_SERIES_PAST_QUEUE': nextState.series = state.series.map((s) => (s.id === action.id ? { ...s, inPastQueue: action.inPastQueue } : s)); break;
    /**
     * RATE_SERIES_BULK: dizi toplu puanlama.
     * Seçili dizinin tüm bölümlerine (veya belirli bir季ona) tek puan atar;
     * historyItems ile ayrıntılı kayıt üretir; ağ akışına network_logs üzerinden yansır.
     * JSDoc: bu reducer case'i 위해 AppContext'te dokumented.
     */
    case 'RATE_SERIES_BULK': {
      const targetSeries = state.series.find((s) => s.id === action.seriesId);
      if (!targetSeries) break;
      const existingSeasonRatings = targetSeries.seasonRatings || {};
      const hasSeasonRating = Object.keys(existingSeasonRatings).length > 0;
      const hasEpisodeRating = targetSeries.episodes.some((e) => e.rating !== null && e.rating !== undefined);
      const targetSeason = action.scope === 'season' ? action.season : undefined;

      // Genel puan ile sezon puanı aynı anda/üst üste kullanılamaz.
      if (action.scope === 'series') {
        if (hasSeasonRating || hasEpisodeRating) break;
      } else if (
        targetSeason === undefined ||
        targetSeries.overallRating != null ||
        targetSeries.episodes.some((e) => e.season === targetSeason && e.rating !== null && e.rating !== undefined)
      ) {
        break;
      }

      const isBulkEdit = action.scope === 'series'
        ? targetSeries.overallRating != null
        : existingSeasonRatings[targetSeason!] != null;

      nextState.series = state.series.map((s) => {
        if (s.id !== action.seriesId) return s;
        // Toplu puan = "bu bölümler karşılık olarak izlendi/puanlandı" kabulü.
        // Hedef bölümler izlenmiş işaretlenir; böylece:
        // - bölüm hücreleri tek tek puanlamadaki gibi RENKLE dolar,
        // - sezon puanlanınca diğer sezonun 1. bölümünün kilidi açılır,
        // - tüm dizi genel puandan puanlandığında dizi "izlenecek"
        //   listesinden otomatik çıkar.
        // Zaten izlenmiş bölümler korunur (tarih ve puanlar dokunulmaz).
        const episodes = s.episodes.map((e) => {
          const inScope = action.scope === 'series' || e.season === targetSeason;
          if (!inScope || e.watched) return e;
          return { ...e, watched: true, watchedAt: e.watchedAt || action.watchedAt };
        });
        // Önceden izlenen/kuyruktaki dizi puanlanınca (genel veya sezon) ya da
        // dizi tamamen izlenmişse "Tamamlananlar"a taşınır.
        const wasPast = Boolean(action.isPastWatch || s.isPastWatch || s.inPastQueue);
        const allWatched = episodes.length > 0 && episodes.every((e) => e.watched);
        const completedPatch = wasPast || allWatched
          ? {
              inPastQueue: false,
              pastCompleted: true,
              ...(wasPast ? { isPastWatch: true } : {}),
            }
          : {};
        if (action.scope === 'season' && action.season !== undefined) {
          const existingSr = (s.seasonRatings || {})[action.season];
          return {
            ...s,
            episodes,
            ...completedPatch,
            seasonRatings: {
              ...(s.seasonRatings || {}),
              [action.season]: {
                rating: action.rating,
                ...(existingSr?.rating == null ? { originalRating: action.rating } : {}),
                note: action.note,
                ratedAt: action.watchedAt,
                detailedRating: action.detailedRating,
                reviewTags: action.reviewTags,
              },
            },
          };
        }
        return {
          ...s,
          episodes,
          ...completedPatch,
          ...(s.overallRating == null ? { originalOverallRating: action.rating } : {}),
          overallRating: action.rating,
          overallNote: action.note,
          overallRatedAt: action.watchedAt,
          overallDetailedRating: action.detailedRating,
          overallReviewTags: action.reviewTags,
        };
      });

      // Aynı kapsam yeniden puanlanırsa eski toptan geçmiş kaydı çoğaltılmaz.
      nextState.history = [
        ...action.historyItems,
        ...state.history.filter((h) => !(
          h.bulkRating &&
          h.seriesId === action.seriesId &&
          h.ratingScope === action.scope &&
          (action.scope !== 'season' || h.season === action.season)
        )),
      ];

      // Düzenleme yeni bir izleme değildir; seri/günlük ekonomi tekrar tetiklenmez.
      if (!action.isPastWatch && !isBulkEdit) {
        const wasNewDay = state.dailyStreakDate !== todayStr();
        const streakUpdate = applyStreakForWatch(state);
        nextState.dailyStreak = streakUpdate.dailyStreak;
        if (streakUpdate.activeEffects) nextState.activeEffects = streakUpdate.activeEffects;
        nextState.dailyStreakDate = todayStr();
        nextState.lastWatchDate = todayStr();
        nextState = withWatchEconomyRewards(nextState, wasNewDay);
      }
      break;
    }
    case 'CLEAR_SERIES_RATINGS': {
      nextState.series = state.series.map((s) => {
        if (s.id !== action.seriesId) return s;
        if (action.scope === 'all') {
          return {
            ...s,
            overallRating: null,
            originalOverallRating: null,
            overallNote: '',
            overallRatedAt: null,
            overallDetailedRating: undefined,
            overallReviewTags: undefined,
            seasonRatings: {},
            pastCompleted: false,
          };
        }
        if (action.scope === 'series') {
          const wasPast = Boolean(s.isPastWatch || s.inPastQueue);
          return {
            ...s,
            overallRating: null,
            originalOverallRating: null,
            overallNote: '',
            overallRatedAt: null,
            overallDetailedRating: undefined,
            overallReviewTags: undefined,
            pastCompleted: Boolean(wasPast && Object.keys(s.seasonRatings || {}).length > 0),
          };
        }
        const nextSeasonRatings = { ...(s.seasonRatings || {}) };
        if (action.season !== undefined) delete nextSeasonRatings[action.season];
        const wasPast = Boolean(s.isPastWatch || s.inPastQueue);
        return {
          ...s,
          seasonRatings: nextSeasonRatings,
          pastCompleted: Boolean(wasPast && (s.overallRating != null || Object.keys(nextSeasonRatings).length > 0)),
        };
      });
      nextState.history = state.history.filter((h) => {
        if (!(h.bulkRating && h.seriesId === action.seriesId)) return true;
        if (action.scope === 'all') return false;
        if (action.scope === 'series') return h.ratingScope !== 'series';
        return !(h.ratingScope === 'season' && h.season === action.season);
      });
      break;
    }
    case 'CLEAR_SERIES_EPISODE_RATINGS': {
      const selected = action.seasons ? new Set(action.seasons) : null;
      const clearedIds = new Set<string>();
      const clearedKeys = new Set<string>();
      nextState.series = state.series.map((s) => {
        if (s.id !== action.seriesId) return s;
        return {
          ...s,
          episodes: s.episodes.map((e) => {
            if (selected && !selected.has(e.season)) return e;
            clearedIds.add(e.id);
            clearedKeys.add(`${e.season}:${e.episode}`);
            // Yalnızca puan temizlenir; bölümün izlenme durumu ve tarihi korunur.
            return {
              ...e,
              rating: null,
              detailedRating: undefined,
              reviewTags: undefined,
              note: '',
            };
          }),
        };
      });
      nextState.history = state.history.map((h) => {
        if (!(h.kind === 'series' || h.type === 'series') || h.seriesId !== action.seriesId) return h;
        if (h.bulkRating) return h;
        const matchesEpisode = (h.itemId && clearedIds.has(h.itemId)) ||
          (h.season !== undefined && h.episode !== undefined && clearedKeys.has(`${h.season}:${h.episode}`));
        if (!matchesEpisode) return h;
        return {
          ...h,
          rating: null,
          detailedRating: undefined,
          reviewTags: undefined,
          note: '',
        };
      });
      break;
    }
    case 'ADD_GENRE': if (!state.genres.some((x) => normalize(x) === normalize(action.genre))) nextState.genres = [...state.genres, action.genre]; break;
    case 'DELETE_GENRE': nextState.genres = state.genres.filter((g) => g !== action.genre); break;
    case 'RESTORE_GENRE': {
      if (action.genre && !state.genres.includes(action.genre)) {
        const arr = [...state.genres];
        const idx = typeof action.index === 'number' ? Math.min(Math.max(action.index, 0), arr.length) : arr.length;
        arr.splice(idx, 0, action.genre);
        nextState.genres = arr;
      }
      break;
    }
    case 'RENAME_GENRE':
      nextState.genres = state.genres.map((g) => (g === action.oldName ? action.newName : g));
      nextState.movies = state.movies.map((m) => ({ ...m, genres: m.genres.map((g) => (g === action.oldName ? action.newName : g)) }));
      nextState.series = state.series.map((s) => ({ ...s, genres: s.genres.map((g) => (g === action.oldName ? action.newName : g)) }));
      nextState.history = state.history.map((h) => ({ ...h, genres: h.genres.map((g) => (g === action.oldName ? action.newName : g)) })); break;
    case 'ADD_REVIEW_TAG': { const cur = state.reviewTags || DEFAULT_REVIEW_TAGS; if (!cur.some((t) => normalize(t) === normalize(action.tag))) nextState.reviewTags = [...cur, action.tag]; if (action.sentiment) { nextState.tagSentiments = { ...(state.tagSentiments || {}), [action.tag]: action.sentiment }; } break; }
    case 'DELETE_REVIEW_TAG': nextState.reviewTags = (state.reviewTags || DEFAULT_REVIEW_TAGS).filter((t) => t !== action.tag); break;
    case 'RESTORE_REVIEW_TAG': {
      const cur = state.reviewTags || DEFAULT_REVIEW_TAGS;
      if (action.tag && !cur.includes(action.tag)) {
        const arr = [...cur];
        const idx = typeof action.index === 'number' ? Math.min(Math.max(action.index, 0), arr.length) : arr.length;
        arr.splice(idx, 0, action.tag);
        nextState.reviewTags = arr;
      }
      if (action.sentiment) nextState.tagSentiments = { ...(state.tagSentiments || {}), [action.tag]: action.sentiment };
      break;
    }
    case 'RENAME_REVIEW_TAG': {
      nextState.reviewTags = (state.reviewTags || DEFAULT_REVIEW_TAGS).map((t) => (t === action.oldTag ? action.newTag : t));
      nextState.movies = state.movies.map((m) => (m.reviewTags ? { ...m, reviewTags: m.reviewTags.map((t) => (t === action.oldTag ? action.newTag : t)) } : m));
      nextState.series = state.series.map((s) => ({ ...s, episodes: s.episodes.map((e) => (e.reviewTags ? { ...e, reviewTags: e.reviewTags.map((t) => (t === action.oldTag ? action.newTag : t)) } : e)) }));
      nextState.history = state.history.map((h) => (h.reviewTags ? { ...h, reviewTags: h.reviewTags.map((t) => (t === action.oldTag ? action.newTag : t)) } : h));
      const sentiments = { ...(state.tagSentiments || {}) };
      if (action.sentiment) sentiments[action.newTag] = action.sentiment;
      else if (sentiments[action.oldTag] !== undefined) { sentiments[action.newTag] = sentiments[action.oldTag]; }
      delete sentiments[action.oldTag];
      nextState.tagSentiments = sentiments;
      break;
    }
    case 'SET_TAG_SENTIMENT': {
      nextState.tagSentiments = { ...(state.tagSentiments || {}), [action.tag]: action.sentiment }; break;
    }
    case 'EDIT_MOVIE': {
      const resolved = resolveTMDBGenres(action.genres, state.genres); nextState.genres = addNewGenres(state.genres, resolved);
      nextState.movies = state.movies.map((m) => (m.id === action.id ? {
        ...m, title: action.title, year: action.year, genres: resolved, runtime: action.runtime,
        ...(action.posterUrl !== undefined && { posterUrl: action.posterUrl }), ...(action.overview !== undefined && { overview: action.overview }),
        ...(action.tmdbId !== undefined && { tmdbId: action.tmdbId }), ...(action.customUrl !== undefined && { customUrl: action.customUrl }),
        ...(action.imdbId !== undefined && { imdbId: action.imdbId }), ...(action.watchProviders !== undefined && { watchProviders: action.watchProviders }),
        ...(action.extra?.directors !== undefined && { directors: action.extra.directors }), ...(action.extra?.cast !== undefined && { cast: action.extra.cast }),
        ...(action.extra?.studios !== undefined && { studios: action.extra.studios }), ...(action.extra?.keywords !== undefined && { keywords: action.extra.keywords }),
        ...(action.extra?.originalLanguage !== undefined && { originalLanguage: action.extra.originalLanguage })
      } : m)); break;
    }
    case 'EDIT_SERIES': {
      const resolved = resolveTMDBGenres(action.genres, state.genres); nextState.genres = addNewGenres(state.genres, resolved);
      nextState.series = state.series.map((s) => (s.id === action.id ? {
        ...s, title: action.title, genres: resolved, ...(action.year !== undefined && { year: action.year }),
        ...(action.posterUrl !== undefined && { posterUrl: action.posterUrl }), ...(action.overview !== undefined && { overview: action.overview }),
        ...(action.tmdbId !== undefined && { tmdbId: action.tmdbId }), ...(action.customUrl !== undefined && { customUrl: action.customUrl }),
        ...(action.imdbId !== undefined && { imdbId: action.imdbId }), ...(action.watchProviders !== undefined && { watchProviders: action.watchProviders }),
        ...(action.extra?.creators !== undefined && { creators: action.extra.creators }), ...(action.extra?.cast !== undefined && { cast: action.extra.cast }),
        ...(action.extra?.studios !== undefined && { studios: action.extra.studios }), ...(action.extra?.keywords !== undefined && { keywords: action.extra.keywords }),
        ...(action.extra?.originalLanguage !== undefined && { originalLanguage: action.extra.originalLanguage })
      } : s)); break;
    }
    case 'ADD_COLLECTION': nextState.collections = [...state.collections, action.collection]; break;
    case 'DELETE_COLLECTION': nextState.collections = state.collections.filter((c) => c.id !== action.id); nextState.movies = state.movies.map((m) => (m.collectionId === action.id ? { ...m, collectionId: null } : m)); nextState.deletedItems = createTombstone(state.deletedItems, 'collection', action.id); break;
    case 'RENAME_COLLECTION': nextState.collections = state.collections.map((c) => (c.id === action.id ? { ...c, name: action.name } : c)); break;
    case 'SET_MOVIE_COLLECTION': nextState.movies = state.movies.map((m) => (m.id === action.id ? { ...m, collectionId: action.collectionId } : m)); break;
    case 'SET_MOVIE_PAST_QUEUE': nextState.movies = state.movies.map((m) => (m.id === action.id ? { ...m, inPastQueue: action.inPastQueue } : m)); break;
    case 'ADD_CRITERION': nextState.criteria = [...(state.criteria || []), action.criterion]; break;
    case 'EDIT_CRITERION': nextState.criteria = (state.criteria || []).map((c) => (c.id === action.id ? action.criterion : c)); break;
    case 'DELETE_CRITERION': nextState.criteria = (state.criteria || []).filter((c) => c.id !== action.id); break;
    case 'RESTORE_CRITERION': {
      const cur = state.criteria || [];
      if (action.criterion && !cur.some((c) => c.id === action.criterion.id)) {
        const arr = [...cur];
        const idx = typeof action.index === 'number' ? Math.min(Math.max(action.index, 0), arr.length) : arr.length;
        arr.splice(idx, 0, action.criterion);
        nextState.criteria = arr;
      }
      break;
    }
    case 'ADD_PLAN_ITEM': nextState.weeklyPlan = [...(state.weeklyPlan || []), action.item]; break;
    case 'DELETE_PLAN_ITEM': nextState.weeklyPlan = (state.weeklyPlan || []).filter((p) => p.id !== action.id); break;
    case 'RESTORE_PLAN_ITEM': {
      const cur = state.weeklyPlan || [];
      if (action.item && !cur.some((p) => p.id === action.item.id)) {
        const arr = [...cur];
        const idx = typeof action.index === 'number' ? Math.min(Math.max(action.index, 0), arr.length) : arr.length;
        arr.splice(idx, 0, action.item);
        nextState.weeklyPlan = arr;
      }
      break;
    }
    case 'UPDATE_PLAN_ITEM': nextState.weeklyPlan = (state.weeklyPlan || []).map((p) => p.id === action.id ? { ...p, date: action.date, time: action.time } : p); break;
    case 'PRUNE_EXPIRED_PLAN_ITEMS': {
      const currentPlan = state.weeklyPlan || [];
      const pruned = pruneExpiredPlanItems(currentPlan, state.movies || [], action.today || todayStr());
      if (pruned === currentPlan) return state;
      nextState.weeklyPlan = pruned;
      break;
    }
    case 'RESTORE_MOVIE': {
      if (!state.movies.some((m) => m.id === action.movie.id)) {
        const arr = [...state.movies];
        const idx = typeof action.index === 'number' ? Math.min(Math.max(action.index, 0), arr.length) : arr.length;
        arr.splice(idx, 0, action.movie);
        nextState.movies = arr;
      }
      if (action.planItems?.length) {
        const cur = state.weeklyPlan || [];
        const missing = action.planItems.filter((p) => !cur.some((x) => x.id === p.id));
        if (missing.length) nextState.weeklyPlan = [...cur, ...missing];
      }
      nextState.deletedItems = (state.deletedItems || []).filter((t) => !(t.type === 'movie' && t.id === action.movie.id));
      break;
    }
    case 'RESTORE_UNWATCH_MOVIE': {
      if (state.movies.some((m) => m.id === action.movie.id)) {
        nextState.movies = state.movies.map((m) => (m.id === action.movie.id ? action.movie : m));
      } else {
        nextState.movies = [...state.movies, action.movie];
      }
      if (action.historyItems?.length) {
        const cur = [...state.history];
        for (const entry of action.historyItems) {
          if (!cur.some((h) => h.id === entry.item.id)) {
            const idx = Math.min(Math.max(entry.index, 0), cur.length);
            cur.splice(idx, 0, entry.item);
          }
        }
        nextState.history = cur;
        const restoredIds = new Set(action.historyItems.map((e) => e.item.id));
        nextState.deletedItems = (state.deletedItems || []).filter((t) => !(t.type === 'history' && restoredIds.has(t.id)));
      }
      break;
    }
    case 'RESTORE_SERIES': {
      if (!state.series.some((s) => s.id === action.series.id)) {
        const arr = [...state.series];
        const idx = typeof action.index === 'number' ? Math.min(Math.max(action.index, 0), arr.length) : arr.length;
        arr.splice(idx, 0, action.series);
        nextState.series = arr;
      }
      nextState.deletedItems = (state.deletedItems || []).filter((t) => !(t.type === 'series' && t.id === action.series.id));
      break;
    }
    case 'RESTORE_UNWATCH_EPISODE': {
      nextState.series = state.series.map((s) => (s.id === action.seriesId ? {
        ...s,
        episodes: s.episodes.some((e) => e.id === action.episode.id)
          ? s.episodes.map((e) => (e.id === action.episode.id ? action.episode : e))
          : [...s.episodes, action.episode].sort((a, b) => a.season - b.season || a.episode - b.episode),
      } : s));
      if (action.historyItems?.length) {
        const cur = [...state.history];
        for (const entry of action.historyItems) {
          if (!cur.some((h) => h.id === entry.item.id)) {
            const idx = Math.min(Math.max(entry.index, 0), cur.length);
            cur.splice(idx, 0, entry.item);
          }
        }
        nextState.history = cur;
        const restoredIds = new Set(action.historyItems.map((e) => e.item.id));
        nextState.deletedItems = (state.deletedItems || []).filter((t) => !(t.type === 'history' && restoredIds.has(t.id)));
      }
      break;
    }
    case 'RESTORE_COLLECTION': {
      if (!state.collections.some((c) => c.id === action.collection.id)) {
        const arr = [...state.collections];
        const idx = typeof action.index === 'number' ? Math.min(Math.max(action.index, 0), arr.length) : arr.length;
        arr.splice(idx, 0, action.collection);
        nextState.collections = arr;
      }
      if (action.movieIds?.length) {
        const ids = new Set(action.movieIds);
        nextState.movies = state.movies.map((m) => (ids.has(m.id) ? { ...m, collectionId: action.collection.id } : m));
      }
      nextState.deletedItems = (state.deletedItems || []).filter((t) => !(t.type === 'collection' && t.id === action.collection.id));
      break;
    }
    case 'WATCH_SERIES_UP_TO': {
      nextState.series = state.series.map((s) => {
        if (s.id !== action.seriesId) return s;
        const episodes = s.episodes.map((e) => {
          const withinRange = e.season < action.targetSeason
            || (e.season === action.targetSeason && e.episode <= action.targetEpisode);
          if (!withinRange || e.watched) return e;
          return { ...e, watched: true, watchedAt: action.watchedAt };
        });
        const allWatched = episodes.length > 0 && episodes.every((e) => e.watched);
        const wasPast = Boolean(s.isPastWatch || s.inPastQueue);
        return {
          ...s,
          episodes,
          ...(allWatched ? {
            inPastQueue: false,
            pastCompleted: true,
            ...(wasPast ? { isPastWatch: true } : {}),
          } : {}),
        };
      });
      nextState.history = [...action.historyItems, ...state.history];
      skipAchievements = true;
      break;
    }
  }
  if (skipAchievements) return nextState;
  return applyAchievements(nextState, skipRatingUnlocks ? { skipRatingUnlocks: true } : undefined);
}

export interface ToastItem {
  id: string;
  message: string;
  type: 'success' | 'warning' | 'error' | 'info';
  action?: { label: string; onClick: () => void };
  duration?: number;
}
export interface ToastOptions { action?: { label: string; onClick: () => void }; duration?: number; }
export interface AchievementToastItem { id: string; achievementId?: string; achievementName: string; tier: string; icon: string; description: string; }
interface LevelUpData { newLevel: number; }
interface SeasonCompleteData { seriesTitle: string; season: number; }
/** XP barı kartının verisi — kaynak etiketi defter kaydından gelir. */
export interface XpGainPayload {
  gained: number;
  oldTotal: number;
  newTotal: number;
  source?: XpEventSource;
  label?: string;
}

export interface AppContextValue {
  data: ExtendedAppData;
  /** IDB hidrasyonu tamamlandı mı? */
  hydrated: boolean;
  syncStatus: 'syncing' | 'synced' | 'error'; // YENİ: Eşitleme Durum Sinyali
  /** Aynı hesap için yerel ve bulut sürümü çakıştığında kullanıcıya sorulacak bilgi. */
  cloudConflict: SyncConflict | null;
  resolveCloudConflict: (choice: ConflictChoice) => void;
  isQuestCelebrating: boolean; setIsQuestCelebrating: (val: boolean) => void; levelUpQueuedRef: { current: boolean }; // gecikmeli seviye modalı bekliyor (dış flush kapıları için)
  // Kutlama kapıları (ref tabanlı, state gecikmesinden etkilenmez)
  contractCelebratingRef: { current: boolean }; contractQueuedRef: { current: { contractId: string; xp: number; coins: number; rarity: ContractRarity } | null };
  questCelebratingRef: { current: boolean }; questQueuedRef: { current: boolean }; levelUpOpenRef: { current: boolean }; seasonOpenRef: { current: boolean }; seasonQueuedRef: { current: { seriesTitle: string; season: number } | null }; xpGainOpenRef: { current: boolean };
  addMovie: (t: string, y: string, g: string[], c: string | null, r?: number, p?: string | null, o?: string, tmdbId?: number, imdbId?: string, watchProviders?: WatchProvider[], extra?: MovieExtraData) => boolean;
  deleteMovie: (id: string) => void; startWatchingMovie: (id: string, silent?: boolean) => void; togglePauseWatchingMovie: (id: string) => void; cancelWatchingMovie: (id: string) => void; canRateMovieWithTimer: (id: string) => boolean;
  startRewatchingMovie: (id: string, fromPast?: boolean, silent?: boolean) => void; togglePauseRewatchingMovie: (id: string) => void; cancelRewatchingMovie: (id: string) => void; canRateRewatchWithTimer: (id: string) => boolean;
  rewatchMovie: (id: string, rating: number, note: string, detailedRating?: Record<string, number>, reviewTags?: string[]) => void;
  watchMovie: (id: string, r: number, n: string, dr?: Record<string, number>, reviewTags?: string[], isPastWatch?: boolean) => void;
  unwatchMovie: (id: string) => void; updateHistoryRating: (historyId: string, rating: number, note: string, dr?: Record<string, number>, reviewTags?: string[], isPastWatch?: boolean) => void;
  addSeries: (t: string, g: string[], s: number[], p?: string | null, o?: string, tmdbId?: number, y?: string, imdbId?: string, watchProviders?: WatchProvider[], extra?: SeriesExtraData, episodeRuntime?: number) => boolean;
  deleteSeries: (id: string) => void; addEpisodes: (sId: string, s: number, ec: number, silent?: boolean, runtime?: number) => void;
  restoreEpisodes: (sId: string, episodes: Episode[]) => void;
  watchEpisode: (sId: string, eId: string, r: number, n: string, dr?: Record<string, number>, reviewTags?: string[]) => void;
  watchSeriesUpTo: (sId: string, season: number, episode: number) => void;
  canWatchEpisode: (sId: string, eId: string) => boolean; unwatchEpisode: (sId: string, eId: string) => void; deleteEpisode: (sId: string, eId: string) => void;
  addGenre: (g: string) => void; deleteGenre: (g: string) => void; renameGenre: (o: string, n: string) => void;
  addReviewTag: (tag: string, sentiment?: 'positive' | 'negative') => void; deleteReviewTag: (tag: string) => void; renameReviewTag: (oldTag: string, newTag: string, sentiment?: 'positive' | 'negative') => void; setTagSentiment: (tag: string, sentiment: 'positive' | 'negative') => void;
  editMovie: (i: string, t: string, y: string, g: string[], r?: number, p?: string | null, o?: string, tmdbId?: number, silent?: boolean, customUrl?: string, imdbId?: string, watchProviders?: WatchProvider[], extra?: MovieExtraData) => void;
  editSeries: (i: string, t: string, g: string[], p?: string | null, o?: string, tmdbId?: number, y?: string, silent?: boolean, customUrl?: string, imdbId?: string, watchProviders?: WatchProvider[], extra?: SeriesExtraData) => void;
  addCollection: (n: string) => string; deleteCollection: (i: string) => void; renameCollection: (i: string, n: string) => void; setMovieCollection: (i: string, c: string | null) => void; setMoviePastQueue: (i: string, inPastQueue: boolean) => void;
  setSeriesPastQueue: (i: string, inPastQueue: boolean) => void;
  rateSeriesBulk: (seriesId: string, scope: 'series' | 'season', rating: number, note: string, season?: number, isPastWatch?: boolean, detailedRating?: Record<string, number>, reviewTags?: string[]) => void;
  clearSeriesRatings: (seriesId: string, scope: 'all' | 'series' | 'season', season?: number) => void;
  clearSeriesEpisodeRatings: (seriesId: string, seasons?: number[]) => void;
  exportData: () => void; importData: (j: string, sections?: BackupRestoreSection[]) => boolean; importLegacyData: (payload: LegacyImportPayload) => number; resetData: () => void; exportShareList: () => void; importShareList: (j: string) => boolean;
  /** 365 günden eski geçmişi özetler ve ayrıntılı kayıtları arşivler. Arşivlenen sayıyı döndürür. */
  archiveHistory: () => number;
  /** "Geçmişi arşivle" penceresi açık mı? (Tek örnek App.tsx'te render edilir.) */
  isHistoryArchiveOpen: boolean;
  openHistoryArchive: () => void;
  closeHistoryArchive: (reason?: 'snooze' | 'done') => void;
  toasts: ToastItem[]; showToast: (m: string, t?: ToastItem['type'], options?: ToastOptions) => void; dismissToast: (id: string) => void; achievementToasts: AchievementToastItem[];
  levelUpData: LevelUpData | null; seasonCompleteData: SeasonCompleteData | null; dismissLevelUp: () => void; dismissSeasonComplete: () => void;
  toggleLockedNames: () => void; toggleBadgeDetails: () => void; toggleReducedMotion: () => void; toggleFastCelebrations: () => void; xpGainData: XpGainPayload | null;
  coinGainData: { amount: number; label: string } | null;
  queuedCoinGain: { amount: number; label: string; final?: boolean } | null;
  isContractCelebrating: boolean;
  contractCelebrationData: { contractId: string; xp: number; coins: number; rarity: ContractRarity } | null;
  requestContractCelebration: (payload: { contractId: string; xp: number; coins: number; rarity: ContractRarity }) => void;
  dismissContractCelebration: () => void;
  /** Pazar görevi tamamlandı sinyali (layout effect ile, XP/başarım efektlerinden önce yazılır). */
  setContractCompletionPending: (val: boolean) => void;
  updateAIHistory: (messages: AIMessage[]) => void; addCriterion: (criterion: RatingCriterion) => void; editCriterion: (id: string, criterion: RatingCriterion) => void; deleteCriterion: (id: string) => void;
  updateAltWatchTemplate: (template: string) => void; updateTheme: (theme: string) => void;
  weeklyPlan: WeeklyPlanItem[]; addPlanItem: (movie: Movie, date: string, time: string) => boolean; deletePlanItem: (id: string) => void; updatePlanItem: (id: string, date: string, time: string) => boolean;
  grantXp: (xp: number, source?: XpEventSource, sourceId?: string, label?: string, base?: number, multiplier?: number) => void;
  grantCoins: (amount: number, kind: CoinTx['kind'], label: string, refId: string, itemId?: string) => void;
  grantContractReward: (xp: number, coins: number, refId: string, label: string, opts?: { base?: number; multiplier?: number; sourceId?: string }) => void;
  purchaseItem: (itemId: string, name: string, price: number, kind: string, consumable?: boolean, coupon?: boolean) => void;
  equipItem: (slot: 'frameId' | 'titleId' | 'badgeId' | 'badgeId2' | 'backgroundId' | 'nameEffectId', itemId: string | null) => void;
  activateItem: (itemId: string, effect: string, label: string) => void;
  pinContract: (contractId: string, week: string) => void;
  consumeEffect: (itemId: string) => void;
  setSeriesRuntime: (seriesId: string, episodeRuntime?: number, runtimes?: Record<string, number>) => void;
  markMarketIntroSeen: () => void;
  rerollMarket: () => void;
  grantItem: (itemId: string, label: string, refId: string) => void;
  recordMarketOutcome: (outcome: 'failed' | 'cancelled', weekly: boolean, penalty: number, label: string, refId: string) => void;
  toggleNotifications: (enabled: boolean) => void; toggleShareWatched: (enabled: boolean) => void; toggleSharePastWatched: (enabled: boolean) => void; toggleSpecificNotification: (key: 'notifyMessages' | 'notifyFriendRequests' | 'notifyLists', enabled: boolean) => void;
  setNickname: (nickname: string) => void; recoverIdentity: (agentId: string, recoveryKey: string, nickname: string) => Promise<boolean>;
  /** Ağ girişinden sonra bu cihazı ağ hesabının kimliğine geçirir (bulut yedeğini çeker). */
  adoptNetworkIdentity: (agentId: string, nickname: string) => Promise<boolean>;
  updateShowcase: (items: ShowcaseItem[]) => void;
  forceXpSync: () => void;
  syncAchievements: () => void;
  /** Bu cihazdaki veriyi buluta zorla yükler (çakışma/geri dönüş korumasını atlar). */
  forceCloudUpload: (options?: { confirmedOwnerMismatch?: boolean }) => void;
  /** Sahip uyuşmazlığı varsa uygulama içi onay için uyarı bilgisini döner. */
  getCloudUploadOwnerWarning: () => { localOwner: string | null; agentId: string; message: string } | null;
  /** Buluttaki kaydı bu cihaza BİREBİR indirir (yerel veri bulutla değiştirilir). */
  forceCloudDownload: () => Promise<void>;
  /** Yarım Bırakma: film/diziyi yarım bırak (otopi). */
  abandonMedia: (mediaType: 'movie' | 'series', id: string, opts?: { abandonedAt?: string; progress?: AbandonedProgress; reasons?: string[]; note?: string }) => void;
  reviveMedia: (mediaType: 'movie' | 'series', id: string) => void;
  /** Kör kalibrasyon düellosunu çöz (kazanan/kaybeden film kimlikleri). */
  resolveDuel: (winnerId: string, loserId: string, mediaType?: 'movie' | 'series') => void;
  /** Beraberlik: iki film de kazanan gibi Elo kazancı alır. */
  resolveDuelTie: (firstId: string, secondId: string, mediaType?: 'movie' | 'series') => void;
  /** Atla: çifti kalıcı olarak "görüldü" olarak işaretler; skor/tur değiştirmez. */
  skipDuel: (aId: string, bId: string, mediaType: 'movie' | 'series') => void;
  applyCalibrationSuggestion: (id: string, newRating: number) => void;
  setExternalActions: (actions: ExternalActionTemplate[]) => void;
  /** Kör kalibrasyon tur sayısı (10/15/20/30/50). */
  setDuelRounds: (rounds: number) => void;
}

const AppContext = createContext<AppContextValue | null>(null);
export function useApp() { const ctx = useContext(AppContext); if (!ctx) throw new Error('useApp must be used within AppProvider'); return ctx; }

export function AppProvider({ children }: { children: ReactNode }) {
  const [syncStatus, setSyncStatus] = useState<'syncing' | 'synced' | 'error'>('synced'); // YENİ EKLENDİ
  // Hidrasyon tamamlanmadan hiçbir yazma/bulut eşitlemesi yapılmaz. Boot anlık
  // görüntüsü kütüphane içermediği için erken yazma gerçek veriyi ezebiliyordu.
  const [hydrated, setHydrated] = useState(false);
  const [isHistoryArchiveOpen, setIsHistoryArchiveOpen] = useState(false);
  const hydratedRef = useRef(false);
  const identityReconciledRef = useRef(false);
  const pushHealRef = useRef(false);
  const hydrationTrustedRef = useRef(false);

  const [data, dispatch] = useReducer(rootReducer, undefined, () => {
    const base = defaultData();
    try {
      // "Cihazdan Çıkış Yap" sonrası: bayrak varsa eski snapshot'ı tamamen atla.
      if (localStorage.getItem('sinevia_zero_reset') === '1') return base;
      // Boot anlık görüntüsü YALNIZ tema/kimlik/özet taşır; kütüphane içermez.
      // Tam V3 kaydı hidrasyonda gelir, o zamana kadar yazma yapılmaz.
      const boot = readBootSnapshotV3();
      if (!boot) return base;
      return applyNotificationPrefs({
        ...base,
        theme: boot.theme || base.theme,
        agentId: boot.agentId ?? base.agentId,
        nickname: boot.nickname ?? base.nickname,
        totalXp: Number(boot.totalXp || 0),
        level: Number(boot.level || 1),
        xp: Number(boot.xp || 0),
        dailyStreak: Number(boot.dailyStreak || 0),
      });
    } catch {
      return base;
    }
  });

  const [isQuestCelebrating, setQuestCelebratingState] = useState(false);
  const toastsRef = useRef<ToastItem[]>([]); const achievementToastsRef = useRef<AchievementToastItem[]>([]); const xpTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null); const isProcessingToastRef = useRef(false); const [queueTick, setQueueTick] = useState(0);
  // --- SIRALI KUTLAMA MOTORU (animasyonlar asla üst üste binmesin) ---
  const levelUpTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null); // ertelenmiş seviye modalı
  const levelUpQueuedRef = useRef(false);   // modal zamanlandı VEYA açık (ref, state'ten önce okunur)
  const seasonQueuedRef = useRef<{ seriesTitle: string; season: number } | null>(null); // bekleyen sezon modalı
  const levelUpOpenRef = useRef(false); const seasonOpenRef = useRef(false); const xpGainOpenRef = useRef(false); const questCelebratingRef = useRef(false); const questQueuedRef = useRef(false); const levelUpSoundStartedRef = useRef(false);
  const contractQueuedRef = useRef<{ contractId: string; xp: number; coins: number; rarity: ContractRarity } | null>(null);
  const contractOpenRef = useRef(false);
  const contractCelebratingRef = useRef(false);
  // QuestProvider, aktif sözleşmenin tamamlandığını useLayoutEffect ile buraya yazar.
  // Böylece aynı commit'te çalışan XP/başarım efektleri kutlamadan önce araya girmez.
  const contractCompletionPendingRef = useRef(false);
  const setContractCompletionPending = useCallback((val: boolean) => {
    contractCompletionPendingRef.current = val;
  }, []);
  const toastRetryRef = useRef<ReturnType<typeof setTimeout> | null>(null); // ertelenen sıradan toast
  const toastRetryQueueRef = useRef<Array<{ message: string; type: ToastItem['type']; options?: ToastOptions }>>([]);
  const seasonQueueRef = useRef<Array<{ seriesTitle: string; season: number }>>([]);
  const achievementStepTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const bootPendingToastKeysRef = useRef<Set<string> | null>(
    new Set((data.pendingToasts || []).map((t) => `${t.achievementId}:${t.tier}`)),
  );
  const bootHadPendingXpRef = useRef(Boolean(data.pendingXpGain));
  // SENKRON AYNA: Görev kutlaması (rozet) ile başarım kuyruğu AYNI commit'te
  // tetiklenebilir; React state'i commit edilmeden parent etkileri eski değeri
  // okurdu → setter ref'i ANINDA yazar, kuyruk etkisi bunu görür ve ikisi
  // asla üst üste başlamaz (sesler de dahil).
  const setIsQuestCelebrating = useCallback((val: boolean) => { questCelebratingRef.current = val; setQuestCelebratingState(val); }, []);
  const setIsContractCelebrating = useCallback((val: boolean) => { contractCelebratingRef.current = val; setContractCelebratingState(val); }, []);
  
  // V3 kanonik kayıt — kalıcılık ve senkron bu nesne üzerinden yürür.
  const lastV3Ref = useRef<AppStateV3 | null>(null);
  // Her zaman en güncel reducer durumu (asenkron senkron/persist için).
  const dataRef = useRef(data);
  dataRef.current = data;
  // Aynı hesap için yerel ve bulut sürümü çakıştığında kullanıcıya sorulur.
  const [cloudConflict, setCloudConflict] = useState<SyncConflict | null>(null);
  const cloudConflictRef = useRef<SyncConflict | null>(null);
  // "Sonra karar ver" seçildiyse bu oturumda otomatik senkron yapılmaz.
  const syncDeferredRef = useRef(false);
  // Ana yerel kayıt bozuk olduğu için yedekten kurtarıldıysa: kullanıcı
  // "bu cihaz / bulut" seçimini yapana kadar OTOMATİK yükleme yapılmaz.
  const syncApprovalPendingRef = useRef(false);
  const syncInFlightRef = useRef(false);
  // Buluttan uygulanan kayıtta updatedAt bump edilmez (yankı yüklemesi olmasın).
  const skipUpdatedAtBumpRef = useRef(false);

  // Bildirimler kırpılmaz: art arda gelen tüm toast'lar kuyrukta görünür kalır.
  const [toasts, setToasts] = useReducer((state: ToastItem[], a: any) => { if (a.type === 'add') { const next = [...state, a.toast]; toastsRef.current = next; } else { toastsRef.current = state.filter((t) => t.id !== a.id); } return toastsRef.current; }, []);
  const [achievementToasts, setAchievementToasts] = useReducer((state: AchievementToastItem[], a: any) => { achievementToastsRef.current = a.type === 'add' ? [...state, a.toast] : state.filter((t) => t.id !== a.id); return achievementToastsRef.current; }, []);
  const [levelUpData, setLevelUpData] = useReducer((_s: any, a: any) => a, null); const [seasonCompleteData, setSeasonCompleteData] = useReducer((_s: any, a: any) => a, null);
  const bootStartRef = useRef(Date.now()); // boot uzlaşma penceresi başlangıcı
  const [xpGainData, setXpGainData] = useState<XpGainPayload | null>(null);
  const [coinGainData, setCoinGainData] = useState<{ amount: number; label: string } | null>(null);
  const [queuedCoinGain, setQueuedCoinGain] = useState<{ amount: number; label: string; final?: boolean } | null>(null);
  const coinGainTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const coinShowTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [contractCelebrationData, setContractCelebrationData] = useState<{ contractId: string; xp: number; coins: number; rarity: ContractRarity } | null>(null);
  const [isContractCelebrating, setContractCelebratingState] = useState(false);
  const [contractTick, setContractTick] = useState(0);
  const [animationTick, setAnimationTick] = useState(0);

  useEffect(() => { document.body.setAttribute('data-theme', !data.theme ? 'premium-dark' : data.theme); }, [data.theme]);

  // KALICILIK — tek kanonik kayıt IndexedDB'deki AppStateV3'tür. localStorage'da
  // yalnız küçük boot anlık görüntüsü (tema/kimlik/özet) tutulur.
  const didHydrateRef = useRef(false);
  useEffect(() => {
    if (didHydrateRef.current) return;
    didHydrateRef.current = true;
    (async () => {
      let trusted = false;
      try {
        // 0) Sıfır hesap zorlaması: bayrak varsa kanonik kaydı da sil.
        if (localStorage.getItem('sinevia_zero_reset') === '1') {
          await idbDel(STORAGE_KEY);
          await idbDel('sinevia-v1-backup');
          try {
            [
              'sinevia_zero_reset', QUEST_STORAGE_KEY, 'sinevia_secret_token',
              'sinevia-tutorial-v1', 'sinevia-academy-ui-v1',
              'sinevia_active_tab', 'sinevia_settings_tab', 'sinevia_shortcuts_v1',
            ].forEach((k) => localStorage.removeItem(k));
          } catch { /* kota */ }
          trusted = true;
          return;
        }

        // IndexedDB açılamıyorsa (başka sekme/geçici kilit) tam veri okunamaz ve
        // yazma gerçek kütüphaneyi ezebilir → güvenme, eşitleme durur.
        const idbOk = await isIdbAvailable();
        if (!idbOk) {
          trusted = !hasMeaningfulProgress(dataRef.current);
          if (!trusted) {
            showToast('Yerel depolama açılamadı. Verileriniz korunuyor; bulut eşitlemesi durduruldu.', 'warning');
          }
          return;
        }

        // 1) V2 kalıntısı varsa tek kez V3'e yükselt.
        await migrateToIdbIfNeeded(STORAGE_KEY);
        // 2) Kanonik V3 kaydını oku. Ana kayıt bozuksa API otomatik olarak
        //    'sinevia-v1-backup'a düşer ve `source` ile bunu bildirir.
        const { state, source } = await loadStateV3WithSource();
        if (state) {
          // Açılış mutabakatı: localStorage'daki canlı görev seçimi ile V3
          // kopyası çakışırsa alan bazında birleştir. Eski IDB kaydı, az önce
          // başlatılmış görevi/sözleşmeyi veya ücretsiz kullanım hakkını ezmesin.
          const liveQuests = readValidQuestState();
          const mergedQuests = liveQuests != null
            ? mergeQuestStates(liveQuests, state.quests)
            : state.quests;
          const hydratedState: AppStateV3 = { ...state, quests: mergedQuests };
          lastV3Ref.current = hydratedState;
          skipUpdatedAtBumpRef.current = true;
          if (liveQuests == null || !sameQuestState(mergedQuests, liveQuests)) {
            writeQuestState(mergedQuests);
          }
          dispatch({
            type: 'HYDRATE_FROM_IDB',
            data: toLegacyCoreView(hydratedState) as unknown as ExtendedAppData,
            quests: mergedQuests,
          });
          if (source === 'backup') {
            // Yedekten kurtarılan kayıt sahada güvenilmez sayılır: yerel olarak
            // korunur ama kullanıcı seçim yapana kadar buluta YÜKLENMEZ.
            trusted = true;
            syncApprovalPendingRef.current = true;
            showToast('Ana yerel kayıt okunamadı; veriler tam yedekten kurtarıldı. Bulut eşitlemesi seçim yapana kadar durduruldu.', 'warning');
          } else {
            trusted = true;
          }
        } else {
          // Tam V3 yok: boot anlık görüntüsü yalnız tema/kimlik/özet için
          // init'te uygulandı. Kütüphane içermediği için YAZMA yapılmaz.
          trusted = !hasMeaningfulProgress(dataRef.current);
          if (!trusted) {
            showToast('Yerel kütüphane kaydı bulunamadı; bulut yedeği kontrol edilecek. Verileriniz silinmedi.', 'warning');
          }
        }
      } catch {
        trusted = !hasMeaningfulProgress(dataRef.current);
      } finally {
        hydrationTrustedRef.current = trusted;
        hydratedRef.current = true;
        setHydrated(true);
      }
    })();
  }, []);

  // YAZMA — her durum değişiminde canlı state'i kanonik V3 kaydına çevir.
  // Eski `sinevia-v1` localStorage anahtarına HAM yazım YOKTUR.
  useEffect(() => {
    if (!hydrated || !hydrationTrustedRef.current || !isFullAppRecord(data)) return;
    const previous = lastV3Ref.current;
    const bumpUpdatedAt = !skipUpdatedAtBumpRef.current;
    skipUpdatedAtBumpRef.current = false;
    const quests = readValidQuestState() ?? undefined;
    const extras = readLegacyExtras();

    // İçerik değişmediyse (yalnız geçici UI state'i değişti) updatedAt bump etme
    // ve diske yeniden yazma: hash sabit kalır, gereksiz bulut yüklemesi olmaz.
    const contentCandidate = fromLegacyCore(dataRef.current, previous, {
      quests,
      extras,
      updatedAt: previous?.updatedAt ?? new Date().toISOString(),
    });
    const contentChanged = !previous || makeSaveHash(contentCandidate) !== makeSaveHash(previous);

    const next = contentChanged && bumpUpdatedAt
      ? fromLegacyCore(dataRef.current, previous, {
          quests,
          extras,
          updatedAt: new Date().toISOString(),
        })
      : contentCandidate;
    lastV3Ref.current = next;
    // 600 ms debounce + küçük boot anlık görüntüsü (saveStateV3 içinde).
    if (contentChanged) saveStateV3(next);

    // Sekme gizlenince / kapanınca bekleyen yazımı anında uygula + tam yedek.
    const flushWrites = () => {
      void saveStateV3Immediate(lastV3Ref.current ?? next, { backup: true });
    };
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') flushWrites();
    };
    window.addEventListener('pagehide', flushWrites);
    window.addEventListener('beforeunload', flushWrites);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('pagehide', flushWrites);
      window.removeEventListener('beforeunload', flushWrites);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [data, hydrated]);

  // TAM YEDEK — ana IDB kaydı bozulursa kütüphaneyi kurtarmak için 10 sn debounce.
  const backupTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (!hydrated || !hydrationTrustedRef.current) return;
    if (!isFullAppRecord(data) || !hasMeaningfulProgress(data)) return;
    if (backupTimerRef.current) clearTimeout(backupTimerRef.current);
    backupTimerRef.current = setTimeout(() => {
      if (lastV3Ref.current) void saveStateV3Immediate(lastV3Ref.current, { backup: true });
    }, 10000);
    const flushBackup = () => {
      if (backupTimerRef.current) { clearTimeout(backupTimerRef.current); backupTimerRef.current = null; }
      if (lastV3Ref.current) void saveStateV3Immediate(lastV3Ref.current, { backup: true });
    };
    window.addEventListener('pagehide', flushBackup);
    window.addEventListener('beforeunload', flushBackup);
    return () => {
      if (backupTimerRef.current) { clearTimeout(backupTimerRef.current); backupTimerRef.current = null; }
      window.removeEventListener('pagehide', flushBackup);
      window.removeEventListener('beforeunload', flushBackup);
    };
  }, [data, hydrated]);

  // HAFTALIK PLAN TEMİZLİĞİ — planlanan günün üzerinden 2 gün geçmiş ve film
  // hâlâ izlenmemişse kaydı otomatik kaldır. Kullanıcı tarihi değiştirirse
  // (UPDATE_PLAN_ITEM) sayaç yeni tarihten başlar.
  useEffect(() => {
    const prune = () => dispatch({ type: 'PRUNE_EXPIRED_PLAN_ITEMS', today: todayStr() });
    prune();
    const timer = window.setInterval(prune, PLAN_PRUNE_INTERVAL_MS);
    const onPlanVisibility = () => {
      if (isDocumentVisible()) prune();
    };
    document.addEventListener('visibilitychange', onPlanVisibility);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onPlanVisibility);
    };
  }, [data.weeklyPlan, data.movies]);

  // ÇEVRİMDIŞI KUYRUK — bağlantı geri geldiğinde bekleyen network_logs satırlarını sırayla gönder.
  const logQueueFiredRef = useRef(false);
  useEffect(() => {
    const flushLogQueue = async () => {
      const q = readLogQueue();
      if (!q.length) return;
      for (const op of q) {
        try {
          await withRetry(() => supabase.from('network_logs').insert([op.row]).then(({ error }: { error: any }) => { if (error) throw error; }), 2, 300);
          dequeueLogOp(op.id);
        } catch { break; /* hâlâ çevrimdışı — kuyrukta kal, sonraki denemede tekrar */ }
      }
    };
    // Mount'ta bir kez dene.
    if (!logQueueFiredRef.current) { logQueueFiredRef.current = true; flushLogQueue(); }
    // Ağ durumu çevrimiçi olunca tekrar dene.
    const onOnline = () => flushLogQueue();
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, [data.agentId]);

  // Bildirim tercihleri sunucuya da yazılır: Edge Function push gönderirken
  // bunları okur, böylece kapatılan tür için bildirim gitmez.
  useEffect(() => {
    if (!data.notificationsEnabled || !data.agentId) return;
    void saveNotificationPrefs(data.agentId, {
      messages: data.notifyMessages !== false,
      friendRequests: data.notifyFriendRequests !== false,
      lists: data.notifyLists !== false,
    });
  }, [data.notificationsEnabled, data.agentId, data.notifyMessages, data.notifyFriendRequests, data.notifyLists]);

  // Push aboneliğini kendi kendine onarır. Abonelik eski/yanlış VAPID
  // anahtarıyla kurulmuşsa (`push_config` ile uyuşmuyorsa) sessizce yenilenir;
  // böylece ortam değişkeni hatası yüzünden bildirimler ölü kalmaz.
  useEffect(() => {
    if (pushHealRef.current || !data.notificationsEnabled || !data.agentId) return;
    if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
    pushHealRef.current = true;
    void ensurePushSubscription(data.agentId).catch(() => undefined);
  }, [data.notificationsEnabled, data.agentId]);

  // Uygulama AÇIKKEN bildirim: realtime kanalı bu projede x-agent-token
  // başlığını websocket üzerinden taşımadığı için RLS olayları iletmiyor.
  // Bu yüzden görünür sekmede 45 saniyede bir REST ile yoklanır.
  // Uygulama kapalı/arka plandayken devreye Web Push girer
  // (bkz. supabase/functions/send-push).
  useEffect(() => {
    if (!data.notificationsEnabled || !data.agentId) return;
    if (!('Notification' in window) || Notification.permission !== 'granted') return;

    const agentId = data.agentId;

    // Cihazın push aboneliğini tazele (anahtar veya cihaz değişmiş olabilir).
    void ensurePushSubscription(agentId);

    // İlk kurulumda eski bildirimlerin topluca gösterilmemesi için
    // başlangıç zamanı "şimdi" kabul edilir.
    const seenKey = `sinevia_notify_seen_${agentId}`;
    let lastSeen = 0;
    try {
      lastSeen = Number(localStorage.getItem(seenKey) || 0) || 0;
    } catch {
      lastSeen = 0;
    }
    if (!lastSeen) {
      lastSeen = Date.now();
      try {
        localStorage.setItem(seenKey, String(lastSeen));
      } catch {
        /* yoksay */
      }
    }

    const notifyMessages = data.notifyMessages !== false;
    const notifyFriendRequests = data.notifyFriendRequests !== false;
    const notifyLists = data.notifyLists !== false;

    let cancelled = false;

    const check = async () => {
      if (cancelled || document.visibilityState !== 'visible') return;
      const sinceIso = new Date(lastSeen).toISOString();
      let newest = lastSeen;

      try {
        const [msgRes, friendRes, listRes] = await Promise.all([
          notifyMessages
            ? supabase
                .from('messages')
                .select('id,created_at')
                .eq('receiver_id', agentId)
                .eq('is_read', false)
                .gt('created_at', sinceIso)
                .order('created_at', { ascending: false })
                .limit(25)
            : Promise.resolve({ data: [] as Array<{ created_at?: string }> }),
          notifyFriendRequests
            ? supabase
                .from('friendships')
                .select('id,created_at')
                .eq('receiver_id', agentId)
                .eq('status', 'pending')
                .gt('created_at', sinceIso)
                .order('created_at', { ascending: false })
                .limit(25)
            : Promise.resolve({ data: [] as Array<{ created_at?: string }> }),
          notifyLists
            ? supabase
                .from('recommendations')
                .select('id,created_at')
                .eq('receiver_id', agentId)
                .gt('created_at', sinceIso)
                .order('created_at', { ascending: false })
                .limit(25)
            : Promise.resolve({ data: [] as Array<{ created_at?: string }> }),
        ]);

        const rowsOf = (res: unknown): Array<{ created_at?: string }> => {
          const value = (res as { data?: unknown } | null)?.data;
          return Array.isArray(value) ? (value as Array<{ created_at?: string }>) : [];
        };

        const messageRows = rowsOf(msgRes);
        const friendRows = rowsOf(friendRes);
        const listRows = rowsOf(listRes);

        for (const row of [...messageRows, ...friendRows, ...listRows]) {
          const time = row.created_at ? new Date(row.created_at).getTime() : NaN;
          if (Number.isFinite(time) && time > newest) newest = time;
        }

        if (!cancelled) {
          if (messageRows.length > 0) {
            showAppNotification('Sinevia - Yeni Mesaj 💬', {
              body:
                messageRows.length > 1
                  ? `${messageRows.length} yeni mesajın var!`
                  : 'Ağından yeni bir mesajın var!',
              url: '/#network',
              tag: 'sinevia-messages',
            });
          }
          if (friendRows.length > 0) {
            showAppNotification('Sinevia - Yeni Bağlantı 👤', {
              body:
                friendRows.length > 1
                  ? `${friendRows.length} yeni arkadaşlık isteğin var!`
                  : 'Biri sana arkadaşlık isteği gönderdi!',
              url: '/#network',
              tag: 'sinevia-friendships',
            });
          }
          if (listRows.length > 0) {
            showAppNotification('Sinevia - Yeni Liste 🎁', {
              body:
                listRows.length > 1
                  ? `${listRows.length} yeni tavsiye listen var!`
                  : 'Sana özel bir tavsiye listesi gönderildi!',
              url: '/#network',
              tag: 'sinevia-lists',
            });
          }
        }

        if (newest > lastSeen) {
          lastSeen = newest;
          try {
            localStorage.setItem(seenKey, String(newest));
          } catch {
            /* yoksay */
          }
        }
      } catch (err) {
        console.warn('[bildirim] yoklama hatası:', err);
      }
    };

    // Tarayıcı aboneliği yenilerse (pushsubscriptionchange) yeni aboneliği kaydet.
    const onServiceWorkerMessage = (event: MessageEvent) => {
      const message = event.data as { type?: string } | null;
      if (message && message.type === 'sinevia:resubscribe-push') {
        void ensurePushSubscription(agentId);
      }
    };
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener('message', onServiceWorkerMessage);
    }

    const onVisibilityChange = () => {
      if (isDocumentVisible()) void check();
    };

    // 5 dk (timingPolicy): sohbet/istek bildirimi için yeterli.
    const interval = window.setInterval(() => {
      if (isDocumentVisible()) void check();
    }, NOTIFICATIONS_POLL_MS);
    document.addEventListener('visibilitychange', onVisibilityChange);
    void check();

    return () => {
      cancelled = true;
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      if ('serviceWorker' in navigator) {
        navigator.serviceWorker.removeEventListener('message', onServiceWorkerMessage);
      }
    };
  }, [data.notificationsEnabled, data.agentId, data.notifyMessages, data.notifyFriendRequests, data.notifyLists]);

  const showAchievementToast = useCallback((item: Omit<AchievementToastItem, 'id'>) => { const id = uid(); setAchievementToasts({ type: 'add', toast: { ...item, id } }); setTimeout(() => setAchievementToasts({ type: 'remove', id }), DISPLAY_DURATION_MS); }, []);

  // Kutlama kuyruğu beklerken veya ses çalarken kısa nabız. Nabız yalnızca
  // ses başladığında değil, bekleyen bir animasyon olduğunda da çalışır;
  // aksi halde ses bittikten sonra hiçbir state değişmeyip kuyruk kilitlenir.
  useEffect(() => {
    const hasPendingCelebration =
      !!contractQueuedRef.current ||
      !!contractOpenRef.current ||
      !!data.pendingXpGain ||
      (data.pendingXpGainQueue?.length || 0) > 0 ||
      !!data.pendingLevelUp ||
      (data.pendingLevelUpQueue?.length || 0) > 0 ||
      (data.pendingToasts?.length || 0) > 0 ||
      !!data.pendingCoinGain ||
      !!queuedCoinGain ||
      !!xpGainData ||
      !!levelUpData ||
      !!coinGainData ||
      isQuestCelebrating ||
      !!seasonCompleteData ||
      !!seasonQueuedRef.current ||
      seasonQueueRef.current.length > 0;
    if (!isSoundBusy() && !hasPendingCelebration) return;
    const delay = isSoundBusy()
      ? Math.min(getSoundBusyRemainingMs() + 40, 250)
      : 250;
    const timer = window.setTimeout(() => setAnimationTick((tick) => tick + 1), delay);
    return () => window.clearTimeout(timer);
  }, [
    animationTick,
    data.pendingXpGain,
    data.pendingXpGainQueue,
    data.pendingLevelUp,
    data.pendingLevelUpQueue,
    data.pendingToasts,
    data.pendingCoinGain,
    queuedCoinGain,
    xpGainData,
    levelUpData,
    coinGainData,
    isQuestCelebrating,
    seasonCompleteData,
    contractCelebrationData,
    contractTick,
  ]);

  // Pazar görevi kutlaması her şeyden önce açılır; diğer animasyonlar
  // contractOpenRef kapanana kadar bekletilir.
  useEffect(() => {
    if (!contractQueuedRef.current || contractOpenRef.current) return;
    if (
      xpGainData ||
      levelUpData ||
      seasonCompleteData ||
      seasonQueuedRef.current ||
      seasonOpenRef.current ||
      questCelebratingRef.current ||
      coinGainData ||
      achievementToasts.length > 0 ||
      isProcessingToastRef.current ||
      isSoundBusy()
    ) return;
    const payload = contractQueuedRef.current;
    contractQueuedRef.current = null;
    contractOpenRef.current = true;
    setContractCelebrationData(payload);
    setAnimationTick((tick) => tick + 1);
    import('../lib/sound').then(({ playMarketContractCompleteSound }) => playMarketContractCompleteSound(payload.rarity));
  }, [contractTick, animationTick, queueTick, xpGainData, levelUpData, seasonCompleteData, isQuestCelebrating, coinGainData, achievementToasts.length]);

  // XP barı tek başına bir katmandır. Başarım bildirimiyle aynı anda
  // görünebilir (kullanıcı istisnası); diğer kutlamalarla binemez.
  useEffect(() => {
    const inBoot = Date.now() - bootStartRef.current < BOOT_RECONCILE_WINDOW_MS;
    if (!data.pendingXpGain) return;
    if (contractCompletionPendingRef.current || contractCelebratingRef.current || contractQueuedRef.current) return;
    if (levelUpData || seasonCompleteData || seasonQueuedRef.current || seasonOpenRef.current || questCelebratingRef.current || coinGainData) return;
    // Aynı anda tek XP barı: sıradaki kazanım öncekinin süresi bitince açılır.
    if (xpGainData || xpGainOpenRef.current) return;
    // Başarım sesi XP barıyla birlikte çalabilir; diğer sesler bitmeden başlamaz.
    if (isSoundBusy() && getSoundBusyKind() !== 'achievement') return;

    // Açılıştaki bayat (persist/hidrasyon) XP'si sessizce atlanır; ama açılıştan
    // SONRA gelen taze XP kazanımları pencere içinde bile gösterilir.
    if (inBoot && bootHadPendingXpRef.current) {
      bootHadPendingXpRef.current = false;
      dispatch({ type: 'CLEAR_XP_GAIN' });
      return;
    }
    bootHadPendingXpRef.current = false;

    dispatch({ type: 'CLEAR_XP_GAIN' });
    if (inBoot) return;
    if (xpTimerRef.current) clearTimeout(xpTimerRef.current);
    xpGainOpenRef.current = true;
    setXpGainData(data.pendingXpGain);
    xpTimerRef.current = setTimeout(() => {
      xpGainOpenRef.current = false;
      setXpGainData(null);
      xpTimerRef.current = null;
      setAnimationTick((tick) => tick + 1);
    }, data.fastCelebrations ? 1900 : XP_OVERLAY_DURATION_MS);
  }, [data.pendingXpGain, data.pendingXpGainQueue, data.fastCelebrations, animationTick, isContractCelebrating, contractTick, levelUpData, seasonCompleteData, isQuestCelebrating, coinGainData, xpGainData]);

  // Seviye modalı; XP kartı, başarım kuyruğu, pazar görevi, sezon ve quest
  // bitmeden açılmaz. Böylece sesler de üst üste binmez.
  useEffect(() => {
    const inBoot = Date.now() - bootStartRef.current < BOOT_RECONCILE_WINDOW_MS;
    if (!data.pendingLevelUp) return;
    if (contractCompletionPendingRef.current || contractCelebratingRef.current || contractQueuedRef.current) return;
    if (xpGainData || data.pendingXpGain || (data.pendingXpGainQueue?.length || 0) > 0 || xpGainOpenRef.current) return;
    if (
      levelUpData ||
      levelUpQueuedRef.current ||
      seasonCompleteData ||
      seasonQueuedRef.current ||
      seasonOpenRef.current ||
      questCelebratingRef.current ||
      (data.pendingToasts?.length || 0) > 0 ||
      achievementToasts.length > 0 ||
      isProcessingToastRef.current ||
      coinGainData ||
      isSoundBusy()
    ) return;

    // Ref'i dispatch'ten ÖNCE işaretle: coin sahnesi aynı commit'te level modalını
    // henüz görmeden açılıp üst üste binmesin.
    levelUpQueuedRef.current = true;
    dispatch({ type: 'CLEAR_LEVELUP' });
    if (inBoot) { levelUpQueuedRef.current = false; return; }
    if (levelUpTimerRef.current) clearTimeout(levelUpTimerRef.current);
    const payload = data.pendingLevelUp;
    const fire = () => {
      // 150ms beklerken bir başarım bildirimi açılmış olabilir; modal onun
      // üstüne binmesin diye ses/bildirim bitene kadar tekrar dene.
      if (isProcessingToastRef.current || achievementToastsRef.current.length > 0 || isSoundBusy()) {
        levelUpTimerRef.current = setTimeout(fire, 250);
        return;
      }
      levelUpTimerRef.current = null;
      levelUpQueuedRef.current = false;
      setLevelUpData(payload);
      if (!levelUpSoundStartedRef.current) { levelUpSoundStartedRef.current = true; import('../lib/sound').then(({ playLevelUpSound }) => playLevelUpSound()); }
      setAnimationTick((tick) => tick + 1);
    };
    levelUpTimerRef.current = setTimeout(fire, 150);
  }, [data.pendingLevelUp, data.pendingXpGain, data.pendingXpGainQueue, xpGainData, animationTick, queueTick, isContractCelebrating, contractTick, levelUpData, seasonCompleteData, isQuestCelebrating, achievementToasts.length, coinGainData]);

  // Coin animasyonu — başarım/level parçaları reducer'da birleşir. Ara parçalar
  // (final=false) tüketilmez; son toplam ancak bildirimler ve seviye zinciri
  // bittikten sonra tek bir animasyonda gösterilir.
  useEffect(() => {
    const payload = data.pendingCoinGain;
    if (!payload || payload.final === false) return;
    dispatch({ type: 'CLEAR_COIN_GAIN' });
    if (Date.now() - bootStartRef.current < BOOT_RECONCILE_WINDOW_MS) return;
    // Aktif coin sahnesinin kendi kapanma timer'ını BURADA iptal ETME.
    // Yeni coin gelince eski timer temizlenirse sahne ekranda kilitli kalır;
    // yeni sahne başlarken coin play effect timer'ı zaten yeniliyor.
    if (coinShowTimerRef.current) clearTimeout(coinShowTimerRef.current);
    // Başarım bildirimi + XP barı bitmeden coin animasyonu başlamaz.
    coinShowTimerRef.current = setTimeout(() => {
      setQueuedCoinGain((prev) => prev
        ? { amount: prev.amount + payload.amount, label: prev.label || payload.label }
        : { amount: payload.amount, label: payload.label });
      coinShowTimerRef.current = null;
    }, DISPLAY_DURATION_MS + 250);
  }, [data.pendingCoinGain]);

  // Seviye kutlaması açıkken coin sahnesi başlamaz; modal zinciri kapanınca
  // biriken toplam tek seferde oynar.
  useEffect(() => {
    if (!queuedCoinGain) return;
    if (coinGainData || coinGainTimerRef.current) return;
    if (
      contractCelebratingRef.current ||
      contractQueuedRef.current ||
      xpGainData ||
      data.pendingXpGain ||
      (data.pendingXpGainQueue?.length || 0) > 0 ||
      levelUpData ||
      levelUpQueuedRef.current ||
      data.pendingLevelUp ||
      data.pendingLevelUpQueue?.length ||
      seasonCompleteData ||
      seasonQueuedRef.current ||
      seasonOpenRef.current ||
      questCelebratingRef.current ||
      questQueuedRef.current ||
      (data.pendingToasts?.length || 0) > 0 ||
      achievementToasts.length > 0 ||
      isProcessingToastRef.current ||
      isSoundBusy()
    ) return;
    setQueuedCoinGain(null);
    if (coinGainTimerRef.current) clearTimeout(coinGainTimerRef.current);
    setCoinGainData({ amount: queuedCoinGain.amount, label: queuedCoinGain.label });
    import('../lib/sound').then(({ playCoinSound }) => playCoinSound());
    // Animasyon 6.2s sürüyor; fade bitmeden katmanı sökmemek için 6.4s bekle.
    coinGainTimerRef.current = setTimeout(() => {
      setCoinGainData(null);
      coinGainTimerRef.current = null;
      setAnimationTick((tick) => tick + 1);
    }, 2600);
  }, [queuedCoinGain, levelUpData, data.pendingLevelUp, data.pendingLevelUpQueue, data.pendingXpGain, data.pendingXpGainQueue, xpGainData, seasonCompleteData, isQuestCelebrating, data.pendingToasts, achievementToasts.length, isContractCelebrating, contractTick, animationTick, queueTick, coinGainData]);

  // Ayna ref'ler: kuyruk etkileri state değişiminden ÖNCE ref okuyabilsin diye
  // her state değişiminde hemen eşitlenir (bileşen sırası: bu etkiler kuyruk
  // etkilerinden ÖNCE tanımlı → ilk turda da tazedir).
  useEffect(() => { levelUpOpenRef.current = !!levelUpData; }, [levelUpData]);
  useEffect(() => { seasonOpenRef.current = !!seasonCompleteData; }, [seasonCompleteData]);
  useEffect(() => { xpGainOpenRef.current = xpGainData !== null; }, [xpGainData]);
  useEffect(() => { questCelebratingRef.current = isQuestCelebrating; }, [isQuestCelebrating]);
  useEffect(() => () => {
    if (toastRetryRef.current) clearTimeout(toastRetryRef.current);
    if (achievementStepTimerRef.current) clearTimeout(achievementStepTimerRef.current);
    if (levelUpTimerRef.current) clearTimeout(levelUpTimerRef.current);
    if (xpTimerRef.current) clearTimeout(xpTimerRef.current);
    if (coinGainTimerRef.current) clearTimeout(coinGainTimerRef.current);
    if (coinShowTimerRef.current) clearTimeout(coinShowTimerRef.current);
    toastRetryQueueRef.current = [];
  }, []);

  // Sezon kutlaması: tam ekran bir kutlama/XP barı açıkken AÇILMAZ; hepsi
  // bitince sırayla kendiliğinden açılır (XP → seviye → sezon önceliği).
  // Birden fazla sezon tamamlanırsa hiçbiri ezilmesin diye gerçek kuyruk tutulur.
  const requestSeasonComplete = useCallback((payload: { seriesTitle: string; season: number }) => {
    // Kapı: tam ekran seviye/kutlama penceresi VEYA görünen başarım bildirimi
    // (sezon modalı kartın üstüne açılıp kaybolmasına yol açmasın).
    if (isSoundBusy() || contractCelebratingRef.current || contractQueuedRef.current || levelUpQueuedRef.current || levelUpOpenRef.current || xpGainOpenRef.current || questCelebratingRef.current || seasonOpenRef.current || seasonCompleteData || coinGainData || queuedCoinGain || achievementToasts.length > 0) {
      if (seasonQueuedRef.current) seasonQueueRef.current.push(payload);
      else seasonQueuedRef.current = payload;
      setAnimationTick((tick) => tick + 1);
    } else setSeasonCompleteData(payload);
  }, [achievementToasts, seasonCompleteData]);
  useEffect(() => {
    if (!seasonQueuedRef.current && seasonQueueRef.current.length > 0) {
      seasonQueuedRef.current = seasonQueueRef.current.shift()!;
    }
    if (!seasonQueuedRef.current) return;
    if (seasonCompleteData || isSoundBusy() || contractCelebratingRef.current || contractQueuedRef.current || levelUpQueuedRef.current || levelUpOpenRef.current || xpGainOpenRef.current || questCelebratingRef.current || seasonOpenRef.current || coinGainData || queuedCoinGain || achievementToasts.length > 0) return;
    const payload = seasonQueuedRef.current;
    seasonQueuedRef.current = seasonQueueRef.current.length > 0 ? seasonQueueRef.current.shift()! : null;
    setSeasonCompleteData(payload);
  }, [seasonCompleteData, xpGainData, levelUpData, isQuestCelebrating, achievementToasts, isContractCelebrating, contractTick, animationTick]);

  useEffect(() => {
    const queue = data.pendingToasts || []; if (queue.length === 0 || isSoundBusy() || contractCompletionPendingRef.current || contractCelebratingRef.current || contractQueuedRef.current || data.pendingXpGain || (data.pendingXpGainQueue?.length || 0) > 0 || xpGainData || xpGainOpenRef.current || levelUpData || levelUpOpenRef.current || seasonCompleteData || seasonQueuedRef.current || seasonOpenRef.current || isProcessingToastRef.current || questCelebratingRef.current || coinGainData) return;
    // Açılış anındaki bayat kuyruk (bulut/hidrasyon) sessizce tüketilir; açılıştan
    // SONRA eklenen taze başarımlar pencere içinde bile mutlaka gösterilir.
    const headKey = `${queue[0].achievementId}:${queue[0].tier}`;
    const bootKeys = bootPendingToastKeysRef.current;
    if (Date.now() - bootStartRef.current < BOOT_RECONCILE_WINDOW_MS && bootKeys && bootKeys.has(headKey)) {
      bootKeys.delete(headKey);
      dispatch({ type: 'CONSUME_NEXT_TOAST' });
      dispatch({ type: 'CLEAR_LEVEL_UP_QUEUE' });
      return;
    }
    isProcessingToastRef.current = true; const nextAchievement = queue[0], remainingCount = queue.length - 1; const comboText = remainingCount > 0 ? ` (+${remainingCount} Sırada)` : '';
    showAchievementToast({ achievementName: `${nextAchievement.name}${comboText}`, achievementId: nextAchievement.achievementId, tier: nextAchievement.tier, icon: nextAchievement.icon, description: nextAchievement.description });
    import('../lib/sound').then(({ playAchievementSound }) => playAchievementSound()); dispatch({ type: 'CONSUME_NEXT_TOAST' });
    if (achievementStepTimerRef.current) clearTimeout(achievementStepTimerRef.current);
    achievementStepTimerRef.current = setTimeout(() => {
      achievementStepTimerRef.current = null;
      isProcessingToastRef.current = false;
      setQueueTick((t) => t + 1);
    }, QUEUE_STEP_DURATION_MS);
  }, [data.pendingToasts, data.pendingXpGain, data.pendingXpGainQueue, xpGainData, levelUpData, seasonCompleteData, queueTick, showAchievementToast, isQuestCelebrating, isContractCelebrating, contractTick, animationTick, coinGainData]);

  const dismissToast = useCallback((id: string) => { setToasts({ type: 'remove', id }); }, []);
  const showToast = useCallback((message: string, type: ToastItem['type'] = 'success', options?: ToastOptions) => {
    // SIRA: yalnızca TAM EKRAN kutlamalar (seviye/sezon/görev) açıksa/beke-
    // leniyorsa ertelenir (modal altında kaybolmasın) → 400ms aralıkla dener.
    // Başarım bildirimleri artık ERTELENMEZ: stackOffset ile üstüne kaydırılır.
    // Her çağrı kuyruğa girer; arka arkaya gelen hiçbir toast atlanmaz/ezilmez.
    toastRetryQueueRef.current.push({ message, type, options });
    const attempt = () => {
      if (toastRetryRef.current) return;
      while (toastRetryQueueRef.current.length > 0) {
        if (isSoundBusy() || contractCelebratingRef.current || contractQueuedRef.current || levelUpQueuedRef.current || levelUpOpenRef.current || seasonOpenRef.current || seasonQueuedRef.current || questCelebratingRef.current) {
          toastRetryRef.current = setTimeout(() => {
            toastRetryRef.current = null;
            attempt();
          }, 400);
          return;
        }
        const item = toastRetryQueueRef.current.shift()!;
        const defaultDuration = item.type === 'warning' || item.type === 'error' ? 5000 : 3000;
        const toast: ToastItem = {
          id: uid(),
          message: item.message,
          type: item.type,
          action: item.options?.action,
          duration: item.options?.duration ?? (item.options?.action ? 6000 : defaultDuration),
        };
        setToasts({ type: 'add', toast });
      }
    };
    attempt();
  }, []);
  /* =======================================================================
     SENKRON — revizyon tabanlı protokol (src/lib/syncEngine.ts)
     Tek yazma yolu `sync_commit`, tek okuma yolu `sync_get_state`'tir.
     Otomatik birleştirme YOKTUR; `merge` yalnız kullanıcı seçimindedir.
     ======================================================================= */
  const syncMetaStore = useMemo<SyncMetaStore>(() => ({
    getLastSyncedHash: (agentId: string) => {
      try { return localStorage.getItem(`sinevia_last_synced_hash:${agentId}`); } catch { return null; }
    },
    setLastSyncedHash: (agentId: string, hash: string | null) => {
      try {
        if (hash) localStorage.setItem(`sinevia_last_synced_hash:${agentId}`, hash);
        else localStorage.removeItem(`sinevia_last_synced_hash:${agentId}`);
      } catch { /* kota / gizli mod */ }
    },
  }), []);

  /** Motorun indirdiği/commit ettiği kanonik kaydı yerel state'e uygular. */
  function applySyncedState(state: AppStateV3, source: 'download' | 'upload') {
    // Yükleme yolu yalnızca commit onayıdır: buluttan gelen eski quest kopyası
    // canlı seçimi EZMEMELİ. İndirmede ise bulut kaydı bilinçli olarak uygulanır.
    let canonical = state;
    if (source === 'upload') {
      const liveQuests = readValidQuestState();
      if (liveQuests != null) {
        canonical = { ...state, quests: normalizeQuestStateValue(liveQuests) };
      }
    }
    lastV3Ref.current = canonical;
    skipUpdatedAtBumpRef.current = true;
    if (source === 'download') {
      writeQuestState(canonical.quests);
    }
    const view = toLegacyCoreView(canonical) as unknown as ExtendedAppData;
    dataRef.current = view;
    dispatch({
      type: 'REPLACE_FROM_CLOUD_STORAGE',
      data: view,
      questData: source === 'download' ? canonical.quests : undefined,
    });
    void saveStateV3Immediate(canonical, { backup: true });
  }

  /** Kanonik kopyaya canlı localStorage görev state'ini bindir. */
  function withLiveQuests(state: AppStateV3): AppStateV3 {
    const liveQuests = readValidQuestState();
    if (liveQuests == null) return state;
    const quests = normalizeQuestStateValue(liveQuests);
    if (sameQuestState(state.quests, quests)) return state;
    return { ...state, quests, updatedAt: new Date().toISOString() };
  }

  const syncEngine = useMemo<SyncEngine>(() => {
    const engine = createSyncEngine({
      client: createSupabaseSyncClient(supabase as unknown as SyncRpcClient, {
        supabaseUrl: SUPABASE_URL,
        deviceId: readDeviceId(),
      }),
      deviceId: readDeviceId(),
      getState: () => {
        const base = lastV3Ref.current;
        if (base) return withLiveQuests(base);
        return fromLegacyCore(dataRef.current, null, {
          quests: readValidQuestState(),
          extras: readLegacyExtras(),
          updatedAt: new Date().toISOString(),
        });
      },
      setState: applySyncedState,
      meta: syncMetaStore,
    });
    return engine;
  }, [syncMetaStore]);

  // Görev değişikliklerini kanonik V3 kopyasına ANINDA yansıt. Bu event
  // QuestContext tarafından localStorage yazımından hemen sonra gönderilir.
  useEffect(() => {
    const onQuestsChanged = () => {
      if (localStorage.getItem('sinevia_zero_reset') === '1') return;
      const previous = lastV3Ref.current;
      if (!previous) return;
      const liveQuests = readValidQuestState();
      if (liveQuests == null) return;
      const quests = normalizeQuestStateValue(liveQuests);
      if (sameQuestState(previous.quests, quests)) return;
      const next: AppStateV3 = { ...previous, quests, updatedAt: new Date().toISOString() };
      lastV3Ref.current = next;
      skipUpdatedAtBumpRef.current = true;
      saveStateV3(next);
    };
    window.addEventListener('sinevia-quests-changed', onQuestsChanged);
    return () => window.removeEventListener('sinevia-quests-changed', onQuestsChanged);
  }, []);

  function handleSyncResult(result: SyncResult, manual = false) {
    switch (result.status) {
      case 'conflict':
        if (!cloudConflictRef.current) {
          cloudConflictRef.current = result.conflict;
          setCloudConflict(result.conflict);
          showToast('Cihaz ve bulut kaydı çakıştı; hangi verinin kullanılacağını seç.', 'warning');
        }
        setSyncStatus('synced');
        return;
      case 'cloud-loaded':
        setSyncStatus('synced');
        if (manual) showToast('Bulut kaydındaki veriler bu cihaza yüklendi.', 'success');
        return;
      case 'local-uploaded':
        setSyncStatus('synced');
        if (manual) showToast('Bu cihazdaki veriler buluta yüklendi.', 'success');
        return;
      case 'up-to-date':
        setSyncStatus('synced');
        if (manual) showToast('Cihaz ve bulut zaten eşit.', 'info');
        return;
      case 'error':
      default:
        setSyncStatus('error');
        if (manual) {
          showToast(
            result.status === 'error' && result.error.code === 'network'
              ? 'Buluta ulaşılamadı; bu cihazdaki veriler korunuyor.'
              : 'Eşitleme tamamlanamadı; bu cihazdaki veriler korunuyor.',
            'error',
          );
        }
        return;
    }
  }

  /** Karar matrisini çalıştırır (getRemote → karar → gerekirse commit). */
  const runSync = useCallback(async (manual = false) => {
    const agentId = dataRef.current.agentId;
    let zeroReset = false;
    try { zeroReset = localStorage.getItem('sinevia_zero_reset') === '1'; } catch { /* gizli mod */ }
    const gate = shouldRunSync({
      hydrated,
      agentId,
      trusted: hydrationTrustedRef.current,
      approvalPending: syncApprovalPendingRef.current,
      deferred: syncDeferredRef.current,
      conflictPending: Boolean(cloudConflictRef.current),
      zeroReset,
    }, manual);
    if (!gate || !agentId) return;
    if (syncInFlightRef.current) return;

    if (!lastV3Ref.current) {
      lastV3Ref.current = fromLegacyCore(dataRef.current, null, {
        quests: readValidQuestState(),
        extras: readLegacyExtras(),
        updatedAt: new Date().toISOString(),
      });
    }

    syncInFlightRef.current = true;
    setSyncStatus('syncing');
    try {
      const result = await syncEngine.sync(agentId);
      handleSyncResult(result, manual);
    } catch (error) {
      // Sessiz yutma yok: teşhis için konsola yaz (kullanıcıya toast spam'i yok).
      console.error('[sync] bulut eşitleme hatası:', error);
      setSyncStatus('error');
    } finally {
      syncInFlightRef.current = false;
    }
  }, [hydrated, syncEngine]);

  /**
   * Çakışma diyaloğu seçimi. 'merge' YALNIZ burada, açık kullanıcı seçimiyle
   * çalışır; varsayılan (X/ESC) 'later' → hiçbir veri değişmez.
   */
  const resolveCloudConflict = useCallback(async (choice: ConflictChoice) => {
    const agentId = dataRef.current.agentId;
    if (!agentId) return;
    cloudConflictRef.current = null;
    setCloudConflict(null);
    syncApprovalPendingRef.current = false;

    if (choice === 'later') {
      syncDeferredRef.current = true;
      syncEngine.clearPendingConflict();
      showToast('Eşitleme ertelendi; sayfayı yenilediğinde tekrar sorulacak. Veriler korunuyor.', 'info');
      return;
    }

    setSyncStatus('syncing');
    try {
      const result = await syncEngine.resolveConflict(agentId, choice);
      handleSyncResult(result, true);
    } catch {
      setSyncStatus('error');
      showToast('Seçim uygulanamadı; bu cihazdaki veriler korunuyor.', 'error');
    }
  }, [showToast, syncEngine]);

  // Otomatik senkron: GERÇEK İÇERİK değiştiğinde 30 saniyelik "sessizlik"
  // sayacı başlar. Sayaç dolmadan yeni bir değişiklik olursa sayaç SIFIRLANIR
  // ve yeniden 30 sn sayar; 30 boyunca hiç değişiklik olmazsa buluta kayıt
  // gider. İçerik hash'i DEĞİŞMEMİŞSE zamanlayıcı hiç kurulmaz — saat/tema
  // gibi zarf farkları ve render gâyaliğinin hiçbiri senkron tetiklemez.
  // Zamana bağlı periyodik senkron ve sekme görünür/odak tetikleyicileri YOK.
  const runSyncRef = useRef(runSync);
  runSyncRef.current = runSync;
  const lastAutoSyncHashRef = useRef<string | null>(null);
  useEffect(() => {
    if (!hydrated || !data.agentId || !hydrationTrustedRef.current) return;
    const hash = makeContentHash(lastV3Ref.current ?? data);
    if (!hash || hash === lastAutoSyncHashRef.current) return;
    const timer = window.setTimeout(() => {
      void runSyncRef.current();
      lastAutoSyncHashRef.current = hash;
    }, CLOUD_SYNC_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [data, hydrated]);

  // İlk hidrasyondan hemen sonra bir kez dene (açılış kontrolü).
  useEffect(() => {
    if (!hydrated) return;
    void runSync();
  }, [hydrated, runSync]);

  // DEPOLAMA HATASI — localStorage kotası dolarsa veya IndexedDB yazımı başarısız
  // olursa sessiz kalmak yerine kullanıcıyı uyar (5 dakikada en fazla bir kez).
  const storageWarnedAtRef = useRef(0);
  useEffect(() => {
    setStorageErrorHandler(() => {
      const now = Date.now();
      if (now - storageWarnedAtRef.current < 5 * 60 * 1000) return;
      storageWarnedAtRef.current = now;
      showToast('Veriler kaydedilemedi. Hafıza dolu olabilir; lütfen Ayarlar > Veri Yönetimi bölümünden yedek alın.', 'warning');
    });
    return () => setStorageErrorHandler(null);
  }, [showToast]);

  const toggleLockedNames = useCallback(() => dispatch({ type: 'TOGGLE_LOCKED_NAMES' }), []);
  const toggleBadgeDetails = useCallback(() => dispatch({ type: 'TOGGLE_BADGE_DETAILS' }), []);
  const toggleReducedMotion = useCallback(() => dispatch({ type: 'TOGGLE_REDUCED_MOTION' }), []);
  const toggleFastCelebrations = useCallback(() => dispatch({ type: 'TOGGLE_FAST_CELEBRATIONS' }), []);
  const toggleNotifications = useCallback((enabled: boolean) => {
    rememberNotificationPrefs({ notificationsEnabled: enabled });
    dispatch({ type: 'TOGGLE_NOTIFICATIONS', enabled });
  }, []);
  const toggleShareWatched = useCallback((enabled: boolean) => dispatch({ type: 'TOGGLE_SHARE_WATCHED', enabled }), []);
  const toggleSharePastWatched = useCallback((enabled: boolean) => {
    dispatch({ type: 'TOGGLE_SHARE_PAST_WATCHED', enabled });
    const from = enabled ? 'watched_hidden' : 'watched';
    const to = enabled ? 'watched' : 'watched_hidden';
    supabase.from('network_logs').update({ action_type: to }).eq('agent_id', data.agentId).eq('action_type', from)
      .then(({ error }: { error: any }) => { if (error) { console.error(error); showToast('Eski izleme kayıtları güncellenemedi!', 'warning'); } });
  }, [data.agentId, showToast]);
  const toggleSpecificNotification = useCallback((key: 'notifyMessages' | 'notifyFriendRequests' | 'notifyLists', enabled: boolean) => {
    rememberNotificationPrefs({ [key]: enabled });
    dispatch({ type: 'TOGGLE_SPECIFIC_NOTIFICATION', key, enabled });
  }, []);
  const setNickname = useCallback((nickname: string) => { dispatch({ type: 'SET_NICKNAME', nickname }); showToast('Kullanıcı adı güncellendi!', 'success'); }, [showToast]);
  
  const recoverIdentity = useCallback(async (
    agentId: string,
    recoveryKey: string,
    nickname: string,
    opts?: { keepExistingRecoveryKey?: boolean }
  ): Promise<boolean> => {
    try {
      const client = createSupabaseSyncClient(supabase as unknown as SyncRpcClient, {
        supabaseUrl: SUPABASE_URL,
        deviceId: readDeviceId(),
      });
      const remote = await client.getRemote(agentId);
      if (!remote) {
        showToast('Bulut yedeği bulunamadı; kimlik değiştirilmedi.', 'error');
        return false;
      }

      const keyToStore = opts?.keepExistingRecoveryKey
        ? (data.recoveryKey || recoveryKey)
        : recoveryKey;

      // Buluttan gelen kayıt BİREBİR uygulanır; XP yeniden hesaplanmaz.
      const state: AppStateV3 = {
        ...remote.payload,
        schemaVersion: 3,
        ownerAgentId: agentId,
        revision: remote.revision,
        deviceId: remote.payload.deviceId || readDeviceId(),
        updatedAt: remote.payload.updatedAt || new Date().toISOString(),
        settings: {
          ...remote.payload.settings,
          nickname: nickname || remote.payload.settings?.nickname,
        },
        // recoveryKey cihaza özeldir ve V3'te yerel `legacy` torbasında taşınır.
        legacy: {
          ...(remote.payload.legacy ?? {}),
          core: {
            ...((remote.payload.legacy?.core as Record<string, unknown> | undefined) ?? {}),
            recoveryKey: keyToStore,
          },
        },
      };

      dispatch({ type: 'RECOVER_IDENTITY', agentId, recoveryKey: keyToStore, nickname });
      applySyncedState(state, 'download');
      syncMetaStore.setLastSyncedHash(agentId, makeSaveHash(state));
      syncDeferredRef.current = false;
      syncApprovalPendingRef.current = false;
      cloudConflictRef.current = null;
      showToast('Kimlik ve tüm kütüphane buluttan yüklendi!', 'success');
      return true;
    } catch {
      // Sessiz: kimlik değişmedi, çağıran taraf hata mesajı gösterir.
    }

    showToast('Bulut yedeği bulunamadı; kimlik değiştirilmedi.', 'error');
    return false;
  }, [data.recoveryKey, showToast, syncMetaStore]);

  /** Ağ hesabına giriş yapıldıktan sonra kimliği ağ hesabına geçirir. */
  const adoptNetworkIdentity = useCallback(
    (agentId: string, nickname: string) =>
      recoverIdentity(agentId, '', nickname, { keepExistingRecoveryKey: true }),
    [recoverIdentity]
  );

  // AÇILIŞ UZLAŞTIRMASI — Oturumdaki ağ hesabı ile cihazdaki kimlik ayrışmışsa
  // (önceki giriş yarıda kaldıysa) sessizce düzelt. Böylece arkadaşlar,
  // mesajlar ve akış yanlış hesap için yüklenmez.
  useEffect(() => {
    if (!hydrated || !hydrationTrustedRef.current || !data.agentId) return;
    if (identityReconciledRef.current) return;
    identityReconciledRef.current = true;

    let cancelled = false;
    (async () => {
      try {
        // Sonsuz yenileme koruması: 20 saniye içinde ikinci kez deneme.
        const guardKey = 'sinevia_identity_reconcile_at';
        try {
          const lastAttempt = Number(sessionStorage.getItem(guardKey) || 0);
          if (Date.now() - lastAttempt < 20000) return;
          sessionStorage.setItem(guardKey, String(Date.now()));
        } catch { /* gizli mod */ }

        const me = await networkGetMe();
        if (!me || cancelled || !me.agent_id || me.agent_id === data.agentId) return;
        const adopted = await adoptNetworkIdentity(me.agent_id, me.username);
        // Yalnızca kimlik gerçekten diske/state'e uygulandıysa yenile.
        if (adopted && !cancelled && dataRef.current?.agentId === me.agent_id) {
          window.location.reload();
        }
      } catch {
        // Sessiz: bir sonraki açılışta yeniden denenir.
      }
    })();

    return () => { cancelled = true; };
  }, [hydrated, data.agentId, adoptNetworkIdentity]);
  
  const updateShowcase = useCallback((showcase: ShowcaseItem[]) => { dispatch({ type: 'SET_SHOWCASE', showcase }); showToast('Profil vitrinin güncellendi!', 'success'); }, [showToast]);

  // Yarım Bırakma (DNF) — yarım bırakma ve geri diriltme.
  const abandonMedia = useCallback((mediaType: 'movie' | 'series', id: string, opts?: { abandonedAt?: string; progress?: AbandonedProgress; reasons?: string[]; note?: string }) => {
    dispatch({ type: 'ABANDON_MEDIA', mediaType, id, abandonedAt: opts?.abandonedAt, progress: opts?.progress, reasons: opts?.reasons, note: opts?.note });
    showToast('🪦 Yarım Bırakma kaydedildi — "Yarım Bırakılanlar" mezarlığına eklendi', 'success');
  }, [showToast]);
  const reviveMedia = useCallback((mediaType: 'movie' | 'series', id: string) => {
    dispatch({ type: 'REVIVE_MEDIA', mediaType, id });
    showToast('⏱️ Operasyon devam ediyor — yarım bırakma geri alındı', 'info');
  }, [showToast]);
  // Kör kalibrasyon düellosu (sonuç modal içinde gösterilir — ekstra bildirim yok).
  const resolveDuel = useCallback((winnerId: string, loserId: string, mediaType?: 'movie' | 'series') => {
    dispatch({ type: 'RESOLVE_DUEL', winnerId, loserId, mediaType });
  }, []);
  const resolveDuelTie = useCallback((firstId: string, secondId: string, mediaType?: 'movie' | 'series') => {
    dispatch({ type: 'RESOLVE_DUEL_TIE', firstId, secondId, mediaType });
  }, []);
  const skipDuel = useCallback((aId: string, bId: string, mediaType: 'movie' | 'series') => {
    dispatch({ type: 'SKIP_DUEL', aId, bId, mediaType });
  }, []);
  const setDuelRounds = useCallback((rounds: number) => {
    dispatch({ type: 'SET_DUEL_ROUNDS', rounds });
  }, []);
  const applyCalibrationSuggestion = useCallback((id: string, newRating: number) => {
    dispatch({ type: 'APPLY_CALIBRATION_SUGGESTION', id, newRating: roundHalfRating(newRating) });
    showToast('⚖️ Puan kalibre edildi', 'success');
  }, [showToast]);
  const setExternalActions = useCallback((actions: ExternalActionTemplate[]) => {
    dispatch({ type: 'SET_EXTERNAL_ACTIONS', actions });
  }, []);

  const addMovie = useCallback((title: string, year: string, genres: string[], collectionId: string | null, runtime?: number, posterUrl?: string | null, overview?: string, tmdbId?: number, imdbId?: string, watchProviders?: WatchProvider[], extra?: MovieExtraData): boolean => {
    if (data.movies.some((m) => normalize(m.title) === normalize(title))) { showToast('Bu film zaten listede var!', 'warning'); return false; }
    dispatch({ type: 'ADD_MOVIE', movie: { id: uid(), title: title.trim(), year: year.trim(), genres, collectionId, inPastQueue: Boolean(extra?.inPastQueue), runtime, posterUrl: posterUrl || undefined, overview: overview || undefined, tmdbId, imdbId, watchProviders, directors: extra?.directors, cast: extra?.cast, studios: extra?.studios, keywords: extra?.keywords, originalLanguage: extra?.originalLanguage, watched: false, isPastWatch: false, rating: null, note: '', watchedAt: null, startedAt: null, actualRuntime: null, addedAt: new Date().toISOString() } }); showToast('Film eklendi'); return true;
  }, [data.movies, showToast]);

  const startWatchingMovie = useCallback((id: string, silent = false) => {
    const movie = data.movies.find((m) => m.id === id); if (!movie || movie.watched || movie.startedAt) return;
    const anotherActive = data.movies.find((m) => !m.watched && m.id !== id && m.startedAt);
    if (anotherActive) { if (!silent) showToast(`⛔ Sayaç Engelleyici: Şu anda "${anotherActive.title}" için sayaç zaten açık!`, 'warning'); return; }
    dispatch({ type: 'START_WATCHING_MOVIE', id, startedAt: new Date().toISOString() }); showToast(`⏳ "${movie.title}" için geri sayım başladı!`, 'info');
  }, [data.movies, showToast]);

  const togglePauseWatchingMovie = useCallback((id: string) => {
    const movie = data.movies.find((m) => m.id === id); if (!movie || !movie.startedAt) return; const info = getMovieTimerInfo(movie);
    if (info.isPaused) { const resumedStart = new Date(Date.now() - info.elapsedSec * 1000).toISOString(); dispatch({ type: 'START_WATCHING_MOVIE', id, startedAt: resumedStart }); showToast('▶️ Geri sayım devam ediyor', 'info'); } 
    else { dispatch({ type: 'START_WATCHING_MOVIE', id, startedAt: `PAUSED:${info.elapsedSec}` }); showToast('⏸️ Geri sayım duraklatıldı', 'warning'); }
  }, [data.movies, showToast]);

  const cancelWatchingMovie = useCallback((id: string) => { dispatch({ type: 'CANCEL_WATCHING_MOVIE', id }); showToast('İzleme sayacı iptal edildi', 'info'); }, [showToast]);
  const canRateMovieWithTimer = useCallback((id: string): boolean => { const movie = data.movies.find((m) => m.id === id); if (!movie || !movie.startedAt) return true; const info = getMovieTimerInfo(movie); if (!info.canRateWithTimer) { showToast(`⛔ Henüz ${info.elapsedMins} dk geçti! En az ${info.minRequiredMins} dk geçmeli.`, 'error'); return false; } return true; }, [data.movies, showToast]);

  const watchMovie = useCallback((id: string, rating: number, note: string, detailedRating?: Record<string, number>, reviewTags?: string[], isPastWatch?: boolean) => {
    const movie = data.movies.find((m) => m.id === id); if (!movie) return;
    const finalIsPastWatch = isPastWatch !== undefined ? isPastWatch : Boolean(movie.isPastWatch || movie.inPastQueue);
    const now = new Date().toISOString(); const info = getMovieTimerInfo(movie); let actualRuntime = info.maxMins;
    if (!finalIsPastWatch && movie.startedAt && info.canRateWithTimer) { actualRuntime = Math.min(Math.max(1, info.elapsedMins), info.maxMins); }
    
    const isSpoiler = note.toLowerCase().includes('[spoiler]') || note.toLowerCase().includes('#spoiler');
    
    dispatch({ type: 'WATCH_MOVIE', id, rating, detailedRating, reviewTags, note, watchedAt: now, actualRuntime, isPastWatch: finalIsPastWatch, historyItem: { id: uid(), itemId: movie.id, kind: 'movie', type: 'movie', title: movie.title, rating, detailedRating, reviewTags, note, watchedAt: now, isPastWatch: finalIsPastWatch, startedAt: finalIsPastWatch ? null : (movie.startedAt || null), actualRuntime, originalRuntime: info.maxMins, genres: movie.genres, year: movie.year, ...(movie.rating === null ? { originalRating: rating } : {}) } });
    
    if (!finalIsPastWatch && data.shareWatchedInFeed !== false) {
      const row = {
        id: uid(), agent_id: data.agentId, action_type: 'watched', item_id: movie.id, item_type: 'movie',
        item_title: movie.title, item_poster: movie.posterUrl || null, rating: rating, note: note || '',
        genres: movie.genres, review_tags: reviewTags || [], is_spoiler: isSpoiler, created_at: now
      };
      withRetry(() => supabase.from('network_logs').insert([row]).then(({ error }: { error: any }) => { if (error) throw error; }))
        .catch(() => { enqueueLogOp({ id: row.id, kind: 'insert', row, createdAt: Date.now() }); });
    }
    if (finalIsPastWatch) showToast(`"${movie.title}" puanlandı ve Geçmiş'e eklendi`, 'info'); else if (movie.startedAt && actualRuntime < info.maxMins) showToast(`Film ${actualRuntime} dk'da bitti! (${info.maxMins - actualRuntime} dk kazandın ⚡)`, 'success');
    // PREMIUM RİTÜEL: puanlama arp sesi (stereo, kısa)
    import('../lib/sound').then(({ playRatingArpSound }) => playRatingArpSound());
  }, [data.movies, data.agentId, data.shareWatchedInFeed, showToast]);

  const startRewatchingMovie = useCallback((id: string, fromPast = false, silent = false) => {
    const movie = data.movies.find((m) => m.id === id); if (!movie || movie.rewatchStartedAt) return;
    if (!fromPast) {
      const cd = getRewatchCooldown(data.history, id, Date.now(), data.archivedStats);
      if (!cd.canRewatch) {
        if (!silent) {
          const lastMs = cd.lastWatchedAt ? new Date(cd.lastWatchedAt).getTime() : NaN;
          const daysAgo = Number.isFinite(lastMs) ? Math.max(0, Math.round((Date.now() - lastMs) / (24 * 60 * 60 * 1000))) : null;
          const source = cd.fromArchive ? ' (arşiv kaydı)' : '';
          const reason = daysAgo !== null ? ` Son izleme ${daysAgo} gün önce${source}.` : '';
          showToast(`⛔ Tekrar izlemek için ${formatRewatchRemaining(cd.remainingMs)} daha beklemelisin.${reason}`, 'warning');
        }
        return;
      }
    }
    // Sadece GERÇEKTEN açık sayaçlar: izlenmemiş filmlerin normal sayacı veya
    // izlenmiş filmlerin aktif tekrar izleme sayacı. İzlenmiş bir filmde kalan
    // eski startedAt artık sayılmaz.
    const anotherActive = data.movies.find((m) => m.id !== id && ((!m.watched && m.startedAt) || m.rewatchStartedAt));
    if (anotherActive) { if (!silent) showToast(`⛔ Şu anda "${anotherActive.title}" için sayaç zaten açık!`, 'warning'); return; }
    dispatch({ type: 'START_REWATCH_MOVIE', id, startedAt: new Date().toISOString() });
    showToast(`🔁 "${movie.title}" tekrar izleme sayacı başladı!`, 'info');
  }, [data.movies, data.history, data.archivedStats, showToast]);

  const togglePauseRewatchingMovie = useCallback((id: string) => {
    const movie = data.movies.find((m) => m.id === id); if (!movie || !movie.rewatchStartedAt) return;
    const info = getRewatchTimerInfo(movie);
    if (info.isPaused) { dispatch({ type: 'START_REWATCH_MOVIE', id, startedAt: new Date(Date.now() - info.elapsedSec * 1000).toISOString() }); showToast('▶️ Tekrar izleme sayacı devam ediyor', 'info'); }
    else { dispatch({ type: 'START_REWATCH_MOVIE', id, startedAt: `PAUSED:${info.elapsedSec}` }); showToast('⏸️ Tekrar izleme sayacı duraklatıldı', 'warning'); }
  }, [data.movies, showToast]);

  const cancelRewatchingMovie = useCallback((id: string) => { dispatch({ type: 'CANCEL_REWATCH_MOVIE', id }); showToast('Tekrar izleme sayacı iptal edildi', 'info'); }, [showToast]);

  const canRateRewatchWithTimer = useCallback((id: string): boolean => {
    const movie = data.movies.find((m) => m.id === id); if (!movie || !movie.rewatchStartedAt) return true;
    const info = getRewatchTimerInfo(movie);
    if (!info.canRateWithTimer) { showToast(`⛔ Henüz ${info.elapsedMins} dk geçti! En az ${info.minRequiredMins} dk geçmeli.`, 'error'); return false; }
    return true;
  }, [data.movies, showToast]);

  const rewatchMovie = useCallback((id: string, rating: number, note: string, detailedRating?: Record<string, number>, reviewTags?: string[]) => {
    const movie = data.movies.find((m) => m.id === id); if (!movie) return;
    const info = getRewatchTimerInfo(movie);
    // Sayaç opsiyonel: başlatılmadıysa süre zorunluluğu yok.
    if (movie.rewatchStartedAt && !info.canRateWithTimer) { showToast(`⛔ Henüz ${info.elapsedMins} dk geçti! En az ${info.minRequiredMins} dk geçmeli.`, 'error'); return; }
    const now = new Date().toISOString();
    const actualRuntime = movie.rewatchStartedAt
      ? Math.min(Math.max(1, info.elapsedMins), info.maxMins)
      : info.maxMins;
    const movieRecords = data.history.filter((h) => h.kind === 'movie' && h.itemId === id);
    const first = [...movieRecords].sort((a, b) => a.watchedAt.localeCompare(b.watchedAt))[0];
    const previousWatch = [...movieRecords].sort((a, b) => b.watchedAt.localeCompare(a.watchedAt))[0];
    // Önceki izlemenin puanı: canlı son kayıt → kütüphane puanı (arşivlenmiş
    // ilk izlemede film üzerindeki güncel puan tek referanstır).
    const previousWatchRating = previousWatch?.rating ?? movie.rating ?? undefined;
    const previousWatchAt = previousWatch?.watchedAt ?? movie.watchedAt;
    // Orijinal kayıt arşivlenmişse canlı geçmişte bulunmaz; film üzerindeki
    // `firstHistoryId` ve kütüphane `isPastWatch` bayrağı bu durumu taşır.
    const fromPast = Boolean(movie.isPastWatch) || (!movieRecords.some((h) => !h.isPastWatch) && movieRecords.some((h) => h.isPastWatch));
    const isSpoiler = note.toLowerCase().includes('[spoiler]') || note.toLowerCase().includes('#spoiler');

    dispatch({ type: 'WATCH_MOVIE', id, rating, detailedRating, reviewTags, note, watchedAt: now, actualRuntime, isPastWatch: false, isRewatch: true, rewatchedFromPast: fromPast, historyItem: { id: uid(), itemId: movie.id, kind: 'movie', type: 'movie', title: movie.title, rating, detailedRating, reviewTags, note, watchedAt: now, isPastWatch: false, startedAt: null, actualRuntime, originalRuntime: info.maxMins, genres: movie.genres, year: movie.year, isRewatch: true, rewatchOfId: movie.firstHistoryId ?? first?.id, watchNumber: (movie.rewatchCount || 0) + 1, rewatchedFromPast: fromPast, previousWatchRating, previousWatchAt } });

    if (data.shareWatchedInFeed !== false) {
      const row = {
        id: uid(), agent_id: data.agentId, action_type: 'watched', item_id: movie.id, item_type: 'movie',
        item_title: movie.title, item_poster: movie.posterUrl || null, rating, note: note || '',
        genres: movie.genres, review_tags: reviewTags || [], is_spoiler: isSpoiler, created_at: now
      };
      withRetry(() => supabase.from('network_logs').insert([row]).then(({ error }: { error: any }) => { if (error) throw error; }))
        .catch(() => { enqueueLogOp({ id: row.id, kind: 'insert', row, createdAt: Date.now() }); });
    }
    showToast(`🔁 "${movie.title}" tekrar izleme kaydedildi`, 'success');
    import('../lib/sound').then(({ playRatingArpSound }) => playRatingArpSound());
  }, [data.movies, data.history, data.agentId, data.shareWatchedInFeed, showToast]);

  const updateHistoryRating = useCallback((historyId: string, rating: number, note: string, detailedRating?: Record<string, number>, reviewTags?: string[], isPastWatch?: boolean) => { dispatch({ type: 'UPDATE_HISTORY_RATING', historyId, rating, note, detailedRating, reviewTags, isPastWatch }); showToast('Puan güncellendi'); import('../lib/sound').then(({ playRatingArpSound }) => playRatingArpSound()); }, [showToast]);

  const addSeries = useCallback((title: string, genres: string[], seasons: number[], posterUrl?: string | null, overview?: string, tmdbId?: number, year?: string, imdbId?: string, watchProviders?: WatchProvider[], extra?: SeriesExtraData, episodeRuntime?: number): boolean => {
    if (data.removedSeriesTitles.some((t) => normalize(t) === normalize(title))) { showToast('Daha önce tamamlandı!', 'warning'); return false; }
    if (data.series.some((s) => normalize(s.title) === normalize(title))) { showToast('Bu dizi zaten listede var!', 'warning'); return false; }
    const episodes: Episode[] = []; seasons.forEach((epCount, s) => { for (let e = 1; e <= epCount; e++) episodes.push({ id: uid(), season: s + 1, episode: e, watched: false, rating: null, note: '', watchedAt: null, runtime: episodeRuntime || undefined }); });
    dispatch({ type: 'ADD_SERIES', series: { id: uid(), title: title.trim(), genres, episodes, posterUrl: posterUrl || undefined, overview: overview || undefined, tmdbId, year, imdbId, watchProviders, creators: extra?.creators, cast: extra?.cast, studios: extra?.studios, keywords: extra?.keywords, originalLanguage: extra?.originalLanguage, episodeRuntime: episodeRuntime || undefined, addedAt: new Date().toISOString() } }); showToast('Dizi eklendi'); return true;
  }, [data.series, data.removedSeriesTitles, showToast]);

  const watchEpisode = useCallback((seriesId: string, episodeId: string, rating: number, note: string, detailedRating?: Record<string, number>, reviewTags?: string[]) => {
    const series = data.series.find((s) => s.id === seriesId); if (!series) return; const ep = series.episodes.find((e) => e.id === episodeId); if (!ep) return;
    const now = new Date().toISOString();
    const episodeRuntime = ep.runtime || series.episodeRuntime || undefined;
    
    const isSpoiler = note.toLowerCase().includes('[spoiler]') || note.toLowerCase().includes('#spoiler');

    dispatch({ type: 'WATCH_EPISODE', seriesId, episodeId, rating, detailedRating, reviewTags, note, watchedAt: now, historyItem: { id: uid(), itemId: ep.id, seriesId: series.id, kind: 'series', type: 'series', title: series.title, rating, detailedRating, reviewTags, note, watchedAt: now, genres: series.genres, season: ep.season, episode: ep.episode, originalRuntime: episodeRuntime, actualRuntime: episodeRuntime } });
    
    if (data.shareWatchedInFeed !== false) {
      const row = {
        id: uid(), agent_id: data.agentId, action_type: 'watched', item_id: ep.id, item_type: 'series',
        item_title: `${series.title} (S${ep.season} B${ep.episode})`, item_poster: series.posterUrl || null,
        rating: rating, note: note || '', genres: series.genres, review_tags: reviewTags || [], is_spoiler: isSpoiler, created_at: now
      };
      withRetry(() => supabase.from('network_logs').insert([row]).then(({ error }: { error: any }) => { if (error) throw error; }))
        .catch(() => { enqueueLogOp({ id: row.id, kind: 'insert', row, createdAt: Date.now() }); });
    }

    setTimeout(() => {
      const updatedSeries = dataRef.current.series?.find((s: any) => s.id === seriesId);
      if (updatedSeries) { if (updatedSeries.episodes.filter((e: any) => e.season === ep.season).every((e: any) => e.watched)) requestSeasonComplete({ seriesTitle: updatedSeries.title, season: ep.season });
      if (updatedSeries.episodes.every((e: any) => e.watched)) { dispatch({ type: 'COMPLETE_SERIES', id: seriesId, title: updatedSeries.title }); showToast(`${updatedSeries.title} tamamlandı!`, 'success'); } }
    }, 200);
    // PREMIUM RİTÜEL: puanlama arp sesi (stereo, kısa)
    import('../lib/sound').then(({ playRatingArpSound }) => playRatingArpSound());
  }, [data.series, data.agentId, data.shareWatchedInFeed, showToast]);

  const watchSeriesUpTo = useCallback((seriesId: string, targetSeason: number, targetEpisode: number) => {
    const series = dataRef.current.series?.find((s) => s.id === seriesId);
    if (!series) return;
    const toWatch = series.episodes
      .filter((e) => (e.season < targetSeason || (e.season === targetSeason && e.episode <= targetEpisode)) && !e.watched)
      .sort((a, b) => a.season - b.season || a.episode - b.episode);
    if (toWatch.length === 0) {
      showToast('Bu bölüme kadar tüm bölümler zaten izlenmiş.', 'info');
      return;
    }
    const now = new Date().toISOString();
    const historyItems: WatchHistoryItem[] = toWatch.map((ep) => {
      const episodeRuntime = ep.runtime || series.episodeRuntime || undefined;
      return {
        id: uid(),
        itemId: ep.id,
        seriesId: series.id,
        kind: 'series',
        type: 'series',
        title: series.title,
        rating: ep.rating ?? null,
        detailedRating: ep.detailedRating,
        reviewTags: ep.reviewTags,
        note: ep.note || '',
        watchedAt: now,
        genres: series.genres,
        season: ep.season,
        episode: ep.episode,
        originalRuntime: episodeRuntime,
        actualRuntime: episodeRuntime,
      };
    });
    dispatch({ type: 'WATCH_SERIES_UP_TO', seriesId, targetSeason, targetEpisode, watchedAt: now, historyItems });
    showToast(`${toWatch.length} bölüm izlendi olarak işaretlendi.`, 'success');
  }, [showToast]);

  const deleteMovie = useCallback((id: string) => {
    const movie = dataRef.current.movies?.find((m) => m.id === id);
    const index = dataRef.current.movies?.findIndex((m) => m.id === id);
    const planItems = (dataRef.current.weeklyPlan || []).filter((p) => p.movieId === id);
    dispatch({ type: 'DELETE_MOVIE', id });
    showToast('Film silindi', 'info', {
      duration: 6000,
      action: movie
        ? { label: 'Geri Al', onClick: () => dispatch({ type: 'RESTORE_MOVIE', movie, index: index != null && index >= 0 ? index : undefined, planItems }) }
        : undefined,
    });
  }, [showToast]);
  const unwatchMovie = useCallback((id: string) => {
    const movie = dataRef.current.movies?.find((m) => m.id === id);
    const historyItems = (dataRef.current.history || [])
      .map((item, index) => ({ item, index }))
      .filter(({ item }) => item.itemId === id || item.id === id);
    dispatch({ type: 'UNWATCH_MOVIE', id });
    showToast('Film izlenmedi olarak işaretlendi', 'info', {
      duration: 6000,
      action: movie
        ? { label: 'Geri Al', onClick: () => dispatch({ type: 'RESTORE_UNWATCH_MOVIE', movie, historyItems }) }
        : undefined,
    });
  }, [showToast]);
  const deleteSeries = useCallback((id: string) => {
    const series = dataRef.current.series?.find((s) => s.id === id);
    const index = dataRef.current.series?.findIndex((s) => s.id === id);
    dispatch({ type: 'DELETE_SERIES', id });
    showToast('Dizi silindi', 'info', {
      duration: 6000,
      action: series
        ? { label: 'Geri Al', onClick: () => dispatch({ type: 'RESTORE_SERIES', series, index: index != null && index >= 0 ? index : undefined }) }
        : undefined,
    });
  }, [showToast]);
  const addEpisodes = useCallback((sId: string, s: number, ec: number, silent = false, runtime?: number) => { const series = data.series.find((x) => x.id === sId); if (!series) return; const epRuntime = runtime || series.episodeRuntime || undefined; const startEp = series.episodes.filter((e) => e.season === s).length > 0 ? Math.max(...series.episodes.filter((e) => e.season === s).map((e) => e.episode)) + 1 : 1; dispatch({ type: 'ADD_EPISODES', seriesId: sId, episodes: Array.from({ length: ec }, (_, i) => ({ id: uid(), season: s, episode: startEp + i, watched: false, rating: null, note: '', watchedAt: null, runtime: epRuntime })) }); if (!silent) showToast(`${ec} bölüm eklendi`); }, [data.series, showToast]);
  const canWatchEpisode = useCallback((sId: string, eId: string): boolean => { const series = data.series.find((s) => s.id === sId); if (!series) return false; const ep = series.episodes.find((e) => e.id === eId); if (!ep || ep.watched) return false; return [...series.episodes].sort((a, b) => a.season - b.season || a.episode - b.episode).find((e) => !e.watched)?.id === eId; }, [data.series]);
  const unwatchEpisode = useCallback((sId: string, eId: string) => {
    const episode = dataRef.current.series?.find((s) => s.id === sId)?.episodes.find((e) => e.id === eId);
    const historyItems = (dataRef.current.history || [])
      .map((item, index) => ({ item, index }))
      .filter(({ item }) => item.itemId === eId || item.id === eId);
    dispatch({ type: 'UNWATCH_EPISODE', seriesId: sId, episodeId: eId });
    showToast('Bölüm izlenmedi olarak işaretlendi', 'info', {
      duration: 6000,
      action: episode
        ? { label: 'Geri Al', onClick: () => dispatch({ type: 'RESTORE_UNWATCH_EPISODE', seriesId: sId, episode, historyItems }) }
        : undefined,
    });
  }, [showToast]);
  const deleteEpisode = useCallback((sId: string, eId: string) => {
    const episode = dataRef.current.series?.find((s) => s.id === sId)?.episodes.find((e) => e.id === eId);
    dispatch({ type: 'DELETE_EPISODE', seriesId: sId, episodeId: eId });
    showToast('Bölüm silindi', 'info', {
      duration: 6000,
      action: episode
        ? { label: 'Geri Al', onClick: () => dispatch({ type: 'RESTORE_EPISODES', seriesId: sId, episodes: [episode] }) }
        : undefined,
    });
  }, [showToast]);
  const restoreEpisodes = useCallback((sId: string, episodes: Episode[]) => { if (!episodes.length) return; dispatch({ type: 'RESTORE_EPISODES', seriesId: sId, episodes }); }, []);
  const addGenre = useCallback((g: string) => { if (!data.genres.some((x) => normalize(x) === normalize(g))) { dispatch({ type: 'ADD_GENRE', genre: g.trim() }); showToast('Tür eklendi'); } }, [data.genres, showToast]);
  const deleteGenre = useCallback((g: string) => {
    const index = dataRef.current.genres.indexOf(g);
    dispatch({ type: 'DELETE_GENRE', genre: g });
    showToast('Tür silindi', 'success', { duration: 6000, action: { label: 'Geri Al', onClick: () => dispatch({ type: 'RESTORE_GENRE', genre: g, index: index >= 0 ? index : undefined }) } });
  }, [showToast]);
  const renameGenre = useCallback((o: string, n: string) => { if (n.trim()) { dispatch({ type: 'RENAME_GENRE', oldName: o, newName: n.trim() }); showToast('Tür güncellendi'); } }, [showToast]);
  const addReviewTag = useCallback((tag: string, sentiment?: 'positive' | 'negative') => { const clean = tag.trim(); if (!clean) return; if ((data.reviewTags || []).some((x) => normalize(x) === normalize(clean))) { showToast('Bu başlık zaten mevcut!', 'warning'); return; } dispatch({ type: 'ADD_REVIEW_TAG', tag: clean, sentiment }); showToast('Değerlendirme başlığı eklendi'); }, [data.reviewTags, showToast]);
  const deleteReviewTag = useCallback((tag: string) => {
    const index = (dataRef.current.reviewTags || []).indexOf(tag);
    const sentiment = dataRef.current.tagSentiments?.[tag];
    dispatch({ type: 'DELETE_REVIEW_TAG', tag });
    showToast('Başlık silindi', 'success', { duration: 6000, action: { label: 'Geri Al', onClick: () => dispatch({ type: 'RESTORE_REVIEW_TAG', tag, sentiment, index: index >= 0 ? index : undefined }) } });
  }, [showToast]);
  const renameReviewTag = useCallback((oldTag: string, newTag: string, sentiment?: 'positive' | 'negative') => { if (newTag.trim()) { dispatch({ type: 'RENAME_REVIEW_TAG', oldTag, newTag: newTag.trim(), sentiment }); showToast('Başlık güncellendi'); } }, [showToast]);
  const setTagSentiment = useCallback((tag: string, sentiment: 'positive' | 'negative') => { dispatch({ type: 'SET_TAG_SENTIMENT', tag, sentiment }); }, []);
  const editMovie = useCallback((i: string, t: string, y: string, g: string[], r?: number, p?: string | null, o?: string, tmdbId?: number, silent = false, customUrl?: string, imdbId?: string, watchProviders?: WatchProvider[], extra?: MovieExtraData) => { dispatch({ type: 'EDIT_MOVIE', id: i, title: t, year: y, genres: g, runtime: r, posterUrl: p || undefined, overview: o || undefined, tmdbId, customUrl, imdbId, watchProviders, extra }); if (!silent) showToast('Film güncellendi'); }, [showToast]);
  const editSeries = useCallback((i: string, t: string, g: string[], p?: string | null, o?: string, tmdbId?: number, y?: string, silent = false, customUrl?: string, imdbId?: string, watchProviders?: WatchProvider[], extra?: SeriesExtraData) => { dispatch({ type: 'EDIT_SERIES', id: i, title: t, genres: g, posterUrl: p || undefined, overview: o || undefined, tmdbId, year: y, customUrl, imdbId, watchProviders, extra }); if (!silent) showToast('Dizi güncellendi'); }, [showToast]);
  const addCollection = useCallback((n: string) => { const clean = n.trim(); const existing = data.collections.find((c) => normalize(c.name) === normalize(clean)); if (existing) return existing.id; const id = uid(); dispatch({ type: 'ADD_COLLECTION', collection: { id, name: clean } }); showToast('Koleksiyon eklendi'); return id; }, [data.collections, showToast]);
  const deleteCollection = useCallback((id: string) => {
    const collection = dataRef.current.collections?.find((c) => c.id === id);
    const index = dataRef.current.collections?.findIndex((c) => c.id === id);
    const movieIds = (dataRef.current.movies || []).filter((m) => m.collectionId === id).map((m) => m.id);
    dispatch({ type: 'DELETE_COLLECTION', id });
    showToast('Koleksiyon silindi', 'info', {
      duration: 6000,
      action: collection
        ? { label: 'Geri Al', onClick: () => dispatch({ type: 'RESTORE_COLLECTION', collection, index: index != null && index >= 0 ? index : undefined, movieIds }) }
        : undefined,
    });
  }, [showToast]);
  const renameCollection = useCallback((i: string, n: string) => { dispatch({ type: 'RENAME_COLLECTION', id: i, name: n.trim() }); showToast('Koleksiyon güncellendi'); }, [showToast]);
  const setMovieCollection = useCallback((i: string, c: string | null) => dispatch({ type: 'SET_MOVIE_COLLECTION', id: i, collectionId: c }), []);
  const setMoviePastQueue = useCallback((i: string, inPastQueue: boolean) => dispatch({ type: 'SET_MOVIE_PAST_QUEUE', id: i, inPastQueue }), []);
  const setSeriesPastQueue = useCallback((i: string, inPastQueue: boolean) => dispatch({ type: 'SET_SERIES_PAST_QUEUE', id: i, inPastQueue }), []);
  const rateSeriesBulk = useCallback((seriesId: string, scope: 'series' | 'season', rating: number, note: string, season?: number, isPastWatch?: boolean, detailedRating?: Record<string, number>, reviewTags?: string[]) => {
    const series = data.series.find((s) => s.id === seriesId);
    if (!series) return;
    const now = new Date().toISOString();
    const finalIsPastWatch = isPastWatch ?? Boolean(series.isPastWatch || series.inPastQueue);
    const targetEpisodes = scope === 'season' && season !== undefined
      ? series.episodes.filter((e) => e.season === season)
      : series.episodes;
    const fallbackRuntime = series.episodeRuntime || 42;
    const totalRuntime = targetEpisodes.length > 0
      ? targetEpisodes.reduce((sum, ep) => sum + (ep.runtime && ep.runtime > 0 ? ep.runtime : fallbackRuntime), 0)
      : fallbackRuntime;
    const bulkRuntimeMinutes = estimateBulkRuntimeMinutes(totalRuntime);
    // BAŞARIM/SÖZLEŞME SAYGINLIĞI KURALI: toplu puan TEK geçmiş satırı yazar
    // (genel → 1 satır; sezon → o sezon için 1 satır). Bölümler `watched`
    // işaretlenir (hücre dolması, kilit açılması, "izlenen"e geçiş) ama
    // başarımlar için her puanlama YALNIZCA 1 "izleme" sayar; dk/süre
    // kredisi yazılmaz.
    const historyItems: WatchHistoryItem[] = [{
      id: uid(),
      itemId: series.id,
      seriesId: series.id,
      kind: 'series',
      type: 'series',
      title: series.title,
      rating,
      ...(scope === 'series' && series.overallRating == null ? { originalRating: rating } : {}),
      ...(scope === 'season' && season !== undefined && (series.seasonRatings || {})[season]?.rating == null ? { originalRating: rating } : {}),
      detailedRating,
      reviewTags,
      note,
      watchedAt: now,
      isPastWatch: finalIsPastWatch,
      genres: series.genres,
      year: series.year,
      ...(scope === 'season' && season !== undefined ? { season } : {}),
      ratingScope: scope,
      bulkRating: true,
      bulkRuntimeMinutes,
    } as WatchHistoryItem];
    dispatch({
      type: 'RATE_SERIES_BULK',
      seriesId,
      scope,
      season,
      rating,
      detailedRating,
      reviewTags,
      note,
      watchedAt: now,
      isPastWatch: finalIsPastWatch,
      historyItems,
      bulkRuntimeMinutes,
    });

    // AKIŞ PAYLAŞIMI: Tek tek bölüm puanlaması gibi sezon/dizi toplu puanlaması
    // da arkadaş akışında görünür. Geçmiş (past watch) kayıtları ve akış paylaşımı
    // kapalıysa gönderilmez — tekil izleme kayıtlarıyla aynı kural.
    if (!finalIsPastWatch && data.shareWatchedInFeed !== false) {
      const isSpoiler = note.toLowerCase().includes('[spoiler]') || note.toLowerCase().includes('#spoiler');
      const scopeSuffix = scope === 'season' && season !== undefined ? ` (S${season} Sezon)` : '';
      const row = {
        id: uid(), agent_id: data.agentId, action_type: 'watched', item_id: series.id, item_type: 'series',
        item_title: `${series.title}${scopeSuffix}`, item_poster: series.posterUrl || null,
        rating, note: note || '', genres: series.genres, review_tags: reviewTags || [], is_spoiler: isSpoiler, created_at: now,
      };
      withRetry(() => supabase.from('network_logs').insert([row]).then(({ error }: { error: any }) => { if (error) throw error; }))
        .catch(() => { enqueueLogOp({ id: row.id, kind: 'insert', row, createdAt: Date.now() }); });
    }
  }, [data.series, data.agentId, data.shareWatchedInFeed]);
  const clearSeriesRatings = useCallback((seriesId: string, scope: 'all' | 'series' | 'season', season?: number) => {
    dispatch({ type: 'CLEAR_SERIES_RATINGS', seriesId, scope, season });
  }, []);
  const clearSeriesEpisodeRatings = useCallback((seriesId: string, seasons?: number[]) => {
    dispatch({ type: 'CLEAR_SERIES_EPISODE_RATINGS', seriesId, seasons });
  }, []);
  const updateAIHistory = useCallback((messages: AIMessage[]) => dispatch({ type: 'UPDATE_AI_HISTORY', messages }), []);
  const addCriterion = useCallback((c: RatingCriterion) => { dispatch({ type: 'ADD_CRITERION', criterion: c }); showToast('Kriter Eklendi'); }, [showToast]);
  const editCriterion = useCallback((id: string, c: RatingCriterion) => { dispatch({ type: 'EDIT_CRITERION', id, criterion: c }); showToast('Kriter Güncellendi'); }, [showToast]);
  const deleteCriterion = useCallback((id: string) => {
    const list = dataRef.current.criteria || [];
    const index = list.findIndex((c) => c.id === id);
    const criterion = index >= 0 ? list[index] : null;
    dispatch({ type: 'DELETE_CRITERION', id });
    showToast('Kriter silindi', 'success', criterion ? { duration: 6000, action: { label: 'Geri Al', onClick: () => dispatch({ type: 'RESTORE_CRITERION', criterion, index }) } } : undefined);
  }, [showToast]);
  const updateAltWatchTemplate = useCallback((template: string) => { dispatch({ type: 'UPDATE_ALT_TEMPLATE', template }); showToast('Alternatif izleme şablonu güncellendi', 'success'); }, [showToast]);
  const updateTheme = useCallback((theme: string) => { dispatch({ type: 'SET_THEME', theme }); showToast('Tema değiştirildi', 'success'); }, [showToast]);
  const exportData = useCallback(() => {
    const payload = buildBackupPayload(data, readValidQuestState(), readBackupExtras());
    const url = URL.createObjectURL(new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `sinevia-yedek-${todayStr()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Tam yedek alındı (görevler ve ayarlar dahil)', 'success');
  }, [data, showToast]);
  const openHistoryArchive = useCallback(() => setIsHistoryArchiveOpen(true), []);
  const closeHistoryArchive = useCallback((reason: 'snooze' | 'done' = 'snooze') => {
    setIsHistoryArchiveOpen(false);
    if (reason === 'snooze') disableHistoryArchivePrompt();
  }, []);
  const archiveHistory = useCallback(() => {
    const cutoff = getHistoryArchiveCutoff();
    const result = buildHistoryArchive(
      data.history,
      data.movies,
      data.series,
      cutoff,
      data.archivedStats,
    );
    if (result.archivedCount === 0) {
      // Arşivlenecek kayıt yoksa kesim tarihini ilerletme; yalnızca hatırlatma
      // zamanını güncelle ki pencere her açılışta tekrar gelmesin.
      dispatch({ type: 'MARK_HISTORY_ARCHIVE_PROMPT', at: new Date().toISOString() });
      showToast('Arşivlenecek eski kayıt bulunamadı.', 'info');
      return 0;
    }
    dispatch({
      type: 'APPLY_HISTORY_ARCHIVE',
      history: result.keptHistory,
      archivedStats: result.archivedStats,
      cutoff: result.archivedStats.cutoff,
      lastArchivedAt: result.archivedStats.lastArchivedAt,
    });
    showToast(`${result.archivedCount} eski kayıt arşivlendi; ayrıntılar özet istatistiklere taşındı.`, 'success');
    return result.archivedCount;
  }, [data.history, data.movies, data.series, data.archivedStats, showToast]);
  const importData = useCallback((json: string, sections?: BackupRestoreSection[]) => {
    try {
      const parsed = JSON.parse(json);
      const { core, quests, extras } = parseBackupPayload(parsed);
      if (!core || typeof core !== 'object' || Array.isArray(core)) throw new Error('Geçersiz yedek');
      if (sections) {
        // Seçici geri yükleme: mevcut kayıtlar silinmez, seçilen bölümler güvenli birleştirilir.
        if (sections.length === 0) {
          showToast('Geri yüklenecek bölüm seçilmedi.', 'warning');
          return false;
        }
        const parsedForMerge = parseBackupPayload(parsed);
        const merged = mergeSelectiveBackupCore(
          data as unknown as Record<string, unknown>,
          parsedForMerge,
          sections,
        );
        if (sections.includes('settings')) applyBackupExtras(extras);
        try {
          localStorage.removeItem('sinevia_zero_reset');
        } catch { /* kota */ }
        dispatch({ type: 'IMPORT_DATA', data: { ...defaultData(), ...merged } });
        showToast('Seçilen bölümler birleştirildi; mevcut kayıtlar korundu.', 'success');
        return true;
      }
      const restoredQuests = quests != null ? writeQuestState(quests) : false;
      applyBackupExtras(extras);
      try {
        localStorage.removeItem('sinevia_zero_reset');
        localStorage.removeItem('sinevia_restore_prev');
      } catch { /* kota */ }
      dispatch({ type: 'IMPORT_DATA', data: { ...defaultData(), ...core } });
      if (quests == null) {
        showToast('Veriler geri yüklendi; yedekte görev verisi yok (mevcut görevler korundu).', 'warning');
      } else if (!restoredQuests) {
        showToast('Veriler geri yüklendi ancak görevler yazılamadı.', 'warning');
      } else {
        showToast('Tam yedek geri yüklendi (görevler dahil).', 'success');
      }
      return true;
    } catch {
      showToast('Yedek dosyası okunamadı', 'error');
      return false;
    }
  }, [data, showToast]);
  const importLegacyData = useCallback((payload: LegacyImportPayload): number => {
    const watchlistMovies = payload.watchlistMovies?.length || 0;
    const watchlistSeries = payload.watchlistSeries?.length || 0;
    const count = payload.movies.length + payload.series.length + watchlistMovies + watchlistSeries + payload.history.length;
    if (count === 0) {
      showToast('Aktarılacak kayıt seçilmedi.', 'warning');
      return 0;
    }
    dispatch({ type: 'IMPORT_LEGACY_DATA', payload });
    showToast(
      `${payload.movies.length} film, ${payload.series.length} dizi, ${watchlistMovies + watchlistSeries} izleme listesi kaydı ve ${payload.history.length} izleme geçmişi aktarıldı. Uygun başarımlar işlendi.`,
      'success',
    );
    // Önce yerel V3 kaydı (600 ms debounce) yazılsın, ardından Supabase eşitlemesi
    // çalışsın. Otomatik eşitleme de ayrıca devrededir; bu çağrı beklemez.
    if (typeof window !== 'undefined') {
      window.setTimeout(() => { void runSyncRef.current(); }, 1500);
    }
    return count;
  }, [showToast]);
  const resetData = useCallback(() => { dispatch({ type: 'IMPORT_DATA', data: defaultData() }); showToast('Sıfırlandı'); }, [showToast]);
  const exportShareList = useCallback(() => {
    const sharePayload = { isShareList: true, exportedAt: new Date().toISOString(), collections: data.collections.map((c) => ({ id: c.id, name: c.name })), movies: data.movies.map((m) => ({ title: m.title, year: m.year, genres: m.genres, collectionId: m.collectionId, runtime: m.runtime, posterUrl: m.posterUrl, overview: m.overview, tmdbId: m.tmdbId, imdbId: m.imdbId, watchProviders: m.watchProviders, directors: m.directors, cast: m.cast, studios: m.studios, keywords: m.keywords, originalLanguage: m.originalLanguage, customUrl: m.customUrl })), series: data.series.map((s) => ({ title: s.title, year: s.year, genres: s.genres, posterUrl: s.posterUrl, overview: s.overview, tmdbId: s.tmdbId, imdbId: s.imdbId, watchProviders: s.watchProviders, creators: s.creators, cast: s.cast, studios: s.studios, keywords: s.keywords, originalLanguage: s.originalLanguage, customUrl: s.customUrl, episodes: (s.episodes || []).map((e) => ({ season: e.season, episode: e.episode })) })) };
    const url = URL.createObjectURL(new Blob([JSON.stringify(sharePayload, null, 2)], { type: 'application/json' })); const a = document.createElement('a'); a.href = url; a.download = `sinevia-liste-paylasimi-${todayStr()}.json`; a.click(); URL.revokeObjectURL(url); showToast('Paylaşım listesi indirildi!', 'success');
  }, [data.collections, data.movies, data.series, showToast]);
  const importShareList = useCallback((json: string): boolean => {
    try {
      const parsed = JSON.parse(json); const incMovies: any[] = Array.isArray(parsed.movies) ? parsed.movies : []; const incSeries: any[] = Array.isArray(parsed.series) ? parsed.series : []; const incCols: any[] = Array.isArray(parsed.collections) ? parsed.collections : [];
      const colIdMap = new Map<string, string>(); const newCollections: Collection[] = []; const tempCols = [...data.collections];
      incCols.forEach((ic) => { if (!ic || !ic.name) return; const ex = tempCols.find((c) => normalize(c.name) === normalize(ic.name)); if (ex) colIdMap.set(ic.id, ex.id); else { const nid = uid(), nc = { id: nid, name: ic.name.trim() }; newCollections.push(nc); tempCols.push(nc); colIdMap.set(ic.id, nid); } });
      let tempGenres = [...data.genres]; const newMovies: Movie[] = []; const existingMovieTitles = new Set(data.movies.map((m) => normalize(m.title)));
      incMovies.forEach((im) => { if (!im || !im.title) return; const normTitle = normalize(im.title); if (existingMovieTitles.has(normTitle)) return; existingMovieTitles.add(normTitle); const resolvedGenres = resolveTMDBGenres(Array.isArray(im.genres) ? im.genres : [], tempGenres); tempGenres = addNewGenres(tempGenres, resolvedGenres); newMovies.push({ id: uid(), title: im.title.trim(), year: im.year ? String(im.year).trim() : '', genres: resolvedGenres, collectionId: im.collectionId && colIdMap.has(im.collectionId) ? colIdMap.get(im.collectionId)! : null, runtime: im.runtime, posterUrl: im.posterUrl || undefined, overview: im.overview || undefined, tmdbId: im.tmdbId, imdbId: im.imdbId, watchProviders: im.watchProviders, directors: im.directors, cast: im.cast, studios: im.studios, keywords: im.keywords, originalLanguage: im.originalLanguage, customUrl: im.customUrl, watched: false, isPastWatch: false, rating: null, note: '', watchedAt: null, startedAt: null, actualRuntime: null, addedAt: new Date().toISOString() }); });
      const newSeries: Series[] = []; const existingSeriesTitles = new Set([...data.series.map((s) => normalize(s.title)), ...data.removedSeriesTitles.map((t) => normalize(t))]);
      incSeries.forEach((is) => { if (!is || !is.title) return; const normTitle = normalize(is.title); if (existingSeriesTitles.has(normTitle)) return; existingSeriesTitles.add(normTitle); const resolvedGenres = resolveTMDBGenres(Array.isArray(is.genres) ? is.genres : [], tempGenres); tempGenres = addNewGenres(tempGenres, resolvedGenres); const episodes: Episode[] = Array.isArray(is.episodes) ? is.episodes.map((ep: any) => ({ id: uid(), season: Number(ep.season) || 1, episode: Number(ep.episode) || 1, watched: false, rating: null, note: '', watchedAt: null })) : []; newSeries.push({ id: uid(), title: is.title.trim(), year: is.year ? String(is.year).trim() : undefined, genres: resolvedGenres, episodes, posterUrl: is.posterUrl || undefined, overview: is.overview || undefined, tmdbId: is.tmdbId, imdbId: is.imdbId, watchProviders: is.watchProviders, creators: is.creators, cast: is.cast, studios: is.studios, keywords: is.keywords, originalLanguage: is.originalLanguage, customUrl: is.customUrl, addedAt: new Date().toISOString() }); });
      if (newMovies.length === 0 && newSeries.length === 0 && newCollections.length === 0) { showToast('Listendeki tüm film ve diziler zaten mevcut!', 'info'); return true; }
      dispatch({ type: 'MERGE_SHARED_LIST', movies: newMovies, series: newSeries, collections: newCollections, genres: tempGenres }); showToast(`${newMovies.length} yeni film ve ${newSeries.length} yeni dizi eklendi!`, 'success'); return true;
    } catch { showToast('Geçersiz paylaşım dosyası!', 'error'); return false; }
  }, [data.collections, data.genres, data.movies, data.removedSeriesTitles, data.series, showToast]);
  const dismissLevelUp = useCallback(() => { levelUpSoundStartedRef.current = false; setLevelUpData(null); dispatch({ type: 'PROMOTE_LEVEL_UP' }); }, []); const dismissSeasonComplete = useCallback(() => setSeasonCompleteData(null), []);
  const requestContractCelebration = useCallback((payload: { contractId: string; xp: number; coins: number; rarity: ContractRarity }) => {
    contractQueuedRef.current = payload;
    contractCelebratingRef.current = true;
    setIsContractCelebrating(true);
    setContractTick((tick) => tick + 1);
  }, [setIsContractCelebrating]);
  const dismissContractCelebration = useCallback(() => {
    contractOpenRef.current = false;
    setContractCelebrationData(null);
    if (contractQueuedRef.current) {
      setContractTick((tick) => tick + 1);
      return;
    }
    contractCelebratingRef.current = false;
    setIsContractCelebrating(false);
    setContractTick((tick) => tick + 1);
  }, [setIsContractCelebrating]); const grantXp = useCallback((xp: number, source: XpEventSource = 'system', sourceId?: string, label?: string, base?: number, multiplier?: number) => {
    dispatch({ type: 'GRANT_XP', xp, source, sourceId, label, base, multiplier });
  }, []);
  const grantCoins = useCallback((amount: number, kind: CoinTx['kind'], label: string, refId: string, itemId?: string) => {
    if (amount <= 0) return;
    // Ses ve bildirim CoinGainOverlay açılınca tetiklenir (sıranın SON halkası).
    // Burada erken ses çalmak pazar görevi/görev kutlamasını 6.2s geciktiriyordu.
    dispatch({ type: 'GRANT_COINS', amount, kind, label, refId, itemId });
  }, []);
  const grantContractReward = useCallback((xp: number, coins: number, refId: string, label: string, opts?: { base?: number; multiplier?: number; sourceId?: string }) => {
    // Kutlama sesi ContractCelebrationOverlay açıldığında çalar; coin sesi ise
    // en sonda CoinGainOverlay ile gelir. Burada ses çalmak sırayı bozuyordu.
    dispatch({ type: 'GRANT_CONTRACT_REWARD', xp, coins, refId, label, ...opts });
  }, []);
  const purchaseItem = useCallback((itemId: string, name: string, price: number, kind: string, consumable?: boolean, coupon?: boolean) => {
    dispatch({ type: 'PURCHASE_ITEM', itemId, name, price, kind, consumable, coupon });
    showToast(`${name} satın alındı`, 'success');
  }, [showToast]);
  const equipItem = useCallback((slot: 'frameId' | 'titleId' | 'badgeId' | 'badgeId2' | 'backgroundId' | 'nameEffectId', itemId: string | null) => {
    dispatch({ type: 'EQUIP_ITEM', slot, itemId });
  }, []);
  const activateItem = useCallback((itemId: string, effect: string, label: string) => {
    dispatch({ type: 'USE_ITEM', itemId, effect, label });
    showToast(label, 'success');
  }, [showToast]);
  const pinContract = useCallback((contractId: string, week: string) => {
    dispatch({ type: 'PIN_CONTRACT', contractId, week });
    showToast('Görev gelecek hafta için sabitlendi', 'success');
  }, [showToast]);
  const consumeEffect = useCallback((itemId: string) => {
    dispatch({ type: 'CONSUME_EFFECT', itemId });
  }, []);
  const setSeriesRuntime = useCallback((seriesId: string, episodeRuntime?: number, runtimes?: Record<string, number>) => {
    dispatch({ type: 'SET_SERIES_RUNTIME', seriesId, episodeRuntime, runtimes });
  }, []);
  const markMarketIntroSeen = useCallback(() => dispatch({ type: 'MARK_MARKET_INTRO_SEEN' }), []);
  const rerollMarket = useCallback(() => dispatch({ type: 'REROLL_MARKET' }), []);
  const grantItem = useCallback((itemId: string, label: string, refId: string) => {
    dispatch({ type: 'GRANT_ITEM', itemId, label, refId });
    showToast(`Envantere eklendi: ${label}`, 'success');
  }, [showToast]);
  const recordMarketOutcome = useCallback((outcome: 'failed' | 'cancelled', weekly: boolean, penalty: number, label: string, refId: string) => {
    dispatch({ type: 'RECORD_MARKET_OUTCOME', outcome, weekly, penalty, label, refId });
  }, []);
  const findPlanConflict = useCallback((date: string, time: string, runtime: number | undefined, excludeId?: string) => { return (data.weeklyPlan || []).find((p) => { if (p.id === excludeId) return false; const refMovie = data.movies.find((m) => m.id === p.movieId); if (refMovie?.watched) return false; return planItemsOverlap(date, time, runtime, p.date, p.time, p.runtime); }); }, [data.weeklyPlan, data.movies]);
  const addPlanItem = useCallback((movie: Movie, date: string, time: string): boolean => { const conflict = findPlanConflict(date, time, movie.runtime); if (conflict) { showToast(`⛔ Bu saat aralığında zaten "${conflict.title}" planlanmış!`, 'warning'); return false; } dispatch({ type: 'ADD_PLAN_ITEM', item: { id: uid(), movieId: movie.id, title: movie.title, year: movie.year, posterUrl: movie.posterUrl, genres: movie.genres, runtime: movie.runtime, date, time, createdAt: new Date().toISOString() } }); showToast(`"${movie.title}" plana eklendi`, 'success'); return true; }, [findPlanConflict, showToast]);
  const deletePlanItem = useCallback((id: string) => {
    const list = dataRef.current.weeklyPlan || [];
    const index = list.findIndex((p) => p.id === id);
    const item = index >= 0 ? list[index] : null;
    dispatch({ type: 'DELETE_PLAN_ITEM', id });
    showToast('Plan silindi', 'info', item ? { duration: 6000, action: { label: 'Geri Al', onClick: () => dispatch({ type: 'RESTORE_PLAN_ITEM', item, index }) } } : undefined);
  }, [showToast]);
  const updatePlanItem = useCallback((id: string, date: string, time: string): boolean => { const item = (data.weeklyPlan || []).find((p) => p.id === id); const conflict = findPlanConflict(date, time, item?.runtime, id); if (conflict) { showToast(`⛔ Çakışma var: "${conflict.title}"`, 'warning'); return false; } dispatch({ type: 'UPDATE_PLAN_ITEM', id, date, time }); showToast('Plan güncellendi', 'success'); return true; }, [data.weeklyPlan, findPlanConflict, showToast]);

  const forceXpSync = useCallback(() => {
    dispatch({ type: 'FORCE_XP_SYNC' });
    showToast('Tüm istatistikler ve başarımlar güncel değerlerle senkronize edildi.', 'info');
  }, [showToast]);

  // Tutorial ilerlemesi değişince gizli başarımı yeniden değerlendir
  const syncAchievements = useCallback(() => {
    dispatch({ type: 'SYNC_ACHIEVEMENTS' });
  }, []);

  /**
   * "Bu cihazı buluta yükle": kullanıcı seçimi otoritedir.
   * Karar matrisi atlanır; yerel kayıt güncel sunucu revizyonunun üstüne yazılır.
   */
  const getCloudUploadOwnerWarning = useCallback(() => {
    const agentId = dataRef.current.agentId;
    if (!agentId) return null;
    const localOwner = lastV3Ref.current?.ownerAgentId ?? null;
    if (!needsOwnerUploadConfirmation(localOwner, agentId)) return null;
    return {
      localOwner,
      agentId,
      message:
        `Bu cihazdaki kayıt "${localOwner}" hesabına ait, oturum açık hesap ise "${agentId}". `
        + 'Yüklerseniz bu cihazdaki veriler oturumdaki hesabın bulut kaydının üzerine yazılacak. '
        + 'Devam edilsin mi?',
    };
  }, []);

  const forceCloudUpload = useCallback((options?: { confirmedOwnerMismatch?: boolean }) => {
    const agentId = dataRef.current.agentId;
    if (!agentId) {
      showToast('Bulut hesabı bulunamadı; yükleme yapılamadı.', 'error');
      return;
    }
    // Yanlış hesabın bulut kaydını ezmemek için sahip uyuşmazlığında AÇIK onay şart.
    const localOwner = lastV3Ref.current?.ownerAgentId ?? null;
    if (needsOwnerUploadConfirmation(localOwner, agentId) && !options?.confirmedOwnerMismatch) {
      showToast('Hesap uyuşmazlığı nedeniyle yükleme için onay gerekli.', 'warning');
      return;
    }
    hydrationTrustedRef.current = true;
    syncDeferredRef.current = false;
    syncApprovalPendingRef.current = false;
    setSyncStatus('syncing');
    void (async () => {
      try {
        const result = await syncEngine.pushLocal(agentId);
        handleSyncResult(result, true);
      } catch {
        setSyncStatus('error');
        showToast('Bu cihazdaki veriler yüklenemedi; veriler korunuyor.', 'error');
      }
    })();
  }, [showToast, syncEngine]);

  /**
   * "Bulutu bu cihaza indir": `sync_get_state` sonucu BİREBİR uygulanır.
   * Yerel kütüphane buluttakiyle değiştirilir; yankı yüklemesi yapılmaz.
   */
  const forceCloudDownload = useCallback(async () => {
    const agentId = dataRef.current.agentId;
    if (!agentId) {
      showToast('Bulut hesabı bulunamadı; indirme yapılamadı.', 'error');
      return;
    }
    syncDeferredRef.current = false;
    syncApprovalPendingRef.current = false;
    setSyncStatus('syncing');
    try {
      const result = await syncEngine.pullRemote(agentId);
      handleSyncResult(result, true);
    } catch {
      setSyncStatus('error');
      showToast('Bulut yedeği indirilemedi; bu cihazdaki veriler korundu.', 'error');
    }
  }, [showToast, syncEngine]);

  // State Slicing — yoğun sayfaların re-render izolasyonu için memo'lu dilimler (opt-in).
  const librarySlice = useMemo<LibrarySlice>(() => ({
    movies: data.movies, series: data.series, collections: data.collections,
    history: data.history, genres: data.genres, duelSeenPairs: data.duelSeenPairs || [],
    archivedStats: data.archivedStats,
    historyArchiveCutoff: data.historyArchiveCutoff,
    lastHistoryArchiveAt: data.lastHistoryArchiveAt,
  }), [data.movies, data.series, data.collections, data.history, data.genres, data.duelSeenPairs, data.archivedStats, data.historyArchiveCutoff, data.lastHistoryArchiveAt]);

  const gamificationSlice = useMemo<GamificationSlice>(() => ({
    xp: data.xp, level: data.level, totalXp: data.totalXp, dailyStreak: data.dailyStreak,
    achievements: data.achievements, showcase: data.showcase,
    xpEvents: data.xpEvents || [],
  }), [data.xp, data.level, data.totalXp, data.dailyStreak, data.achievements, data.showcase, data.xpEvents]);

  const settingsSlice = useMemo<SettingsSlice>(() => ({
    theme: data.theme || 'premium-dark', criteria: data.criteria, reviewTags: data.reviewTags,
    weeklyPlan: data.weeklyPlan || [], notificationsEnabled: !!data.notificationsEnabled,
    notifyFriendRequests: data.notifyFriendRequests !== false,
    notifyLists: data.notifyLists !== false,
    notifyMessages: data.notifyMessages !== false,
    shareWatchedInFeed: data.shareWatchedInFeed !== false, sharePastWatchedInFeed: data.sharePastWatchedInFeed !== false,
    showLockedNames: !!data.showLockedNames, showBadgeDetails: !!data.showBadgeDetails,
    reducedMotion: !!data.reducedMotion, fastCelebrations: !!data.fastCelebrations,
    altWatchTemplate: data.altWatchTemplate || '',
    externalActions: data.externalActions || [],
    agentId: data.agentId || '',
    nickname: data.nickname || '',
    tagSentiments: data.tagSentiments,
    duelRounds: typeof data.duelRounds === 'number' ? data.duelRounds : 10,
  }), [data.theme, data.criteria, data.reviewTags, data.weeklyPlan, data.notificationsEnabled, data.notifyFriendRequests, data.notifyLists, data.notifyMessages, data.shareWatchedInFeed, data.sharePastWatchedInFeed, data.showLockedNames, data.showBadgeDetails, data.reducedMotion, data.fastCelebrations, data.altWatchTemplate, data.externalActions, data.agentId, data.nickname, data.tagSentiments, data.duelRounds]);

  // Global tik YOK — sadece aktif timer filmini verir (seyrek değişir); sayfalar kendi
  // yerel nowMs tik'lerini tutmaya devam eder (HomePage dahil — kullanıcıya ait dosya).
  const timerSlice = useMemo<TimerSlice>(() => ({
    activeTimerMovie: data.movies.find((m) => !m.watched && m.startedAt) || null,
  }), [data.movies]);

  // Market / ekonomi dilimi — sadece bu alanlar değişince MarketPage yenilenir.
  const marketSlice = useMemo<MarketSlice>(() => ({
    coins: Number(data.coins) || 0,
    inventory: data.inventory || [],
    equipped: data.equipped || {},
    activeEffects: data.activeEffects || [],
    coinLedger: data.coinLedger || [],
    perks: data.perks || [],
    pinnedContract: data.pinnedContract ?? null,
    marketIntroSeen: data.marketIntroSeen,
    marketRerollNonce: data.marketRerollNonce,
    marketDailyNonce: data.marketDailyNonce,
    marketWeeklyNonce: data.marketWeeklyNonce,
  }), [
    data.coins, data.inventory, data.equipped, data.activeEffects, data.coinLedger,
    data.perks, data.pinnedContract, data.marketIntroSeen, data.marketRerollNonce,
    data.marketDailyNonce, data.marketWeeklyNonce,
  ]);

  // Aksiyon bağımlılıkları (state hariç 59 ref) — sadece bunlar değişince actionsValue yenilenir.
  const actionDeps = [
    setIsQuestCelebrating, setNickname, recoverIdentity, updateShowcase,
    addMovie, deleteMovie, startWatchingMovie, togglePauseWatchingMovie, cancelWatchingMovie, canRateMovieWithTimer, startRewatchingMovie, togglePauseRewatchingMovie, cancelRewatchingMovie, canRateRewatchWithTimer, rewatchMovie,
    watchMovie, unwatchMovie, updateHistoryRating, addSeries, deleteSeries, addEpisodes, restoreEpisodes,
    watchEpisode, watchSeriesUpTo, canWatchEpisode, unwatchEpisode, deleteEpisode,
    addGenre, deleteGenre, renameGenre, addReviewTag, deleteReviewTag, renameReviewTag, setTagSentiment,
    editMovie, editSeries, addCollection, deleteCollection, renameCollection, setMovieCollection, setMoviePastQueue,
    setSeriesPastQueue, rateSeriesBulk, clearSeriesRatings, clearSeriesEpisodeRatings,
    exportData, archiveHistory, openHistoryArchive, closeHistoryArchive, importData, importLegacyData, resetData, exportShareList, importShareList,
    showToast, dismissToast, dismissLevelUp, dismissSeasonComplete, isContractCelebrating, contractCelebrationData, requestContractCelebration, dismissContractCelebration, toggleLockedNames, toggleBadgeDetails, toggleReducedMotion, toggleFastCelebrations, updateAIHistory,
    addCriterion, editCriterion, deleteCriterion, updateAltWatchTemplate, updateTheme,
    addPlanItem, deletePlanItem, updatePlanItem, grantXp, grantCoins, grantContractReward, purchaseItem,
    equipItem, activateItem, pinContract, consumeEffect, setSeriesRuntime, markMarketIntroSeen, rerollMarket, grantItem, recordMarketOutcome,
    toggleNotifications, toggleShareWatched, toggleSharePastWatched, toggleSpecificNotification,
    forceXpSync, syncAchievements, forceCloudUpload, getCloudUploadOwnerWarning, forceCloudDownload,
    abandonMedia, reviveMedia, resolveDuel, resolveDuelTie, skipDuel, setDuelRounds, applyCalibrationSuggestion, setExternalActions,
  ];

  // Context değeri (tek kaynak) — useApp() bunu kullanır; ActionsContext bunun aksiyon
  // alt kümesini türetir (transient state değişince aksiyon referansı değişmez → izolasyon).
  // `useMemo`: yalnızca veri veya geçici durumlardan biri değişince yeni nesne üretilir;
  // aksi hâlde tüketiciler gereksiz yere yeniden render edilmez.
  const value = useMemo<AppContextValue>(() => ({
    data, hydrated, syncStatus, cloudConflict, resolveCloudConflict, isQuestCelebrating, isHistoryArchiveOpen, setIsQuestCelebrating, setNickname, recoverIdentity, adoptNetworkIdentity, updateShowcase, addMovie, deleteMovie, startWatchingMovie, togglePauseWatchingMovie, cancelWatchingMovie, canRateMovieWithTimer, startRewatchingMovie, togglePauseRewatchingMovie, cancelRewatchingMovie, canRateRewatchWithTimer, rewatchMovie, watchMovie, unwatchMovie, updateHistoryRating, addSeries, deleteSeries, addEpisodes, restoreEpisodes, watchEpisode, watchSeriesUpTo, canWatchEpisode, unwatchEpisode, deleteEpisode, addGenre, deleteGenre, renameGenre, addReviewTag, deleteReviewTag, renameReviewTag, setTagSentiment, editMovie, editSeries, addCollection, deleteCollection, renameCollection, setMovieCollection, setMoviePastQueue, setSeriesPastQueue, rateSeriesBulk, clearSeriesRatings, clearSeriesEpisodeRatings, exportData, archiveHistory, openHistoryArchive, closeHistoryArchive, importData, importLegacyData, resetData, exportShareList, importShareList, toasts, showToast, dismissToast, achievementToasts, levelUpData, seasonCompleteData, dismissLevelUp, dismissSeasonComplete, isContractCelebrating, contractCelebrationData, requestContractCelebration, dismissContractCelebration, setContractCompletionPending, toggleLockedNames, toggleBadgeDetails, toggleReducedMotion, toggleFastCelebrations, xpGainData, coinGainData, queuedCoinGain, levelUpQueuedRef, contractCelebratingRef, contractQueuedRef, questCelebratingRef, questQueuedRef, levelUpOpenRef, seasonOpenRef, seasonQueuedRef, xpGainOpenRef, updateAIHistory, addCriterion, editCriterion, deleteCriterion, updateAltWatchTemplate, updateTheme, weeklyPlan: data.weeklyPlan || [], addPlanItem, deletePlanItem, updatePlanItem, grantXp, grantCoins, grantContractReward, purchaseItem, equipItem, activateItem, pinContract, consumeEffect, setSeriesRuntime, markMarketIntroSeen, rerollMarket, grantItem, recordMarketOutcome, toggleNotifications, toggleShareWatched, toggleSharePastWatched, toggleSpecificNotification, forceXpSync, syncAchievements, forceCloudUpload, getCloudUploadOwnerWarning, forceCloudDownload, abandonMedia, reviveMedia, resolveDuel, resolveDuelTie, skipDuel, setDuelRounds, applyCalibrationSuggestion, setExternalActions
  }), [
    data, hydrated, syncStatus, cloudConflict, isQuestCelebrating, isHistoryArchiveOpen, toasts, achievementToasts,
    levelUpData, seasonCompleteData, isContractCelebrating, contractCelebrationData,
    xpGainData, coinGainData, queuedCoinGain,
    resolveCloudConflict, adoptNetworkIdentity, setContractCompletionPending,
    ...actionDeps,
  ]);

  const actionsValue = useMemo<ActionsSlice>(() => {
    const { data: _d, syncStatus: _ss, isQuestCelebrating: _iqc, toasts: _t, achievementToasts: _at, levelUpData: _lud, seasonCompleteData: _scd, xpGainData: _xgd, coinGainData: _cgd, weeklyPlan: _wp, isHistoryArchiveOpen: _ihao, ...rest } = value;
    return rest;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- sadece aksiyon ref'leri; state değişimi cache'i bozmaz
  }, actionDeps);

  return (
    <LibraryContext.Provider value={librarySlice}>
      <GamificationContext.Provider value={gamificationSlice}>
        <SettingsContext.Provider value={settingsSlice}>
          <TimerContext.Provider value={timerSlice}>
            <MarketContext.Provider value={marketSlice}>
              <ActionsContext.Provider value={actionsValue}>
                <AppContext.Provider value={value}>
                  {children}
                </AppContext.Provider>
              </ActionsContext.Provider>
            </MarketContext.Provider>
          </TimerContext.Provider>
        </SettingsContext.Provider>
      </GamificationContext.Provider>
    </LibraryContext.Provider>
  );
}

function updateStreak(data: ExtendedAppData): number {
  const today = todayStr();
  if (data.dailyStreakDate === today) return data.dailyStreak;
  if (data.dailyStreakDate) {
    if (daysBetween(data.dailyStreakDate, today) === 1) return data.dailyStreak + 1;
    if (daysBetween(data.dailyStreakDate, today) > 1) return 1;
  }
  return 1;
}

/**
 * Seri Kalkanı: bir günlük kaçırma durumunda seriyi sıfırlamak yerine
 * kalkan hakkını harcayıp seriyi korur. Kalkan yoksa normal davranış.
 */
function applyStreakForWatch(data: ExtendedAppData): { dailyStreak: number; activeEffects?: ExtendedAppData['activeEffects'] } {
  const today = todayStr();
  const gap = data.dailyStreakDate ? daysBetween(data.dailyStreakDate, today) : 0;
  if (gap > 1 && activeEffectCharges(data, 'util_streak_shield') > 0) {
    const shielded = consumeEffectCharge(data, 'util_streak_shield');
    return { dailyStreak: data.dailyStreak + 1, activeEffects: shielded.activeEffects };
  }
  if (gap > 1) {
    const freeze = (data.activeEffects || []).find(
      (effect) =>
        effect.itemId === 'util_streak_freeze' &&
        (effect.charges ?? 1) > 0 &&
        (!effect.expiresAt || new Date(effect.expiresAt).getTime() > Date.now()),
    );
    if (freeze) {
      const frozen = consumeEffectCharge(data, 'util_streak_freeze');
      return { dailyStreak: data.dailyStreak + 1, activeEffects: frozen.activeEffects };
    }
  }
  return { dailyStreak: updateStreak(data) };
}
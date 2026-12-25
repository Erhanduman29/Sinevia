import { levelFromXp } from './xp';
import type { AppStateV3 } from '../types/appState';
import { SAVE_SCHEMA_VERSION } from '../types/sync';
import type { SaveEnvelope, SyncSnapshotSummary } from '../types/sync';
// Defter yardımcıları TEK yerde (src/lib/xpLedger.ts) tanımlıdır; buradan
// yeniden dışa aktarılır ki sözleşme tüketicileri aynı davranışı görsün.
import { summarizeXpLedger } from './xpLedger';
export { XP_EVENT_SOURCES, xpEventKey, hasXpEvent, summarizeXpLedger } from './xpLedger';

/* =========================================================================
   SENKRON SÖZLEŞMESİ — SAF YARDIMCILAR (React YOK)
   -------------------------------------------------------------------------
   Bu modül bilinçli olarak yan etkisizdir: storage, ağ, React, tarih/rastgele
   üretimi YAPMAZ. `updatedAt`/`deviceId` gibi değerler çağırandan gelir.
   Böylece aynı girdi her zaman aynı çıktıyı verir ve test edilebilir.

   REVİZYON KURALLARI (tek doğru kaynak: docs/sync-contract.md)
   -----------------------------------------------------------
   1. Sunucu revizyonu OTORİTEDİR. İstemci asla kendi kafasına göre revizyon
      "artırmaz"; commit yanıtındaki değeri yazar. `nextRevision` YALNIZ
      sunucusuz/yerel modda ve/or commit sonrası yerel sayaç için kullanılır.
   2. Commit yalnızca `baseRevision === sunucu revizyonu` iken yapılabilir.
      Sunucu tarafı bunu atomik olarak doğrular (tek UPDATE ... WHERE revision).
   3. Uyuşmazlık = çakışma. Karar `ConflictChoice` ile verilir; sessizce
      üzerine YAZILMAZ.
   4. `saveHash` aynıysa yükleme atlanır (`up-to-date`).
   ========================================================================= */

/**
 * Anahtar sırasından bağımsız, deterministik JSON üretir.
 *
 * Kurallar:
 *  - nesne anahtarları sözlüksel sıralanır,
 *  - `undefined` değerli anahtarlar (ve `undefined` dizi elemanları) atlanır,
 *    dizi elemanları `null` yazılır (JSON.stringify ile aynı davranış),
 *  - `NaN` / `Infinity` → `null` (JSON.stringify ile aynı).
 */
export function stableStringify(value: unknown): string {
  if (value === undefined) return 'null';
  if (value === null || typeof value !== 'object') return JSON.stringify(value) ?? 'null';
  if (Array.isArray(value)) {
    return `[${value.map((item) => (item === undefined ? 'null' : stableStringify(item))).join(',')}]`;
  }
  const record = value as Record<string, unknown>;
  const keys = Object.keys(record).filter((key) => record[key] !== undefined).sort();
  return `{${keys.map((key) => `${JSON.stringify(key)}:${stableStringify(record[key])}`).join(',')}}`;
}

/**
 * FNV-1a (32 bit) — kripto bağımlılığı YOK, tarayıcı/Node aynı sonucu verir.
 * Çıktı: `fnv1a-<8 hex>-<uzunluk base36>`. Uzunluk eklemek kısa-girdi
 * çakışmalarını pratikte ortadan kaldırır.
 */
export function fnv1aHash(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return `fnv1a-${hash.toString(16).padStart(8, '0')}-${input.length.toString(36)}`;
}

/**
 * Gövde için kararlı parmak izi. Boşluk/sıralama farkı hash'i değiştirmez,
 * içerik farkı (sayı, string, dizi sırası) değiştirir.
 */
export function makeSaveHash(payload: unknown): string {
  return fnv1aHash(stableStringify(payload));
}

/**
 * Çakışma parmak izine GİREN üst düzey alanlar.
 *
 * Bu liste bilinçli bir "beyaz liste"dir: yeni bir alan eklenirse otomatik
 * olarak çakışmaya dahil olmaz. Yalnızca kullanıcının işlediği gerçek veri
 * (kütüphane, XP, görev, envanter vb.) burada yer alır.
 */
const CONFLICT_CONTENT_KEYS = [
  'movies',
  'series',
  'collections',
  'history',
  'genres',
  'removedSeriesTitles',
  'criteria',
  'showcase',
  'achievements',
  'xpEvents',
  'coinLedger',
  'inventory',
  'perks',
  'weeklyPlan',
  'archivedStats',
  'historyArchiveCutoff',
] as const;

/** Görevlerde çakışmaya giren çekirdek alanlar (sayaç/rozet/ceza hariç). */
const CONFLICT_QUEST_KEYS = [
  'activeQuestId',
  'questAcceptedAt',
  'completedQuests',
  'activeContract',
  'contractHistory',
] as const;

function compareText(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function sortByKey<T>(value: unknown, key: (item: T) => string): T[] {
  if (!Array.isArray(value)) return [];
  return [...(value as T[])].sort((a, b) => compareText(key(a), key(b)));
}

function sortStrings(value: unknown): string[] {
  return Array.isArray(value) ? value.map(String).sort(compareText) : [];
}

/** Nesnenin kopyasında yalnızca cihaz/saat kaynaklı alanları çıkarır. */
function omitKeys<T extends Record<string, unknown>>(value: T, keys: readonly string[]): Record<string, unknown> {
  const copy: Record<string, unknown> = { ...value };
  for (const key of keys) delete copy[key];
  return copy;
}

/**
 * Yalnızca GERÇEK kullanıcı içeriğinin parmak izi.
 *
 * Amaç: "işlenmiş bir veri kaybolmasın" güvenliğini korurken, saat/revizyon/
 * cihaz kimliği, tema, eğitim ilerlemesi, market sayaçları gibi cihaza özel
 * veya türetilmiş alanların gereksiz çakışma üretmesini engellemek.
 *
 * Dizi sırası da önemsizdir: aynı filmler farklı sırada diye çakışma olmaz.
 */
export function makeConflictHash(state: AppStateV3): string {
  const source = asRecord(state);
  const content: Record<string, unknown> = {};
  for (const key of CONFLICT_CONTENT_KEYS) content[key] = source[key];

  const quests = asRecord(source.quests);
  content.quests = {
    activeQuestId: quests.activeQuestId ?? null,
    questAcceptedAt: quests.questAcceptedAt ?? null,
    completedQuests: sortStrings(quests.completedQuests),
    activeContract: quests.activeContract ?? null,
    contractHistory: sortByKey<{ instanceId?: string }>(
      quests.contractHistory,
      (item) => String(item?.instanceId ?? ''),
    ),
  };

  // Otomatik sayaçlar (dailyStreak, duello sayıları, market istatistikleri)
  // çakışma hesabına GİRMEZ: kullanıcı hiçbir şey yapmadan kendiliğinden
  // değişirler ve kalıcı kayıtları geçmiş/XP defterlerinde tutulur.

  content.movies = sortByKey<Record<string, unknown>>(source.movies, (item) => String(item?.id ?? ''))
    .map((movie) => omitKeys(movie, ['startedAt', 'addedAt']));
  content.series = sortByKey<Record<string, unknown>>(source.series, (item) => String(item?.id ?? ''))
    .map((series) => omitKeys(series, ['addedAt']));
  content.collections = sortByKey<{ id?: string }>(source.collections, (item) => String(item?.id ?? ''));
  content.history = sortByKey<Record<string, unknown>>(
    source.history,
    (item) => `${String(item?.watchedAt ?? '')}|${String(item?.id ?? '')}`,
  ).map((entry) => omitKeys(entry, ['startedAt']));
  content.genres = sortStrings(source.genres);
  content.removedSeriesTitles = sortStrings(source.removedSeriesTitles);
  content.criteria = sortByKey<{ id?: string; name?: string }>(
    source.criteria,
    (item) => String(item?.id ?? item?.name ?? ''),
  );
  content.showcase = sortByKey<{ id?: string; type?: string }>(
    source.showcase,
    (item) => `${item?.type ?? ''}|${item?.id ?? ''}`,
  );
  content.achievements = sortByKey<Record<string, unknown>>(
    source.achievements,
    (item) => String(item?.achievementId ?? ''),
  ).map((item) => ({
    achievementId: item.achievementId,
    // `current` ve `unlockedAt` türetilmiş sayılardır; açılmış KADEMELER
    // gerçek işlenmiş veridir ve o korunur.
    unlockedTiers: sortStrings(item.unlockedTiers),
    tierDates: item.tierDates ?? {},
  }));
  content.xpEvents = sortByKey<{ createdAt?: string; id?: string }>(
    source.xpEvents,
    (item) => `${item?.createdAt ?? ''}|${item?.id ?? ''}`,
  );
  content.coinLedger = sortByKey<{ createdAt?: string; id?: string }>(
    source.coinLedger,
    (item) => `${item?.createdAt ?? ''}|${item?.id ?? ''}`,
  );
  content.inventory = sortByKey<Record<string, unknown>>(
    source.inventory,
    (item) => String(item?.itemId ?? ''),
  ).map((entry) => omitKeys(entry, ['acquiredAt']));
  content.perks = sortStrings(source.perks);
  content.weeklyPlan = sortByKey<Record<string, unknown>>(
    source.weeklyPlan,
    (item) => `${String(item?.date ?? '')}|${String(item?.time ?? '')}|${String(item?.id ?? '')}`,
  ).map((item) => omitKeys(item, ['createdAt']));

  return makeSaveHash(content);
}

/** Geriye dönük uyum: çağrıldığı yerlerde "içerik" adı kullanılıyor. */
export function makeContentHash(payload: unknown): string {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return makeSaveHash(payload);
  }
  return makeConflictHash(payload as AppStateV3);
}

/** İki hash aynı kaydı mı temsil ediyor? Boş/eksik hash "aynı" SAYILMAZ. */
export function sameSaveHash(a: string | null | undefined, b: string | null | undefined): boolean {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  if (a.length === 0 || b.length === 0) return false;
  return a === b;
}

/** Sonraki yerel revizyon: geçersiz/negatif değerlerde 1'e döner. */
export function nextRevision(revision: number): number {
  if (!Number.isFinite(revision) || revision < 0) return 1;
  return Math.floor(revision) + 1;
}

/**
 * Bulut revizyonu yerelden ileride mi? (yalnız indirme yönünde güvenli)
 * Eşitlik "zaten güncel" demektir; asla `true` dönmemeli.
 */
export function canFastForward(localRevision: number, cloudRevision: number): boolean {
  if (!Number.isFinite(localRevision) || !Number.isFinite(cloudRevision)) return false;
  if (localRevision < 0 || cloudRevision < 0) return false;
  return cloudRevision > localRevision;
}

export interface BuildSaveEnvelopeInput {
  payload: AppStateV3;
  ownerAgentId: string | null;
  /** Sunucunun atadığı (veya yerel moddaki) revizyon. */
  revision: number;
  deviceId: string;
  /** Verilmezse `payload.updatedAt` kullanılır. */
  updatedAt?: string;
}

/**
 * Zarfı kurar. `saveHash` DAİMA `payload`'dan hesaplanır; çağıranın verdiği
 * bir hash kabul edilmez (aksi halde istemci/sunucu hash'i ayrışabilir).
 */
export function buildSaveEnvelope(input: BuildSaveEnvelopeInput): SaveEnvelope {
  const { payload } = input;
  return {
    schemaVersion: SAVE_SCHEMA_VERSION,
    ownerAgentId: input.ownerAgentId,
    revision: Number.isFinite(input.revision) ? Math.max(0, Math.floor(input.revision)) : 0,
    updatedAt: input.updatedAt ?? payload.updatedAt,
    deviceId: input.deviceId,
    saveHash: makeSaveHash(payload),
    payload,
  };
}

/**
 * Çakışma diyaloğu için hafif özet. Sayımlar "içerik" odaklıdır:
 *  - movies / series: kayıt sayısı,
 *  - achievements: en az bir kademesi açılmış başarım sayısı,
 *  - quests: completedQuests uzunluğu,
 *  - totalXp: defter toplamı, level: ondan türetilir.
 */
export function buildSyncSummary(state: AppStateV3): SyncSnapshotSummary {
  const events = Array.isArray(state.xpEvents) ? state.xpEvents : [];
  const totalXp = summarizeXpLedger(events).totalXp;
  const achievements = Array.isArray(state.achievements) ? state.achievements : [];
  const completedQuests = state.quests && Array.isArray(state.quests.completedQuests)
    ? state.quests.completedQuests
    : [];

  return {
    totalXp,
    level: levelFromXp(totalXp).level,
    movies: Array.isArray(state.movies) ? state.movies.length : 0,
    series: Array.isArray(state.series) ? state.series.length : 0,
    achievements: achievements.filter((item) => Array.isArray(item?.unlockedTiers) && item.unlockedTiers.length > 0).length,
    quests: completedQuests.length,
    history: Array.isArray(state.history) ? state.history.length : 0,
    coins: typeof state.coins === 'number' && Number.isFinite(state.coins) ? state.coins : 0,
    inventory: Array.isArray(state.inventory) ? state.inventory.length : 0,
    updatedAt: typeof state.updatedAt === 'string' ? state.updatedAt : '',
  };
}

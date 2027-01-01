import { describe, expect, test, vi, beforeEach, afterEach } from 'vitest';
import { reconcileRewards, rootReducer, type ExtendedAppData } from '../context/AppContext';
import { ACHIEVEMENT_DEFS } from '../lib/achievements';
import { CONTRACT_DEFS } from '../lib/contracts';
import { LIFETIME_QUEST_COINS, coinBalance, hasCoinTx } from '../lib/coins';
import { QUEST_DEFS } from '../lib/quests';
import { hasXpEvent, sumXpEvents } from '../lib/xpLedger';
import { inventoryQuantity } from '../lib/coins';

const storageMap = new Map<string, string>();
const fakeStorage = {
  getItem: (k: string) => storageMap.get(k) ?? null,
  setItem: (k: string, v: string) => void storageMap.set(k, v),
  removeItem: (k: string) => void storageMap.delete(k),
  clear: () => storageMap.clear(),
  key: (i: number) => Array.from(storageMap.keys())[i] ?? null,
  get length() {
    return storageMap.size;
  },
};

beforeEach(() => {
  storageMap.clear();
  vi.stubGlobal('localStorage', fakeStorage);
});
afterEach(() => {
  vi.unstubAllGlobals();
});

function baseState(): ExtendedAppData {
  return {
    movies: [], series: [], removedSeriesTitles: [], collections: [], genres: [],
    reviewTags: [], history: [],
    achievements: ACHIEVEMENT_DEFS.map((def) => ({
      achievementId: def.id,
      current: 0,
      unlockedTiers: [],
      tierDates: {},
      lastNotifiedTier: null,
    })),
    criteria: [], xp: 0, level: 1, totalXp: 0, xpEvents: [],
    lastWatchDate: null, dailyStreak: 0, dailyStreakDate: null,
    theme: 'premium-dark', altWatchTemplate: '', weeklyPlan: [], notificationsEnabled: false,
    coins: 150,
    coinLedger: [{
      id: 'welcome', amount: 150, kind: 'welcome', label: 'Pazar açılış hediyesi',
      refId: 'welcome', createdAt: '2026-01-01T00:00:00.000Z',
    }],
    inventory: [], equipped: {}, activeEffects: [],
    marketStats: {
      purchases: 0, coinsSpent: 0, contractsCompleted: 0,
      contractsFailed: 0, weeklyContractsFailed: 0, contractsCancelled: 0,
    },
  } as unknown as ExtendedAppData;
}

describe('reconcileRewards — görev/kontrat/başarım geriye dönük uzlaştırma', () => {
  test('tamamlanmış görevin XP ve coin ödülünü bir kez yazar', () => {
    const quest = QUEST_DEFS.find((q) => !q.itemReward)!;
    const state = baseState();
    const quests = { completedQuests: [quest.id], contractHistory: [] };
    const expectedCoins = quest.coinReward ?? LIFETIME_QUEST_COINS[quest.rarity] ?? 20;

    const once = reconcileRewards(state, quests);
    expect(hasXpEvent(once.xpEvents || [], 'quest', `quest:${quest.id}`)).toBe(true);
    expect(hasCoinTx(once.coinLedger || [], `quest:${quest.id}`)).toBe(true);
    expect(once.totalXp).toBeGreaterThanOrEqual(quest.xpReward);
    // XP defteri toplamla tutarlı.
    expect(once.totalXp).toBe(sumXpEvents(once.xpEvents || []));
    const questCoinTx = once.coinLedger?.find((tx) => tx.refId === `quest:${quest.id}`);
    expect(questCoinTx?.amount).toBe(expectedCoins);

    const twice = reconcileRewards(once, quests);
    expect(twice.totalXp).toBe(once.totalXp);
    expect(twice.xpEvents?.length).toBe(once.xpEvents?.length);
    expect(coinBalance(twice)).toBe(coinBalance(once));
    expect(twice.coinLedger?.filter((tx) => tx.refId === `quest:${quest.id}`)).toHaveLength(1);
  });

  test('item ödüllü görevde coin verilmez ve envanter geriye dönük eklenmez', () => {
    const quest = QUEST_DEFS.find((q) => q.itemReward)!;
    const result = reconcileRewards(baseState(), {
      completedQuests: [quest.id],
      contractHistory: [],
    });
    expect(hasXpEvent(result.xpEvents || [], 'quest', `quest:${quest.id}`)).toBe(true);
    expect(hasCoinTx(result.coinLedger || [], `quest:${quest.id}`)).toBe(false);
    expect(inventoryQuantity(result, quest.itemReward!)).toBe(0);
  });

  test('100 izlenmiş film (geçmiş kaydı olmasa bile) sinefil ve izleme başarımlarını kazandırır', () => {
    const state = baseState();
    state.movies = Array.from({ length: 100 }, (_, i) => ({
      id: `m${i}`, title: `Film ${i}`, watched: true, isPastWatch: false,
      genres: [], addedAt: '2025-01-01T00:00:00.000Z',
    })) as any;

    const once = reconcileRewards(state, { completedQuests: [], contractHistory: [] });
    const ach = (id: string) => once.achievements?.find((a) => a.achievementId === id);
    expect(ach('movie_add')?.unlockedTiers).toEqual(expect.arrayContaining(['bronze', 'silver', 'gold', 'platinum']));
    expect(ach('total_watch')?.unlockedTiers).toEqual(expect.arrayContaining(['bronze', 'silver', 'gold']));
    expect(ach('cinephile')?.unlockedTiers).toContain('emerald');
    expect(hasXpEvent(once.xpEvents || [], 'achievement', 'ach:cinephile:emerald')).toBe(true);
    expect(once.totalXp).toBe(sumXpEvents(once.xpEvents || []));
    expect(once.totalXp).toBeGreaterThanOrEqual(600);
    expect(coinBalance(once)).toBeGreaterThan(150);

    const twice = reconcileRewards(once, { completedQuests: [], contractHistory: [] });
    expect(twice.totalXp).toBe(once.totalXp);
    expect(twice.xpEvents?.length).toBe(once.xpEvents?.length);
    expect(coinBalance(twice)).toBe(coinBalance(once));
    expect(twice.achievements?.find((a) => a.achievementId === 'cinephile')?.unlockedTiers)
      .toEqual(ach('cinephile')?.unlockedTiers);
  });

  test('kontrat geçmişi XP/coin ve kontrat sayacı/başarımını geriye dönük tamamlar', () => {
    const contract = CONTRACT_DEFS[0];
    const state = baseState();
    const quests = {
      completedQuests: [],
      contractHistory: [{
        instanceId: 'ci_1', contractId: contract.id,
        startedAt: 1, completedAt: 2, xp: 100, coins: 20, free: false,
      }],
    };

    const once = reconcileRewards(state, quests);
    expect(hasXpEvent(once.xpEvents || [], 'contract', 'contract:ci_1')).toBe(true);
    expect(hasCoinTx(once.coinLedger || [], 'contract:ci_1')).toBe(true);
    expect(once.marketStats?.contractsCompleted).toBe(1);
    expect(once.achievements?.find((a) => a.achievementId === 'contract_finisher')?.unlockedTiers)
      .toContain('bronze');
    expect(once.totalXp).toBe(sumXpEvents(once.xpEvents || []));
    expect(once.totalXp).toBeGreaterThanOrEqual(115);

    const twice = reconcileRewards(once, quests);
    expect(twice.totalXp).toBe(once.totalXp);
    expect(twice.xpEvents?.length).toBe(once.xpEvents?.length);
    expect(twice.marketStats?.contractsCompleted).toBe(1);
    expect(coinBalance(twice)).toBe(coinBalance(once));
  });

  test('GRANT_CONTRACT_REWARD: coin kaydı varken eksik XP tamamlanır, çift sayılmaz', () => {
    let state = baseState();
    // Eski hatalı akışı taklit et: coin yazılmış, XP yazılmamış.
    state = rootReducer(state, {
      type: 'GRANT_COINS', amount: 25, kind: 'contract',
      label: 'Test görevi', refId: 'contract:1',
    } as any);
    state.marketStats = { ...state.marketStats!, contractsCompleted: 1 };

    const repaired = rootReducer(state, {
      type: 'GRANT_CONTRACT_REWARD', xp: 500, coins: 25, refId: 'contract:1', label: 'Test görevi',
    } as any);
    expect(hasXpEvent(repaired.xpEvents || [], 'contract', 'contract:1')).toBe(true);
    expect(repaired.coinLedger?.filter((tx) => tx.refId === 'contract:1')).toHaveLength(1);
    expect(repaired.marketStats?.contractsCompleted).toBe(1);
    expect(repaired.totalXp).toBe(sumXpEvents(repaired.xpEvents || []));

    const duplicate = rootReducer(repaired, {
      type: 'GRANT_CONTRACT_REWARD', xp: 500, coins: 25, refId: 'contract:1', label: 'Test görevi',
    } as any);
    expect(duplicate.totalXp).toBe(repaired.totalXp);
    expect(duplicate.coinLedger?.filter((tx) => tx.refId === 'contract:1')).toHaveLength(1);
    expect(duplicate.marketStats?.contractsCompleted).toBe(1);
  });
});

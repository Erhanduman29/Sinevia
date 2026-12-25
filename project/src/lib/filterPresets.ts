/**
 * İsimli filtre ön ayarları (v5.8) - localStorage tabanlı.
 *
 * Filmler ve Geçmiş sayfalarında kullanıcı o anki filtre kombinasyonunu
 * isim vererek kaydedebilir, uygulayabilir ve silebilir. Her kapsam için
 * en fazla 5 ön ayar saklanır.
 */
export const MAX_FILTER_PRESETS = 5;

export interface FilterPreset<T = unknown> {
  id: string;
  name: string;
  value: T;
  savedAt: number;
}

export interface SaveFilterPresetResult<T = unknown> {
  ok: boolean;
  reason?: 'empty' | 'limit' | 'storage';
  presets: FilterPreset<T>[];
}

const STORAGE_PREFIX = 'sinevia_filter_presets_v1_';

function storageKey(scope: string): string {
  return `${STORAGE_PREFIX}${scope}`;
}

function isPreset(value: unknown): value is FilterPreset<unknown> {
  if (!value || typeof value !== 'object') return false;
  const record = value as Record<string, unknown>;
  return (
    typeof record.id === 'string' &&
    typeof record.name === 'string' &&
    record.name.trim().length > 0 &&
    'value' in record
  );
}

/** Kapsam için kayıtlı ön ayarları okur (bozuk veri / kota durumunda boş liste). */
export function loadFilterPresets<T = unknown>(scope: string): FilterPreset<T>[] {
  try {
    const raw = localStorage.getItem(storageKey(scope));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(isPreset)
      .slice(0, MAX_FILTER_PRESETS)
      .map((item) => ({
        id: item.id,
        name: item.name.trim(),
        value: item.value as T,
        savedAt: typeof (item as { savedAt?: unknown }).savedAt === 'number'
          ? (item as { savedAt: number }).savedAt
          : 0,
      }));
  } catch {
    return [];
  }
}

function writeFilterPresets<T>(scope: string, presets: FilterPreset<T>[]): boolean {
  try {
    localStorage.setItem(storageKey(scope), JSON.stringify(presets.slice(0, MAX_FILTER_PRESETS)));
    return true;
  } catch {
    return false;
  }
}

/**
 * Yeni ön ayar kaydeder. Aynı isim varsa üzerine yazar; kapsam başına
 * en fazla `MAX_FILTER_PRESETS` (5) isim tutulur.
 */
export function saveFilterPreset<T>(
  scope: string,
  name: string,
  value: T,
): SaveFilterPresetResult<T> {
  const trimmed = name.trim();
  const current = loadFilterPresets<T>(scope);
  if (!trimmed) return { ok: false, reason: 'empty', presets: current };

  const existingIndex = current.findIndex((item) => item.name.toLocaleLowerCase('tr-TR') === trimmed.toLocaleLowerCase('tr-TR'));
  let next: FilterPreset<T>[];
  if (existingIndex >= 0) {
    next = current.map((item, index) =>
      index === existingIndex
        ? { ...item, name: trimmed, value, savedAt: Date.now() }
        : item,
    );
  } else {
    if (current.length >= MAX_FILTER_PRESETS) {
      return { ok: false, reason: 'limit', presets: current };
    }
    next = [
      ...current,
      { id: `fp_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`, name: trimmed, value, savedAt: Date.now() },
    ];
  }
  if (!writeFilterPresets(scope, next)) {
    return { ok: false, reason: 'storage', presets: current };
  }
  return { ok: true, presets: next };
}

/** Adı verilen ön ayarı siler. */
export function deleteFilterPreset<T>(scope: string, id: string): FilterPreset<T>[] {
  const next = loadFilterPresets<T>(scope).filter((item) => item.id !== id);
  writeFilterPresets(scope, next);
  return next;
}

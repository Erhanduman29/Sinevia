import type { YearValue } from '../types';

/**
 * Yil degerini tek bicime (metin) getirir (v5.8).
 *
 * Eski kayitlarda sayisal yil (orn. 2024) gelebilir; arayuz ve veri modeli
 * her zaman metin bekler. Gecersiz / bos / aralik disi degerler bos metin olur.
 */
export function normalizeYear(value: unknown): YearValue {
  if (value == null) return '';
  let parsed: number;
  if (typeof value === 'number') {
    parsed = value;
  } else if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) return '';
    const match = trimmed.match(/^(\d{4})$/);
    if (!match) return '';
    parsed = Number(match[1]);
  } else {
    return '';
  }
  if (!Number.isFinite(parsed)) return '';
  const rounded = Math.trunc(parsed);
  if (rounded !== parsed) return '';
  if (rounded < 1800 || rounded > 2200) return '';
  return String(rounded);
}

interface YearBearing {
  year?: unknown;
}

/**
 * Film / dizi / gecmis listelerindeki eski sayisal yillari metne cevirir.
 * Girdi dizilerini degistirmez; yalnizca yil alani farkli olan kayitlari kopyalar.
 */
export function normalizeYearFields<T extends YearBearing>(items: T[]): T[] {
  if (!Array.isArray(items)) return items;
  let changed = false;
  const mapped = items.map((item) => {
    if (!item || typeof item !== 'object') return item;
    // Yıl alanı hiç yoksa ekleme (eski test/veri uyumu); varsa normalize et.
    if (!Object.prototype.hasOwnProperty.call(item, 'year')) return item;
    const raw = item.year;
    const normalized = normalizeYear(raw);
    if (raw === normalized) return item;
    changed = true;
    return { ...item, year: normalized };
  });
  return changed ? mapped : items;
}

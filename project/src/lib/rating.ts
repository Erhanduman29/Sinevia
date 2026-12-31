/**
 * Puanlari kullaniciya gosterilecek bicime getirir: en yakin 0,5'e yuvarlar.
 * Tam (8) ve buguklu (8.5) disindaki degerler arayuzde asla gorunmez.
 */
export function roundHalfRating(value: number): number {
  if (!Number.isFinite(value)) return value;
  const clamped = Math.min(10, Math.max(1, value));
  return Math.round(clamped * 2) / 2;
}

export type RatingBandId = 'masterpiece' | 'great' | 'good' | 'average' | 'low' | 'terrible' | 'unrated';

/**
 * TEK PUAN BANDI TABLOSU (v5.8).
 *
 * Renkler ve esikler Geçmiş sekmesindeki `ratingBgClass` paletiyle birebir
 * aynidir. Istatistik, Ag filtresi ve diger tum puan gostergeleri bu tabloyu
 * kullanir; boylece ayni puan her yerde ayni renk ve isimle gorunur.
 */
export interface RatingBandDef {
  id: RatingBandId;
  label: string;
  range: string;
  min: number | null;
  max: number | null;
  /** Geçmiş sekmesi puan cipiyle birebir ayni arka plan sinifi. */
  bgClass: string;
  /** Geçmiş sekmesiyle ayni kenarlik rengi. */
  borderClass: string;
  /** Istatistik çubuklari için gradyan. */
  barClass: string;
  /** Istatistik metin tonu. */
  colorClass: string;
  /** Istatistik kart kenarlik tonu. */
  borderTintClass: string;
  /** Slider, rozet ve vurgulu puan gostergeleri icin ham renk. */
  colorHex: string;
}

export const RATING_BANDS: readonly RatingBandDef[] = [
  {
    id: 'masterpiece',
    label: 'Başyapıt',
    range: '10',
    min: 10,
    max: 10,
    bgClass: 'bg-gradient-to-br from-blue-500 to-blue-600 text-white',
    borderClass: 'border-blue-500',
    barClass: 'from-blue-500 to-blue-600',
    colorClass: 'text-blue-300',
    borderTintClass: 'border-blue-500/30',
    colorHex: '#3b82f6',
  },
  {
    id: 'great',
    label: 'Çok İyi',
    range: '9.0 - 9.5',
    min: 9,
    max: 9.5,
    bgClass: 'bg-gradient-to-br from-emerald-600 to-emerald-700 text-white',
    borderClass: 'border-emerald-500',
    barClass: 'from-emerald-600 to-emerald-700',
    colorClass: 'text-emerald-300',
    borderTintClass: 'border-emerald-500/30',
    colorHex: '#16a34a',
  },
  {
    id: 'good',
    label: 'İyi',
    range: '7.0 - 8.5',
    min: 7,
    max: 8.5,
    bgClass: 'bg-gradient-to-br from-green-500 to-green-600 text-white',
    borderClass: 'border-green-500',
    barClass: 'from-green-500 to-green-600',
    colorClass: 'text-green-300',
    borderTintClass: 'border-green-500/30',
    colorHex: '#22c55e',
  },
  {
    id: 'average',
    label: 'Orta',
    range: '5.5 - 6.5',
    min: 5.5,
    max: 6.5,
    bgClass: 'bg-gradient-to-br from-yellow-400/100 to-yellow-500/100 text-ink-950',
    borderClass: 'border-yellow-400',
    barClass: 'from-yellow-400 to-yellow-500',
    colorClass: 'text-yellow-300',
    borderTintClass: 'border-yellow-500/30',
    colorHex: '#facc15',
  },
  {
    id: 'low',
    label: 'Kötü',
    range: '3.5 - 5.0',
    min: 3.5,
    max: 5,
    bgClass: 'bg-gradient-to-br from-orange-500 to-orange-600 text-white',
    borderClass: 'border-orange-400',
    barClass: 'from-orange-500 to-orange-600',
    colorClass: 'text-orange-300',
    borderTintClass: 'border-orange-500/30',
    colorHex: '#fb923c',
  },
  {
    id: 'terrible',
    label: 'Çok Kötü',
    range: '1.0 - 3.0',
    min: 1,
    max: 3,
    bgClass: 'bg-gradient-to-br from-red-500 to-red-600 text-white',
    borderClass: 'border-red-500',
    barClass: 'from-red-500 to-red-600',
    colorClass: 'text-red-300',
    borderTintClass: 'border-red-500/30',
    colorHex: '#f87171',
  },
  {
    id: 'unrated',
    label: 'Puanlanmadı',
    range: '-',
    min: null,
    max: null,
    bgClass: 'bg-ink-600 text-white',
    borderClass: 'border-ink-600',
    barClass: 'from-ink-600 to-ink-700',
    colorClass: 'text-ink-400',
    borderTintClass: 'border-ink-700/60',
    colorHex: '#94a3b8',
  },
] as const;

/** Puani olan (1-10) alti aralik; istatistik dagiliminda kullanilir. */
export const RATED_RATING_BANDS: readonly RatingBandDef[] = RATING_BANDS.filter((band) => band.id !== 'unrated');

/** Verilen puana karsilik gelen standart bandi dondurur. */
export function getRatingBand(rating: number | null | undefined): RatingBandDef {
  if (rating == null || !Number.isFinite(rating) || rating < 1) {
    return RATING_BANDS[RATING_BANDS.length - 1];
  }
  for (const band of RATING_BANDS) {
    if (band.id === 'unrated' || band.min == null || band.max == null) continue;
    if (rating >= band.min && rating <= band.max) return band;
  }
  // 0,5 adimlari disindaki (yuvarlanmamis) degerler en yakin ust banda duser.
  if (rating >= 10) return RATING_BANDS[0];
  if (rating >= 9) return RATING_BANDS[1];
  if (rating >= 7) return RATING_BANDS[2];
  if (rating >= 5.5) return RATING_BANDS[3];
  if (rating >= 3.5) return RATING_BANDS[4];
  return RATING_BANDS[5];
}

/** Puana gore standart bandin arka plan sinifi. */
export function ratingBandBgClass(rating: number | null | undefined): string {
  return getRatingBand(rating).bgClass;
}

/** "8+ Yuksek Puanli" filtresi gibi esik kontrolleri için. */
export const HIGH_RATING_BAND = RATING_BANDS[1];

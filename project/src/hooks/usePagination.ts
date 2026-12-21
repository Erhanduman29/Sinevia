import { useCallback, useEffect, useMemo, useState } from 'react';

/** Kullanıcıya sunulan sayfa boyutu seçenekleri. */
export const PAGE_SIZE_OPTIONS = [50, 100] as const;
export type PageSizeOption = (typeof PAGE_SIZE_OPTIONS)[number];

const PAGE_SIZE_STORAGE_KEY = 'sinevia_page_size';
const DEFAULT_PAGE_SIZE: PageSizeOption = 50;

function isPageSizeOption(value: number): value is PageSizeOption {
  return (PAGE_SIZE_OPTIONS as readonly number[]).includes(value);
}

function readStoredPageSize(): PageSizeOption {
  if (typeof window === 'undefined') return DEFAULT_PAGE_SIZE;
  try {
    const raw = Number(window.localStorage.getItem(PAGE_SIZE_STORAGE_KEY));
    return isPageSizeOption(raw) ? raw : DEFAULT_PAGE_SIZE;
  } catch {
    return DEFAULT_PAGE_SIZE;
  }
}

function persistPageSize(size: PageSizeOption): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(PAGE_SIZE_STORAGE_KEY, String(size));
  } catch {
    // localStorage kapalı/erişilemezse sessizce varsayılanla devam et.
  }
}

export interface UsePaginationOptions {
  /** Başlangıç sayfa boyutu (varsayılan 50). */
  pageSize?: number;
  /**
   * Bu değer değiştiğinde sayfa 1'e döner. Arama/filtre/sıralama anahtarlarını
   * tek bir string olarak geçmek için tasarlandı.
   */
  resetKey?: unknown;
}

/** Toplam öğe ve sayfa boyutundan sayfa sayısını üretir (en az 1). */
export function getPageCount(total: number, pageSize: number): number {
  const safeTotal = Math.max(0, Math.floor(total));
  const safeSize = Math.max(1, Math.floor(pageSize));
  return Math.max(1, Math.ceil(safeTotal / safeSize));
}

/** Sayfa numarasını geçerli aralığa sıkıştırır. */
export function clampPage(page: number, total: number, pageSize: number): number {
  return Math.min(Math.max(1, Math.floor(page)), getPageCount(total, pageSize));
}

/** Bir sayfanın dizi dilimini (0 tabanlı, bitiş hariç) hesaplar. */
export function getPageSlice(
  total: number,
  page: number,
  pageSize: number,
): { start: number; end: number } {
  const safeTotal = Math.max(0, Math.floor(total));
  const safeSize = Math.max(1, Math.floor(pageSize));
  const clamped = clampPage(page, safeTotal, safeSize);
  const start = safeTotal === 0 ? 0 : (clamped - 1) * safeSize;
  return { start, end: Math.min(start + safeSize, safeTotal) };
}

export interface UsePaginationResult {
  page: number;
  setPage: (page: number) => void;
  pageCount: number;
  pageSize: PageSizeOption;
  setPageSize: (size: number) => void;
  /** Dilim başlangıcı (0 tabanlı, dahil). */
  start: number;
  /** Dilim bitişi (0 tabanlı, hariç). */
  end: number;
  reset: () => void;
}

/**
 * Uzun listeleri sayfa sayfa göstermek için ortak sayfalama durumu.
 *
 * - Toplam öğe sayısı değişince sayfa otomatik olarak geçerli aralığa sıkıştırılır.
 * - `resetKey` değişince sayfa 1'e döner (filtre/arama değişiklikleri).
 * - Sayfa boyutu 50/100 arasından seçilir ve `localStorage`'da hatırlanır.
 */
export function usePagination(
  total: number,
  options: UsePaginationOptions = {},
): UsePaginationResult {
  const safeTotal = Math.max(0, Math.floor(total));
  const initialPageSize = options.pageSize && isPageSizeOption(options.pageSize)
    ? options.pageSize
    : readStoredPageSize();

  const [page, setPageState] = useState(1);
  const [pageSize, setPageSizeState] = useState<PageSizeOption>(initialPageSize);

  const pageCount = getPageCount(safeTotal, pageSize);

  const setPage = useCallback(
    (next: number) => {
      const clamped = clampPage(next, safeTotal, pageSize);
      setPageState((prev) => (prev === clamped ? prev : clamped));
    },
    [safeTotal, pageSize],
  );

  const reset = useCallback(() => setPageState(1), []);

  // Toplam küçüldüğünde (filtre sonrası) geçersiz sayfada kalma.
  useEffect(() => {
    setPageState((prev) => Math.min(prev, pageCount));
  }, [pageCount]);

  // Arama/filtre/sıralama değiştiğinde ilk sayfaya dön.
  useEffect(() => {
    setPageState(1);
  }, [options.resetKey]);

  const setPageSize = useCallback((size: number) => {
    const next = isPageSizeOption(size) ? size : DEFAULT_PAGE_SIZE;
    setPageSizeState(next);
    setPageState(1);
    persistPageSize(next);
  }, []);

  const { start, end } = getPageSlice(safeTotal, page, pageSize);

  return useMemo(
    () => ({ page, setPage, pageCount, pageSize, setPageSize, start, end, reset }),
    [page, setPage, pageCount, pageSize, setPageSize, start, end, reset],
  );
}

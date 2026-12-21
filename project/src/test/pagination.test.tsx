import { describe, expect, test } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  clampPage,
  getPageCount,
  getPageSlice,
} from '../hooks/usePagination';
import PaginationBar from '../components/PaginationBar';

describe('pagination yardımcıları', () => {
  test('getPageCount en az 1 döner ve yukarı yuvarlar', () => {
    expect(getPageCount(0, 50)).toBe(1);
    expect(getPageCount(1, 50)).toBe(1);
    expect(getPageCount(50, 50)).toBe(1);
    expect(getPageCount(51, 50)).toBe(2);
    expect(getPageCount(1000, 50)).toBe(20);
    expect(getPageCount(1000, 100)).toBe(10);
  });

  test('clampPage geçersiz sayfaları aralığa sıkıştırır', () => {
    expect(clampPage(0, 120, 50)).toBe(1);
    expect(clampPage(-5, 120, 50)).toBe(1);
    expect(clampPage(2, 120, 50)).toBe(2);
    expect(clampPage(99, 120, 50)).toBe(3);
  });

  test('getPageSlice doğru 0 tabanlı dilimi üretir', () => {
    expect(getPageSlice(0, 1, 50)).toEqual({ start: 0, end: 0 });
    expect(getPageSlice(120, 1, 50)).toEqual({ start: 0, end: 50 });
    expect(getPageSlice(120, 2, 50)).toEqual({ start: 50, end: 100 });
    expect(getPageSlice(120, 3, 50)).toEqual({ start: 100, end: 120 });
    // Geçersiz sayfa son sayfaya sıkışır.
    expect(getPageSlice(120, 99, 50)).toEqual({ start: 100, end: 120 });
  });
});

describe('PaginationBar', () => {
  const baseProps = {
    page: 2,
    pageCount: 3,
    total: 120,
    pageSize: 50,
    onPageChange: () => {},
    onPageSizeChange: () => {},
    targetId: 'liste',
    itemLabel: 'film',
  };

  test('tek sayfaya sığan liste için render edilmez', () => {
    const html = renderToStaticMarkup(
      <PaginationBar {...baseProps} page={1} pageCount={1} total={30} />,
    );
    expect(html).toBe('');
  });

  test('aralık metnini ve sayfa düğmelerini gösterir', () => {
    const html = renderToStaticMarkup(<PaginationBar {...baseProps} />);
    expect(html).toContain('film · ');
    expect(html).toContain('51–100 / 120');
    expect(html).toContain('aria-label="Sayfa 1"');
    expect(html).toContain('aria-label="Sayfa 2"');
    expect(html).toContain('aria-label="Sayfa 3"');
    expect(html).toContain('aria-label="Önceki sayfa"');
    expect(html).toContain('aria-label="Sonraki sayfa"');
    expect(html).toContain('aria-label="İlk sayfa"');
    expect(html).toContain('aria-label="Son sayfa"');
    expect(html).toContain('aria-current="page"');
  });

  test('ilk sayfada ilk/önceki düğmeleri devre dışıdır', () => {
    const html = renderToStaticMarkup(<PaginationBar {...baseProps} page={1} />);
    expect(html).toContain('aria-label="İlk sayfa"');
    expect(html).toContain('disabled=""');
    expect(html).not.toContain('aria-label="Sayfa 4"');
  });
});

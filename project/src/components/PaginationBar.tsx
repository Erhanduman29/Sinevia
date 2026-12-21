import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from 'lucide-react';
import { PAGE_SIZE_OPTIONS } from '../hooks/usePagination';

export interface PaginationBarProps {
  page: number;
  pageCount: number;
  total: number;
  pageSize: number;
  onPageChange: (page: number) => void;
  onPageSizeChange: (size: number) => void;
  /** Sayfa değişince yumuşak kaydırılacak listenin DOM kimliği. */
  targetId?: string;
  /** Aralık metninde kullanılacak öğe adı, örn. "film". */
  itemLabel?: string;
}

type PageToken = number | 'ellipsis';

function buildPageTokens(page: number, pageCount: number): PageToken[] {
  const wanted = new Set<number>([1, pageCount, page - 1, page, page + 1]);
  const pages = Array.from(wanted)
    .filter((value) => value >= 1 && value <= pageCount)
    .sort((a, b) => a - b);

  const tokens: PageToken[] = [];
  pages.forEach((value, index) => {
    if (index > 0 && value - pages[index - 1] > 1) tokens.push('ellipsis');
    tokens.push(value);
  });
  return tokens;
}

function scrollToTarget(targetId?: string): void {
  if (!targetId || typeof document === 'undefined') return;
  const target = document.getElementById(targetId);
  if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

const pageButtonBase =
  'inline-flex h-9 min-w-9 items-center justify-center rounded-lg border px-2 text-xs font-bold tabular-nums transition-colors disabled:cursor-not-allowed disabled:opacity-40';
const pageButtonIdle =
  'border-[color:var(--line-2,var(--border-dim))] bg-[color:var(--surface2,var(--bg-card))] text-ink-300 hover:border-[color:var(--red,var(--color-1,#e8384f))]/50 hover:text-white';
const pageButtonActive =
  'border-[color:var(--red,var(--color-1,#e8384f))] bg-[color:var(--red,var(--color-1,#e8384f))] text-white shadow-[0_0_14px_-4px_var(--red,var(--color-1,#e8384f))]';

/**
 * Uzun listelerin altında gösterilen sayfalama çubuğu.
 * Toplam öğe tek sayfaya sığıyorsa hiçbir şey render etmez.
 */
export default function PaginationBar({
  page,
  pageCount,
  total,
  pageSize,
  onPageChange,
  onPageSizeChange,
  targetId,
  itemLabel,
}: PaginationBarProps) {
  if (total <= pageSize || pageCount <= 1) return null;

  const start = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const end = Math.min(page * pageSize, total);
  const tokens = buildPageTokens(page, pageCount);

  const goToPage = (next: number) => {
    if (next < 1 || next > pageCount || next === page) return;
    onPageChange(next);
    scrollToTarget(targetId);
  };

  return (
    <nav
      aria-label="Sayfalama"
      className="mt-4 flex flex-col items-center justify-between gap-3 rounded-2xl border border-[color:var(--line-2,var(--border-dim))] bg-[color:var(--surface,var(--bg-surface))] px-3 py-2.5 sm:flex-row"
    >
      <div className="text-xs font-semibold tabular-nums text-ink-400">
        {itemLabel ? `${itemLabel} · ` : ''}
        {start}–{end} / {total}
      </div>

      <div className="flex flex-wrap items-center justify-center gap-1.5">
        <button
          type="button"
          onClick={() => goToPage(1)}
          disabled={page <= 1}
          aria-label="İlk sayfa"
          title="İlk sayfa"
          className={`${pageButtonBase} ${pageButtonIdle}`}
        >
          <ChevronsLeft size={16} />
        </button>
        <button
          type="button"
          onClick={() => goToPage(page - 1)}
          disabled={page <= 1}
          aria-label="Önceki sayfa"
          className={`${pageButtonBase} ${pageButtonIdle}`}
        >
          <ChevronLeft size={16} />
        </button>

        {tokens.map((token, index) =>
          token === 'ellipsis' ? (
            <span
              key={`ellipsis-${index}`}
              aria-hidden="true"
              className="inline-flex h-9 min-w-7 items-center justify-center text-xs font-bold text-ink-500"
            >
              …
            </span>
          ) : (
            <button
              key={token}
              type="button"
              onClick={() => goToPage(token)}
              aria-label={`Sayfa ${token}`}
              aria-current={token === page ? 'page' : undefined}
              className={`${pageButtonBase} ${token === page ? pageButtonActive : pageButtonIdle}`}
            >
              {token}
            </button>
          ),
        )}

        <button
          type="button"
          onClick={() => goToPage(page + 1)}
          disabled={page >= pageCount}
          aria-label="Sonraki sayfa"
          className={`${pageButtonBase} ${pageButtonIdle}`}
        >
          <ChevronRight size={16} />
        </button>
        <button
          type="button"
          onClick={() => goToPage(pageCount)}
          disabled={page >= pageCount}
          aria-label="Son sayfa"
          title="Son sayfa"
          className={`${pageButtonBase} ${pageButtonIdle}`}
        >
          <ChevronsRight size={16} />
        </button>

        <label className="ml-1 inline-flex items-center gap-1.5 text-[11px] font-semibold text-ink-400">
          <span className="sr-only">Sayfa boyutu</span>
          <select
            value={pageSize}
            onChange={(event) => {
              onPageSizeChange(Number(event.target.value));
              scrollToTarget(targetId);
            }}
            aria-label="Sayfa boyutu"
            className="h-9 rounded-lg border border-[color:var(--line-2,var(--border-dim))] bg-[color:var(--surface2,var(--bg-card))] px-2 text-xs font-bold text-ink-300 outline-none transition-colors hover:border-[color:var(--red,var(--color-1,#e8384f))]/50 focus:border-[color:var(--red,var(--color-1,#e8384f))]"
          >
            {PAGE_SIZE_OPTIONS.map((option) => (
              <option key={option} value={option}>
                {option}'er
              </option>
            ))}
          </select>
        </label>
      </div>
    </nav>
  );
}

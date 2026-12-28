import { useCallback, useEffect, useMemo, useRef, useState, type TouchEvent } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Film,
  History,
  Pause,
  Play,
  RefreshCw,
  X,
} from 'lucide-react';
import { useOverlayRegistration } from '../context/UiOverlayContext';
import { useApp } from '../context/AppContext';
import { useGamification } from '../context/slices';
import {
  buildWrappedSnapshot,
  DEFAULT_WRAPPED_PERIOD,
  DEFAULT_WRAPPED_SCOPE,
  type WrappedPeriod,
  type WrappedScope,
} from '../lib/wrappedLogic';
import { PosterBackdrop, prefersReducedMotion } from './wrapped/WrappedPrimitives';
import { CurrentSlides } from './wrapped/WrappedCurrentSlides';
import { PastSlides } from './wrapped/WrappedPastSlides';
import { createWrappedImage } from './wrapped/wrappedShareImage';

interface WrappedModalProps {
  onClose: () => void;
  /** StatsPage'deki kapsamdan açılırken başlangıç sekmesi. */
  initialScope?: WrappedScope;
}

interface SlideDef {
  id: string;
  label: string;
}

const SLIDE_DURATION_MS = 7000;
const AUTO_STEP_MS = 50;
const SWIPE_THRESHOLD_PX = 55;
const SCOPE_ORDER: WrappedScope[] = ['current', 'past', 'all'];
const SCOPE_LABELS: Record<WrappedScope, string> = {
  current: 'Güncel',
  past: 'Önceden',
  all: 'Tümü',
};
const PERIOD_ORDER: WrappedPeriod[] = ['year', 'month', 'all'];
const PERIOD_LABELS: Record<WrappedScope, Record<WrappedPeriod, string>> = {
  current: { year: 'Bu Yıl', month: 'Son 30 Gün', all: 'Tüm Zamanlar' },
  past: { year: 'Tüm Zamanlar', month: 'Tüm Zamanlar', all: 'Tüm Zamanlar' },
  all: { year: 'Tüm Zamanlar', month: 'Tüm Zamanlar', all: 'Tüm Zamanlar' },
};
const PERIOD_CONTEXT: Partial<Record<WrappedScope, string>> = {
  past: 'Tarih bağımsız • Toplu arşiv',
  all: 'Tüm zamanlar • Önceden izlenenler hariç',
};

export default function WrappedModal({ onClose, initialScope }: WrappedModalProps) {
  useOverlayRegistration();
  const { data, showToast } = useApp();
  const { achievements } = useGamification();

  const [scope, setScope] = useState<WrappedScope>(initialScope ?? DEFAULT_WRAPPED_SCOPE);
  const [period, setPeriod] = useState<WrappedPeriod>(DEFAULT_WRAPPED_PERIOD);
  const [slideIndex, setSlideIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(() => prefersReducedMotion());
  const [progress, setProgress] = useState(0);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const dialogRef = useRef<HTMLDivElement | null>(null);

  const snapshot = useMemo(
    () => buildWrappedSnapshot(data, { scope, period: scope === 'current' ? period : 'all' }),
    [data, scope, period],
  );

  const slides = useMemo<SlideDef[]>(() => {
    if (snapshot.isEmpty) return [];
    if (snapshot.isPast) {
      return [
        { id: 'cover', label: 'Kapak' },
        { id: 'nostalgia', label: 'Nostalji Sayıları' },
        { id: 'past-dna', label: 'Nostalji DNA' },
        { id: 'past-picks', label: 'En İyi Puanlananlar' },
        { id: 'past-critic', label: 'Puan & Damga' },
        { id: 'share', label: 'Paylaşım Kartı' },
      ];
    }
    return [
      { id: 'cover', label: 'Kapak' },
      { id: 'time', label: 'Zaman Kapsülü' },
      { id: 'dna', label: 'Sinema DNA' },
      { id: 'podium', label: 'Şeref Kürsüsü' },
      { id: 'critic', label: 'Jüri Koltuğu' },
      ...(snapshot.rewatches.total > 0 ? [{ id: 'rewatch', label: 'Tekrar İzlemeler' }] : []),
      { id: 'persona', label: 'Karakter & Rozetler' },
      { id: 'share', label: 'Paylaşım Kartı' },
    ];
  }, [snapshot]);

  const safeIndex = Math.min(slideIndex, Math.max(0, slides.length - 1));
  const activeSlide = slides[safeIndex];

  const goToSlide = useCallback((target: string | number) => {
    const next = typeof target === 'number' ? target : slides.findIndex((item) => item.id === target);
    if (next < 0 || next >= slides.length) return;
    setSlideIndex(next);
    setProgress(0);
  }, [slides]);

  const goPrev = useCallback(() => {
    setSlideIndex((index) => Math.max(0, index - 1));
    setProgress(0);
  }, []);

  const goNext = useCallback(() => {
    setSlideIndex((index) => Math.min(slides.length - 1, index + 1));
    setProgress(0);
  }, [slides.length]);

  const togglePause = useCallback(() => setIsPaused((paused) => !paused), []);

  const switchScope = useCallback((next: WrappedScope) => {
    setScope(next);
    setSlideIndex(0);
    setProgress(0);
    setIsPaused(prefersReducedMotion());
  }, []);

  const switchPeriod = useCallback((next: WrappedPeriod) => {
    setPeriod(next);
    setSlideIndex(0);
    setProgress(0);
    setIsPaused(prefersReducedMotion());
  }, []);

  useEffect(() => {
    if (initialScope) {
      setScope(initialScope);
      setSlideIndex(0);
      setProgress(0);
    }
  }, [initialScope]);

  useEffect(() => {
    if (slides.length <= 1 || snapshot.isEmpty || isPaused || slideIndex >= slides.length - 1) {
      setProgress(0);
      return;
    }
    const start = Date.now();
    setProgress(0);
    intervalRef.current = setInterval(() => {
      const elapsed = Date.now() - start;
      const pct = Math.min(100, Math.round((elapsed / SLIDE_DURATION_MS) * 100));
      setProgress(pct);
      if (pct >= 100) {
        if (intervalRef.current) clearInterval(intervalRef.current);
        intervalRef.current = null;
        setSlideIndex((index) => Math.min(index + 1, slides.length - 1));
      }
    }, AUTO_STEP_MS);
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
      intervalRef.current = null;
    };
  }, [slides.length, snapshot.isEmpty, isPaused, slideIndex]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
        return;
      }
      if (event.key === 'ArrowRight') {
        event.preventDefault();
        goNext();
        return;
      }
      if (event.key === 'ArrowLeft') {
        event.preventDefault();
        goPrev();
        return;
      }
      if (event.key === ' ' || event.code === 'Space') {
        const target = event.target as HTMLElement | null;
        if (target && (
          ['BUTTON', 'A', 'INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)
          || target.isContentEditable
        )) return;
        event.preventDefault();
        togglePause();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, goNext, goPrev, togglePause]);

  useEffect(() => {
    dialogRef.current?.focus();
  }, []);

  const handleTouchStart = (event: TouchEvent<HTMLDivElement>) => {
    const touch = event.touches[0];
    touchStartRef.current = touch ? { x: touch.clientX, y: touch.clientY } : null;
  };

  const handleTouchEnd = (event: TouchEvent<HTMLDivElement>) => {
    const start = touchStartRef.current;
    const touch = event.changedTouches[0];
    touchStartRef.current = null;
    if (!start || !touch) return;
    const dx = touch.clientX - start.x;
    const dy = touch.clientY - start.y;
    if (Math.abs(dx) <= SWIPE_THRESHOLD_PX || Math.abs(dx) <= Math.abs(dy) * 1.2) return;
    if (dx < 0) goNext();
    else goPrev();
  };

  const handleDownloadImage = useCallback(() => {
    try {
      const dataUrl = createWrappedImage(snapshot, SCOPE_LABELS[scope], PERIOD_LABELS[scope][period]);
      const slug = snapshot.isPast
        ? 'onceden'
        : scope === 'all'
          ? 'tumu'
          : `guncel-${period}`;
      const anchor = document.createElement('a');
      anchor.href = dataUrl;
      anchor.download = `sinevia-wrapped-${slug}-${new Date().toISOString().slice(0, 10)}.png`;
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      showToast('Wrapped kartın indirildi! 📸');
    } catch {
      showToast('Paylaşım kartı hazırlanırken bir sorun oluştu.', 'error');
    }
  }, [snapshot, scope, period, showToast]);

  const periodLabel = PERIOD_LABELS[scope][period];
  const contextPill = PERIOD_CONTEXT[scope];
  const isCover = activeSlide?.id === 'cover';
  const isLast = safeIndex === slides.length - 1;
  const slideMap = snapshot.isPast ? PastSlides : CurrentSlides;
  const SlideComponent = activeSlide ? slideMap[activeSlide.id] : undefined;
  const commonProps = {
    snapshot,
    scopeLabel: SCOPE_LABELS[scope],
    periodLabel,
    achievements,
    onDownload: handleDownloadImage,
  };

  const emptyCopy = snapshot.isPast
    ? {
        title: 'Henüz nostalji arşivin yok',
        desc: 'Daha önce izleyip puanladığın filmler burada toplu olarak görünür; tarih önemsenmez.',
      }
    : scope === 'all' || period === 'all'
      ? {
          title: 'Bu kapsamda henüz izleme yok',
          desc: 'Güncel izlemelerin burada tüm zamanlar boyunca toplanır; önceden izlenenler dahil edilmez.',
        }
      : period === 'month'
        ? {
            title: 'Son 30 günde izleme yok',
            desc: 'Daha geniş bir dönem seçebilir ya da önceden izlenenler arşivine göz atabilirsin.',
          }
        : {
            title: `${snapshot.year} yılı henüz sessiz`,
            desc: 'Bu yıl güncel bir izleme kaydı oluşmadı. Dönemi genişletmek ya da arşive bakmak ister misin?',
          };

  return (
    <div
      className="wr-overlay animate-fade-in fixed inset-0 z-[140] flex items-stretch justify-center bg-black/85 p-0 md:items-center md:p-4"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label="Sinevia Wrapped"
        data-scope={scope}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        onClick={(event) => event.stopPropagation()}
        className="wr-shell wr-swipe wr-focus relative z-10 flex h-[100dvh] w-screen max-w-none flex-col overflow-hidden rounded-none shadow-none select-none md:h-[min(760px,calc(100dvh-32px))] md:max-h-[820px] md:w-[calc(100vw-32px)] md:max-w-[1120px] md:rounded-[28px] md:shadow-[0_40px_120px_-30px_rgba(0,0,0,0.92)]"
      >
        <PosterBackdrop />

        <header className="relative z-30 shrink-0 px-3 pb-1.5 pt-[calc(env(safe-area-inset-top,0px)+0.5rem)] md:px-7 md:pb-0 md:pt-4">
          {slides.length > 0 && (
            <div className="flex gap-1 md:gap-1.5" role="tablist" aria-label="Wrapped bölümleri">
              {slides.map((item, idx) => (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={idx === safeIndex}
                  aria-label={`${item.label} bölümüne git`}
                  onClick={() => goToSlide(idx)}
                  className="wr-focus group flex h-3 flex-1 items-center md:h-3.5"
                >
                  <span className="block h-[3px] w-full overflow-hidden rounded-full bg-white/[0.09] transition-colors group-hover:bg-white/25 md:h-[4px]">
                    <span
                      className="block h-full rounded-full"
                      style={{
                        width: idx < safeIndex ? '100%' : idx === safeIndex ? `${progress}%` : '0%',
                        background: 'var(--wr-a)',
                      }}
                    />
                  </span>
                </button>
              ))}
            </div>
          )}

          <div className={`flex items-center justify-between gap-2 ${slides.length > 0 ? 'mt-2.5 md:mt-3' : 'mt-0'}`}>
            <div className="hidden min-w-0 items-center gap-2.5 md:flex">
              <span className="wr-tile flex size-[30px] shrink-0 items-center justify-center rounded-[10px] md:size-[34px] md:rounded-[11px]">
                <Film size={15} strokeWidth={2.4} className="md:size-[17px]" />
              </span>
              <span className="wr-brand-text flex min-w-0 flex-col leading-none">
                <span className="truncate text-[6.5px] font-extrabold uppercase tracking-[0.28em] text-white/45">
                  Sinevia
                </span>
                <span className="mt-[3px] truncate text-[11px] font-black uppercase leading-none tracking-[0.16em] text-white md:text-[12.5px]">
                  Wrapped
                </span>
              </span>
            </div>

            <div className="ml-auto flex min-w-0 flex-1 items-center justify-end gap-2 md:flex-none md:gap-3">
              <div
                role="tablist"
                aria-label="Wrapped kapsamı"
                className="wr-tab-rail flex min-w-0 flex-1 items-center gap-0.5 p-[3px] md:flex-none"
              >
                {SCOPE_ORDER.map((item) => (
                  <button
                    key={item}
                    type="button"
                    role="tab"
                    aria-selected={scope === item}
                    onClick={() => switchScope(item)}
                    className={`wr-focus min-h-[30px] flex-1 whitespace-nowrap rounded-[10px] px-2 text-[9px] font-black uppercase tracking-[0.06em] transition-colors md:min-h-[31px] md:flex-none md:px-4 md:text-[10px] ${
                      scope === item
                        ? 'wr-tab-on'
                        : 'text-white/45 hover:bg-white/[0.06] hover:text-white/90'
                    }`}
                  >
                    {SCOPE_LABELS[item]}
                  </button>
                ))}
              </div>

              <div className="flex shrink-0 items-center gap-1.5">
                {!snapshot.isEmpty && (
                  <button
                    type="button"
                    onClick={togglePause}
                    aria-label={isPaused ? 'Otomatik ilerlemeyi başlat' : 'Otomatik ilerlemeyi duraklat'}
                    title={isPaused ? 'Devam Et' : 'Duraklat'}
                    className="wr-focus wr-btn-ghost flex size-[32px] items-center justify-center rounded-[10px]"
                  >
                    {isPaused ? <Play size={12} className="ml-0.5" /> : <Pause size={12} />}
                  </button>
                )}
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Kapat"
                  title="Kapat"
                  className="wr-focus wr-btn-ghost flex size-[32px] items-center justify-center rounded-[10px]"
                >
                  <X size={14} />
                </button>
              </div>
            </div>
          </div>

          {!snapshot.isEmpty && isCover && (
            <div className="mt-2.5">
              {scope === 'current' ? (
                <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                  <span className="wr-label hidden pl-0.5 sm:inline">Dönem</span>
                  <div className="wr-panel-2 flex w-full items-center gap-0.5 p-[3px] md:w-auto">
                    {PERIOD_ORDER.map((item) => (
                      <button
                        key={item}
                        type="button"
                        onClick={() => switchPeriod(item)}
                        className={`wr-focus min-h-[30px] flex-1 whitespace-nowrap rounded-[9px] px-1.5 text-[9px] font-extrabold uppercase tracking-[0.05em] transition-colors md:min-h-[28px] md:flex-none md:px-4 md:text-[10px] ${
                          period === item
                            ? 'wr-subtab-on'
                            : 'text-white/45 hover:bg-white/[0.05] hover:text-white/85'
                        }`}
                      >
                        {PERIOD_LABELS.current[item]}
                      </button>
                    ))}
                  </div>
                  <span className="ml-auto hidden items-center gap-1.5 text-[9px] font-semibold text-white/40 lg:flex">
                    <span className="wr-accent-bg size-1.5 rounded-full" />
                    {`${snapshot.year} · ${scope === 'current' && period === 'year' ? 'yıl sonu raporu' : 'güncel izleme özeti'}`}
                  </span>
                </div>
              ) : contextPill ? (
                <div className="flex items-center">
                  <div className="wr-chip inline-flex items-center gap-1.5 px-2.5 py-1 text-[8px] font-bold uppercase tracking-[0.12em] md:px-3 md:py-1.5 md:text-[9px]">
                    <span className="wr-accent-bg size-1.5 rounded-full" />
                    {contextPill}
                  </div>
                </div>
              ) : null}
            </div>
          )}
        </header>

        {/* İçerik: kaydırma çubuğu YOK, tüm slaytlar ekrana sığar */}
        <main className="relative z-20 flex min-h-0 flex-1 flex-col overflow-hidden px-3 pb-2 pt-1.5 md:px-7 md:pb-4 md:pt-3">
          {snapshot.isEmpty ? (
            <div className="wr-rise relative flex h-full min-h-0 flex-col items-center justify-center gap-4 overflow-hidden text-center">
              <span
                aria-hidden="true"
                className="wr-watermark -bottom-4 left-1/2 -translate-x-1/2 text-[128px] md:-bottom-7 md:text-[220px]"
              >
                SV
              </span>
              <span className="wr-tile relative flex size-[58px] items-center justify-center rounded-[17px] md:size-[68px] md:rounded-[20px]">
                <History size={26} strokeWidth={2.1} />
              </span>
              <div className="relative max-w-[460px] space-y-1.5">
                <div className="wr-label wr-label-accent">Sinevia Wrapped</div>
                <h2 className="wr-display text-[26px] md:text-[38px]">{emptyCopy.title}</h2>
                <p className="mx-auto max-w-[340px] text-[10px] font-medium leading-relaxed text-white/45 md:text-[11.5px]">
                  {emptyCopy.desc}
                </p>
              </div>
              <div className="relative flex flex-wrap items-center justify-center gap-2">
                {scope === 'current' && period !== 'all' && (
                  <button
                    type="button"
                    onClick={() => switchPeriod('all')}
                    className="wr-focus wr-btn-primary min-h-[40px] rounded-[12px] px-5 text-[9.5px] font-black uppercase tracking-[0.1em]"
                  >
                    Tüm Zamanlar
                  </button>
                )}
                {scope !== 'all' && (
                  <button
                    type="button"
                    onClick={() => switchScope('all')}
                    className="wr-focus wr-btn-ghost min-h-[40px] rounded-[12px] px-5 text-[9.5px] font-extrabold uppercase tracking-[0.1em]"
                  >
                    Tümü
                  </button>
                )}
                {!snapshot.isPast && (
                  <button
                    type="button"
                    onClick={() => switchScope('past')}
                    className="wr-focus wr-btn-ghost min-h-[40px] rounded-[12px] px-5 text-[9.5px] font-extrabold uppercase tracking-[0.1em]"
                  >
                    Önceden Arşivi
                  </button>
                )}
                {snapshot.isPast && (
                  <button
                    type="button"
                    onClick={() => switchScope('current')}
                    className="wr-focus wr-btn-primary min-h-[40px] rounded-[12px] px-5 text-[9.5px] font-black uppercase tracking-[0.1em]"
                  >
                    Güncel Özet
                  </button>
                )}
              </div>
            </div>
          ) : SlideComponent ? (
            <div key={`${scope}-${activeSlide.id}`} className="h-full min-h-0">
              <SlideComponent {...commonProps} />
            </div>
          ) : null}
        </main>

        {!snapshot.isEmpty && (
          <footer className="relative z-30 flex shrink-0 items-center justify-between gap-3 px-3 pb-[calc(env(safe-area-inset-bottom,0px)+0.5rem)] pt-2 md:px-7 md:pb-3 md:pt-3">
            <button
              type="button"
              onClick={goPrev}
              disabled={safeIndex === 0}
              aria-label="Önceki bölüm"
              title="Önceki"
              className="wr-focus wr-btn-ghost flex size-[38px] shrink-0 items-center justify-center rounded-[12px] disabled:opacity-25 md:size-[40px]"
            >
              <ChevronLeft size={17} strokeWidth={2.4} />
            </button>
            <div className="flex min-w-0 items-center gap-2.5 leading-none md:gap-3">
              <span className="hidden text-[8px] font-extrabold uppercase tracking-[0.2em] text-white/35 sm:inline">
                {String(safeIndex + 1).padStart(2, '0')}
              </span>
              <span className="max-w-[180px] truncate text-[9px] font-extrabold uppercase tracking-[0.16em] text-white/75 md:max-w-[260px] md:text-[10px]">
                {activeSlide?.label}
              </span>
              <span className="h-3 w-px bg-white/15" />
              <span className="wr-num text-[10px] font-black tracking-[0.02em] text-white/55 md:text-[11px]">
                {safeIndex + 1} / {slides.length}
              </span>
            </div>
            {isLast ? (
              <button
                type="button"
                onClick={() => goToSlide(0)}
                className="wr-focus wr-btn-primary flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-[12px] px-4 text-[9.5px] font-black uppercase tracking-[0.09em] md:min-h-[40px] md:text-[10px]"
              >
                <RefreshCw size={12} strokeWidth={2.6} /> Baştan
              </button>
            ) : (
              <button
                type="button"
                onClick={goNext}
                aria-label="Sonraki bölüm"
                title="Sonraki"
                className="wr-focus wr-btn-primary flex size-[38px] shrink-0 items-center justify-center rounded-[12px] md:size-[40px]"
              >
                <ChevronRight size={17} strokeWidth={2.6} />
              </button>
            )}
          </footer>
        )}
      </div>
    </div>
  );
}

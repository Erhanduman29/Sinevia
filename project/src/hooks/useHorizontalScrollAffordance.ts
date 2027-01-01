import { useEffect } from 'react';

/**
 * Yatay kaydırılabilir tüm şeritler için ortak davranış ve görünür kaydırma göstergesi.
 *
 * - `.overflow-x-auto`, `.overflow-x-scroll`, film/dizi çip barları ve `[data-hscroll]`
 *   elemanlarına `.sv-hscroll` sınıfını ekler (stil `index.css` içinde).
 * - Sağ/sol kenar soluklaştırma maskesini `data-sv-can-left/right` ile günceller; böylece
 *   içeriğin devam ettiği kullanıcıya açıkça görünür.
 * - Masaüstünde dikey fare tekerleğini yatay kaydırmaya çevirir.
 * - Masaüstünde fare ile basılı tutup sürükleyerek yatay kaydırmayı sağlar
 *   (`data-hscroll-nodrag` işaretli şeritler hariç; ör. kendi sürüklemesi olan poster şeridi).
 */
const SELECTOR =
  '.overflow-x-auto, .overflow-x-scroll, .mpx-chipbar, .svp-chipbar, .sv-hscroll, [data-hscroll]';
const AUTO_CLASS = 'sv-hscroll';
const DRAG_CLASS = 'sv-hscroll-dragging';

export function useHorizontalScrollAffordance(): void {
  useEffect(() => {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;

    type TrackedEntry = {
      onScroll: () => void;
      auto: boolean;
    };
    const tracked = new Map<HTMLElement, TrackedEntry>();
    let rafId = 0;

    const update = (el: HTMLElement) => {
      const maxScroll = el.scrollWidth - el.clientWidth;
      const overflow = maxScroll > 1;
      if (!overflow) {
        delete el.dataset.svCanLeft;
        delete el.dataset.svCanRight;
        delete el.dataset.svScrollable;
        return;
      }
      const canLeft = el.scrollLeft > 1;
      const canRight = el.scrollLeft < maxScroll - 1;
      el.dataset.svCanLeft = canLeft ? 'true' : 'false';
      el.dataset.svCanRight = canRight ? 'true' : 'false';
      el.dataset.svScrollable = 'true';
    };

    const resizeObserver =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver((entries) => {
            for (const entry of entries) {
              const el = entry.target as HTMLElement;
              if (tracked.has(el)) update(el);
            }
          })
        : null;

    const track = (el: HTMLElement) => {
      const existing = tracked.get(el);
      if (existing) {
        if (existing.auto && !el.classList.contains(AUTO_CLASS)) {
          el.classList.add(AUTO_CLASS);
        }
        update(el);
        return;
      }
      const hasClassAlready = el.classList.contains(AUTO_CLASS);
      if (!hasClassAlready) el.classList.add(AUTO_CLASS);
      const onScroll = () => update(el);
      el.addEventListener('scroll', onScroll, { passive: true });
      tracked.set(el, { onScroll, auto: !hasClassAlready });
      resizeObserver?.observe(el);
      update(el);
    };

    const untrack = (el: HTMLElement) => {
      const entry = tracked.get(el);
      if (!entry) return;
      el.removeEventListener('scroll', entry.onScroll);
      if (entry.auto) el.classList.remove(AUTO_CLASS);
      el.classList.remove(DRAG_CLASS);
      delete el.dataset.svCanLeft;
      delete el.dataset.svCanRight;
      delete el.dataset.svScrollable;
      resizeObserver?.unobserve(el);
      tracked.delete(el);
    };

    const scan = () => {
      const found = new Set<HTMLElement>();
      document.querySelectorAll<HTMLElement>(SELECTOR).forEach((el) => {
        found.add(el);
        track(el);
      });
      tracked.forEach((_, el) => {
        if (!found.has(el)) untrack(el);
      });
    };

    const scheduleScan = () => {
      if (rafId) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        scan();
      });
    };

    const mutationObserver = new MutationObserver(() => scheduleScan());
    if (document.body) {
      mutationObserver.observe(document.body, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['class'],
      });
    }

    const findStrip = (target: EventTarget | null): HTMLElement | null => {
      if (!(target instanceof Element)) return null;
      return target.closest<HTMLElement>(SELECTOR);
    };

    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey) return;
      const el = findStrip(e.target);
      if (!el) return;
      const maxScroll = el.scrollWidth - el.clientWidth;
      if (maxScroll <= 1) return;
      // Zaten yatay hareket varsa (trackpad) tarayıcının doğal davranışını koru.
      if (Math.abs(e.deltaX) >= Math.abs(e.deltaY)) return;
      const delta =
        e.deltaMode === 1
          ? e.deltaY * 16
          : e.deltaMode === 2
            ? e.deltaY * el.clientWidth
            : e.deltaY;
      if (delta === 0) return;
      const goingRight = delta > 0;
      if ((goingRight && el.scrollLeft >= maxScroll - 1) || (!goingRight && el.scrollLeft <= 1)) {
        return;
      }
      e.preventDefault();
      el.scrollLeft += delta;
      update(el);
    };

    type DragState = {
      el: HTMLElement;
      startX: number;
      startScroll: number;
      moved: boolean;
      pointerId: number;
    };
    let drag: DragState | null = null;
    let suppressClick = false;
    let suppressTimer = 0;

    const onPointerDown = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse' || e.button !== 0) return;
      const target = e.target instanceof Element ? e.target : null;
      if (!target) return;
      if (target.closest('[data-hscroll-nodrag]')) return;
      const el = target.closest<HTMLElement>(SELECTOR);
      if (!el) return;
      if (el.scrollWidth - el.clientWidth <= 1) return;
      drag = {
        el,
        startX: e.clientX,
        startScroll: el.scrollLeft,
        moved: false,
        pointerId: e.pointerId,
      };
    };

    const onPointerMove = (e: PointerEvent) => {
      if (!drag || e.pointerId !== drag.pointerId) return;
      const dx = e.clientX - drag.startX;
      if (!drag.moved) {
        if (Math.abs(dx) < 6) return;
        drag.moved = true;
        drag.el.classList.add(DRAG_CLASS);
      }
      e.preventDefault();
      drag.el.scrollLeft = drag.startScroll - dx;
      update(drag.el);
    };

    const finishDrag = (e: PointerEvent) => {
      if (!drag || e.pointerId !== drag.pointerId) return;
      const moved = drag.moved;
      const el = drag.el;
      drag = null;
      el.classList.remove(DRAG_CLASS);
      if (!moved) return;
      suppressClick = true;
      if (suppressTimer) window.clearTimeout(suppressTimer);
      suppressTimer = window.setTimeout(() => {
        suppressClick = false;
        suppressTimer = 0;
      }, 100);
    };

    const onClickCapture = (e: MouseEvent) => {
      if (!suppressClick) return;
      suppressClick = false;
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
    };

    const onDragStart = (e: DragEvent) => {
      const target = e.target instanceof Element ? e.target : null;
      if (!target) return;
      if (target.closest('[data-hscroll-nodrag]')) return;
      if (target.closest('input, textarea, select, [contenteditable="true"]')) return;
      if (target.closest(SELECTOR) && target.closest('a, img, button')) {
        e.preventDefault();
      }
    };

    document.addEventListener('wheel', onWheel, { passive: false });
    document.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove, { passive: false });
    window.addEventListener('pointerup', finishDrag);
    window.addEventListener('pointercancel', finishDrag);
    document.addEventListener('click', onClickCapture, true);
    document.addEventListener('dragstart', onDragStart);
    window.addEventListener('resize', scheduleScan);
    window.addEventListener('orientationchange', scheduleScan);

    scan();
    scheduleScan();

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      if (suppressTimer) window.clearTimeout(suppressTimer);
      mutationObserver.disconnect();
      resizeObserver?.disconnect();
      document.removeEventListener('wheel', onWheel);
      document.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', finishDrag);
      window.removeEventListener('pointercancel', finishDrag);
      document.removeEventListener('click', onClickCapture, true);
      document.removeEventListener('dragstart', onDragStart);
      window.removeEventListener('resize', scheduleScan);
      window.removeEventListener('orientationchange', scheduleScan);
      [...tracked.keys()].forEach((el) => untrack(el));
    };
  }, []);
}

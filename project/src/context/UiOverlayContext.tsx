import { createContext, useContext, useEffect, useSyncExternalStore, type ReactNode } from 'react';

/**
 * UI katman (modal / dialog / overlay) sayacı (v5.8 - B4).
 *
 * Modal bileşenleri `useDialogA11y` veya `useOverlayRegistration` ile buraya
 * kaydolur. Layout alt barı ve global kısayollar DOM taraması yerine bu sayacı
 * kullanır; böylece MutationObserver / `fixed inset-0` sorgusu gerekmez.
 */
let overlayCount = 0;
let nextToken = 1;
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

export function registerOverlay(): () => void {
  overlayCount += 1;
  emit();
  let active = true;
  return () => {
    if (!active) return;
    active = false;
    overlayCount = Math.max(0, overlayCount - 1);
    emit();
  };
}

export function getOverlayCount(): number {
  return overlayCount;
}

export function subscribeOverlays(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Testler için sayaç sıfırlama. */
export function resetOverlayCountForTests(): void {
  overlayCount = 0;
  emit();
}

export function useOverlayCount(): number {
  return useSyncExternalStore(subscribeOverlays, getOverlayCount, getOverlayCount);
}

/** Bileşen monte olduğu sürece bir UI katmanı kaydeder. */
export function useOverlayRegistration(active = true): void {
  useEffect(() => {
    if (!active) return;
    return registerOverlay();
  }, [active]);
}

interface UiOverlayContextValue {
  overlayCount: number;
}

const UiOverlayContext = createContext<UiOverlayContextValue>({ overlayCount: 0 });

export function UiOverlayProvider({ children }: { children: ReactNode }) {
  const count = useOverlayCount();
  return <UiOverlayContext.Provider value={{ overlayCount: count }}>{children}</UiOverlayContext.Provider>;
}

export function useUiOverlay(): UiOverlayContextValue {
  return useContext(UiOverlayContext);
}

export { nextToken as _nextOverlayToken };
export default UiOverlayContext;

import React, { useRef } from 'react';

export type TabBarAccent = 'gold' | 'red' | 'azure' | 'emerald' | 'violet' | 'neutral';

export interface TabBarItem {
  id: string;
  label: string;
  icon?: React.ReactNode;
  badge?: React.ReactNode;
  tutorial?: string;
  /** Sekmeye özel aktif rengi (örn. kupalar=gold, görev panosu=violet). */
  tone?: TabBarAccent;
}

export interface TabBarProps {
  items: TabBarItem[];
  active: string;
  onChange: (id: string) => void;
  ariaLabel: string;
  accent?: TabBarAccent;
  /** Sekmelerin yatay hizalaması: 'start', 'center' veya 'end' (varsayılan; sağa yaslı). */
  alignment?: 'start' | 'center' | 'end';
  /** Görsel sıralama: 'pill' (birincil, varsayılan) veya 'underline' (ikincil bölüm sekmeleri). */
  variant?: 'pill' | 'underline';
  className?: string;
  dataTutorial?: string;
}
/** Klavye gezintisi için hedef sekme indeksini döndürür (yoksa null). */
export function getTabIndexForKey(key: string, index: number, length: number): number | null {
  if (length <= 0) return null;
  if (key === 'ArrowRight') return (index + 1) % length;
  if (key === 'ArrowLeft') return (index - 1 + length) % length;
  if (key === 'Home') return 0;
  if (key === 'End') return length - 1;
  return null;
}

/**
 * Tüm sayfalarda tek tip alt sekme çubuğu.
 * Kabuk, yükseklik, yazı ve boşluklar aynıdır; yalnızca aktif renk
 * sayfanın vurgu tonuna (`accent`) göre değişir.
 */
export default function TabBar({
  items,
  active,
  onChange,
  ariaLabel,
  accent = 'gold',
  alignment = 'end',
  variant = 'pill',
  className = '',
  dataTutorial,
}: TabBarProps) {
  const alignClass =
    alignment === 'start' ? 'sv-tabs--start' : alignment === 'center' ? 'sv-tabs--center' : 'sv-tabs--right';
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const handleKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>, index: number) => {
    const nextIndex = getTabIndexForKey(event.key, index, items.length);
    if (nextIndex === null) return;
    event.preventDefault();
    const nextItem = items[nextIndex];
    if (!nextItem) return;
    tabRefs.current[nextIndex]?.focus();
    onChange(nextItem.id);
  };

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      data-accent={accent}
      data-variant={variant}
      data-tutorial={dataTutorial}
      className={`sv-tabs ${alignClass} ${className}`}
    >
      {items.map((item, index) => {
        const selected = active === item.id;
        const itemTone = item.tone ?? accent;
        return (
          <button
            key={item.id}
            ref={(node) => { tabRefs.current[index] = node; }}
            type="button"
            role="tab"
            aria-selected={selected}
            tabIndex={selected ? 0 : -1}
            data-tutorial={item.tutorial}
            data-tone={itemTone}
            onClick={() => onChange(item.id)}
            onKeyDown={(event) => handleKeyDown(event, index)}
            className="sv-tab"
          >
            {item.icon && <span className="sv-tab-icon" aria-hidden="true">{item.icon}</span>}
            <span className="sv-tab-label">{item.label}</span>
            {item.badge !== undefined && item.badge !== null && item.badge !== false && (
              <span className="sv-tab-badge">{item.badge}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}

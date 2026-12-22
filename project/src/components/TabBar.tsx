import React from 'react';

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
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      data-accent={accent}
      data-variant={variant}
      data-tutorial={dataTutorial}
      className={`sv-tabs ${alignClass} ${className}`}
    >
      {items.map((item) => {
        const selected = active === item.id;
        const itemTone = item.tone ?? accent;
        return (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={selected}
            data-tutorial={item.tutorial}
            data-tone={itemTone}
            onClick={() => onChange(item.id)}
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

import React from 'react';

export type PageHeaderTone = 'gold' | 'red' | 'azure' | 'emerald' | 'violet';

const TONES: Record<PageHeaderTone, { bg: string; border: string; color: string; glow: string }> = {
  gold: { bg: 'rgba(245,181,46,.14)', border: 'rgba(245,181,46,.32)', color: '#f7c95c', glow: 'rgba(245,181,46,.28)' },
  red: { bg: 'rgba(232,56,79,.14)', border: 'rgba(232,56,79,.32)', color: '#ff8a95', glow: 'rgba(232,56,79,.28)' },
  azure: { bg: 'rgba(56,152,236,.14)', border: 'rgba(56,152,236,.32)', color: '#7cc0ff', glow: 'rgba(56,152,236,.28)' },
  emerald: { bg: 'rgba(16,185,129,.14)', border: 'rgba(16,185,129,.32)', color: '#5eead4', glow: 'rgba(16,185,129,.28)' },
  violet: { bg: 'rgba(139,92,246,.14)', border: 'rgba(139,92,246,.32)', color: '#c4b5fd', glow: 'rgba(139,92,246,.28)' },
};

export interface PageHeaderProps {
  icon: React.ReactNode;
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
  eyebrow?: string;
  tone?: PageHeaderTone;
  className?: string;
  /** Mobilde aksiyonları başlıkla aynı satırda sağa hizalar (masaüstünde değişmez). */
  actionsInlineMobile?: boolean;
  /** Mobilde alt açıklamayı gizler (yalnızca tercih edilen sayfalarda). */
  hideSubtitleOnMobile?: boolean;
}

/**
 * Tüm sayfalarda tek tip başlık sistemi (A5 + H3):
 * ikon kutusu + h1 + tek satır alt açıklama + sağ aksiyonlar.
 * Sayfaya özel kontroller `actions` yuvasına verilir; düzen bozulmaz.
 */
export default function PageHeader({
  icon,
  title,
  subtitle,
  actions,
  eyebrow,
  tone = 'gold',
  className = '',
  actionsInlineMobile = false,
  hideSubtitleOnMobile = false,
}: PageHeaderProps) {
  const t = TONES[tone];
  return (
    <header className={`${actions ? 'flex' : 'hidden sm:flex'} ${actionsInlineMobile ? 'flex-row items-start justify-end gap-2 sm:items-center sm:justify-between sm:gap-4' : 'flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4'} ${className}`}>
      <div className="hidden sm:flex items-center gap-2.5 sm:gap-3 min-w-0">
        <div
          aria-hidden="true"
          className="w-8 h-8 sm:w-11 sm:h-11 rounded-[var(--sv-radius-md)] flex items-center justify-center shrink-0 [&>svg]:w-4 [&>svg]:h-4 sm:[&>svg]:w-5 sm:[&>svg]:h-5"
          style={{
            background: t.bg,
            border: `1px solid ${t.border}`,
            color: t.color,
            boxShadow: `0 10px 26px -16px ${t.glow}, inset 0 1px 0 rgba(255,255,255,.08)`,
          }}
        >
          {icon}
        </div>
        <div className="min-w-0">
          {eyebrow && <div className="sv-eyebrow mb-0.5">{eyebrow}</div>}
          <h1 className="text-xl sm:text-3xl font-black uppercase tracking-tight text-ink-100 leading-tight truncate">
            {title}
          </h1>
          {subtitle && (
            <p className={`mt-0.5 text-[10.5px] sm:text-xs font-medium text-ink-400 leading-snug line-clamp-1 sm:line-clamp-none ${hideSubtitleOnMobile ? 'hidden sm:block' : ''}`}>
              {subtitle}
            </p>
          )}
        </div>
      </div>
      {actions && <div className={`flex items-center gap-2 flex-wrap shrink-0 min-w-0 max-w-full ${actionsInlineMobile ? 'self-start sm:self-auto' : ''}`}>{actions}</div>}
    </header>
  );
}

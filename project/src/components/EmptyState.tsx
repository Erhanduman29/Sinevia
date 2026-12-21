import type { ReactNode } from 'react';

export interface EmptyStateProps {
  icon?: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  /** Ekstra sınıflar (ör. üst boşluğu sıfırlamak için). */
  className?: string;
  /** Dar alanlar / kart içi kullanım için daha kompakt dikey boşluk. */
  compact?: boolean;
}

/**
 * Ortak boş durum bileşeni (H4).
 * Token tabanlı yüzey + ikon + başlık + açıklama + opsiyonel aksiyon.
 */
export default function EmptyState({
  icon,
  title,
  description,
  action,
  className = '',
  compact = false,
}: EmptyStateProps) {
  return (
    <div
      role="status"
      className={`sv-empty${compact ? ' sv-empty-compact' : ''}${className ? ` ${className}` : ''}`}
    >
      {icon && (
        <div className="sv-empty-icon" aria-hidden="true">
          {icon}
        </div>
      )}
      <p className="sv-empty-title">{title}</p>
      {description && <p className="sv-empty-desc">{description}</p>}
      {action && <div className="sv-empty-action">{action}</div>}
    </div>
  );
}

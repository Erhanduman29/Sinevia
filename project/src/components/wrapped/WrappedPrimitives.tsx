import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Film, Star } from 'lucide-react';
import { handleImgFallback } from '../../lib/selectors';
import type { AchievementProgress } from '../../types';
import type { WrappedPick, WrappedRatingBar, WrappedSnapshot } from '../../lib/wrappedLogic';

export interface WrappedDeckSlideProps {
  snapshot: WrappedSnapshot;
  scopeLabel: string;
  periodLabel: string;
  achievements?: AchievementProgress[];
  onDownload: () => void;
}

export function delayStyle(ms: number): CSSProperties {
  return { '--wr-delay': `${ms}ms` } as CSSProperties;
}

export function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined'
    && typeof window.matchMedia === 'function'
    && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function formatMinutes(total: number): string {
  const mins = Math.max(0, Math.round(Number.isFinite(total) ? total : 0));
  const hours = Math.floor(mins / 60);
  const rest = mins % 60;
  if (hours > 0 && rest > 0) return `${hours} sa ${rest} dk`;
  if (hours > 0) return `${hours} sa`;
  return `${rest} dk`;
}

/** Kısa süre etiketi: dar alanlarda taşmaması için yalnız saat (ya da dakika). */
export function formatCompactDuration(total: number): string {
  const mins = Math.max(0, Math.round(Number.isFinite(total) ? total : 0));
  if (mins >= 60) return `${Math.floor(mins / 60)} sa`;
  return `${mins} dk`;
}

/** Kapsam rengiyle boyanmış sakin, düz bir zemin dokunuşu. */
export function PosterBackdrop() {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-0 overflow-hidden">
      <div
        className="absolute -right-24 -top-28 size-[360px] rounded-full opacity-[0.055]"
        style={{ background: 'var(--wr-a)' }}
      />
      <div
        className="absolute -bottom-24 -left-20 size-[240px] rounded-full opacity-[0.04]"
        style={{ background: 'var(--wr-b)' }}
      />
    </div>
  );
}

export function AnimatedNumber({
  value,
  decimals = 0,
  suffix = '',
  className = '',
}: {
  value: number;
  decimals?: number;
  suffix?: string;
  className?: string;
}) {
  const target = Number.isFinite(value) ? value : 0;
  const [display, setDisplay] = useState(0);
  const displayRef = useRef(0);

  useEffect(() => {
    if (prefersReducedMotion()) {
      displayRef.current = target;
      setDisplay(target);
      return;
    }
    const from = displayRef.current;
    const start = performance.now();
    let frame = 0;
    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / 760);
      const eased = 1 - Math.pow(1 - progress, 3);
      const next = from + (target - from) * eased;
      displayRef.current = next;
      setDisplay(next);
      if (progress < 1) frame = requestAnimationFrame(tick);
      else {
        displayRef.current = target;
        setDisplay(target);
      }
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target]);

  const finalLabel = `${target.toLocaleString('tr-TR', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}${suffix}`;

  return (
    <span className={`tabular-nums ${className}`} aria-label={finalLabel}>
      <span aria-hidden="true">
        {display.toLocaleString('tr-TR', {
          minimumFractionDigits: decimals,
          maximumFractionDigits: decimals,
        })}
        {suffix}
      </span>
    </span>
  );
}

export function Poster({
  title,
  posterUrl,
  className = '',
}: {
  title: string;
  posterUrl?: string;
  className?: string;
}) {
  return (
    <div className={`wr-poster relative shrink-0 overflow-hidden ${className}`}>
      <div className="absolute inset-0 flex items-center justify-center text-white/20">
        <Film className="size-7" />
      </div>
      {posterUrl && (
        <img
          src={posterUrl}
          alt={`${title} posteri`}
          loading="lazy"
          onError={handleImgFallback}
          className="absolute inset-0 h-full w-full object-cover"
        />
      )}
    </div>
  );
}

/** Afiş kartı: başlık ve puan afişin üzerinde, çerçevesiz. */
export function PosterCard({
  pick,
  rank,
  badge,
  featured = false,
  className = '',
}: {
  pick: WrappedPick;
  rank?: number;
  badge?: string;
  featured?: boolean;
  className?: string;
}) {
  return (
    <div className={`wr-poster-card min-h-0 ${className}`}>
      <Poster title={pick.title} posterUrl={pick.posterUrl} className="h-full w-full rounded-none" />
      <div className="wr-scrim pointer-events-none absolute inset-0 z-[1]" />

      {rank !== undefined && (
        <span
          className={`absolute left-2 top-2 z-[4] flex h-[22px] min-w-[22px] items-center justify-center rounded-[7px] px-1.5 text-[10.5px] font-black tabular-nums md:left-2.5 md:top-2.5 md:h-[24px] md:min-w-[24px] md:rounded-[8px] md:text-[11px] ${
            rank === 1 ? 'wr-accent-bg' : 'bg-black/75 text-white'
          }`}
        >
          {rank}
        </span>
      )}
      {badge && (
        <span className="wr-accent-bg absolute right-2 top-2 z-[4] rounded-[6px] px-1.5 py-1 text-[7px] font-black uppercase leading-none tracking-[0.1em] md:right-2.5 md:top-2.5 md:rounded-[7px] md:px-2 md:py-[5px] md:text-[7.5px]">
          {badge}
        </span>
      )}
      {pick.rating > 0 && (
        <span
          className={`absolute z-[4] flex items-center gap-1 rounded-[7px] bg-black/80 px-1.5 py-1 text-[9px] font-black leading-none text-white md:rounded-[8px] md:text-[9.5px] ${
            badge ? 'bottom-2 right-2 md:bottom-2.5 md:right-2.5' : 'right-2 top-2 md:right-2.5 md:top-2.5'
          }`}
        >
          <Star size={8} className="wr-star" />
          {pick.rating.toFixed(1)}
        </span>
      )}

      <div className="absolute inset-x-0 bottom-0 z-[3] p-2 pr-11 md:p-2.5 md:pr-12">
        <div
          className={`line-clamp-2 font-black leading-[1.08] text-white ${
            featured ? 'text-[14px] md:text-[19px]' : 'text-[11px] md:text-[12.5px]'
          }`}
          title={pick.title}
        >
          {pick.title}
        </div>
        <div className="mt-1 truncate text-[7.5px] font-extrabold uppercase tracking-[0.15em] text-white/55 md:text-[7px]">
          {pick.kindLabel}
          {pick.year ? ` · ${pick.year}` : ''}
        </div>
      </div>
    </div>
  );
}

export function SlideTitle({
  eyebrow,
  title,
  subtitle,
  mark,
  right,
  className = '',
}: {
  eyebrow: string;
  title: ReactNode;
  subtitle?: string;
  mark?: string;
  right?: ReactNode;
  className?: string;
}) {
  return (
    <div className={`flex shrink-0 items-end justify-between gap-4 ${className}`}>
      <div className="min-w-0">
        <div className="wr-rise flex items-center gap-2">
          {mark && (
            <span className="wr-accent-bg flex h-[18px] min-w-[25px] shrink-0 items-center justify-center rounded-[6px] px-1 text-[8px] font-black leading-none tabular-nums md:h-[19px] md:min-w-[26px] md:text-[8.5px]">
              {mark}
            </span>
          )}
          <span className="wr-label wr-label-accent truncate">{eyebrow}</span>
        </div>
        <h2 className="wr-display wr-rise mt-1.5 text-[22px] leading-[1.0] md:text-[36px] md:leading-[0.94]" style={delayStyle(40)}>
          {title}
        </h2>
        {subtitle && (
          <p
            className="wr-rise mt-1.5 hidden truncate text-[9px] font-medium text-white/45 md:block md:text-[10.5px]"
            style={delayStyle(80)}
          >
            {subtitle}
          </p>
        )}
      </div>
      {right && (
        <div className="wr-rise hidden shrink-0 items-center gap-2 pb-0.5 sm:flex" style={delayStyle(80)}>
          {right}
        </div>
      )}
    </div>
  );
}

export function SectionLabel({
  children,
  accent = false,
  className = '',
}: {
  children: ReactNode;
  accent?: boolean;
  className?: string;
}) {
  return (
    <div className={`flex items-center gap-1.5 ${className}`}>
      <span className="wr-accent-bg size-1.5 shrink-0 rounded-full" />
      <span className={`wr-label truncate ${accent ? 'wr-label-accent' : ''}`}>{children}</span>
    </div>
  );
}

export function MetricTile({
  label,
  value,
  sub,
  icon,
  tone = 'panel',
  className = '',
}: {
  label: string;
  value: ReactNode;
  sub?: string;
  icon?: ReactNode;
  tone?: 'panel' | 'soft' | 'accent';
  className?: string;
}) {
  const toneClass = tone === 'accent' ? 'wr-panel-accent' : tone === 'soft' ? 'wr-panel-soft' : 'wr-panel';
  return (
    <div className={`flex min-w-0 items-center gap-2 px-2.5 py-2 md:gap-2.5 md:px-3 md:py-2.5 ${toneClass} ${className}`}>
      {icon && (
        <span
          className={`flex size-[28px] shrink-0 items-center justify-center rounded-[8px] md:size-[30px] md:rounded-[9px] ${
            tone === 'accent' ? 'bg-black/15' : 'wr-tile-soft'
          }`}
        >
          {icon}
        </span>
      )}
      <div className="min-w-0 flex-1">
        <div className="wr-label truncate">{label}</div>
        <div className="wr-num mt-1 truncate text-[16px] font-black leading-none md:text-[20px]">{value}</div>
        {sub && (
          <div className={`mt-1 truncate text-[8px] font-medium ${tone === 'accent' ? 'opacity-65' : 'text-white/42'}`}>
            {sub}
          </div>
        )}
      </div>
    </div>
  );
}

export function PersonRow({
  role,
  name,
  count,
  avg,
  icon,
  className = '',
}: {
  role: string;
  name?: string;
  count?: number;
  avg?: number;
  icon: ReactNode;
  className?: string;
}) {
  const meta = [count ? `${count} yapım` : null, avg && avg > 0 ? `★ ${avg.toFixed(1)}` : null]
    .filter(Boolean)
    .join(' · ');
  return (
    <div className={`wr-panel-2 flex min-w-0 items-center gap-2 px-2.5 py-2 md:gap-2.5 md:px-3 md:py-2.5 ${className}`}>
      <span className="wr-tile-soft flex size-[30px] shrink-0 items-center justify-center rounded-[10px] md:size-[38px] md:rounded-[11px]">
        {icon}
      </span>
      <div className="min-w-0 flex-1">
        <div className="wr-label">{role}</div>
        <div className="mt-1 truncate text-[12px] font-bold leading-tight text-white/92 md:text-[13.5px]">
          {name || '—'}
        </div>
        {meta && <div className="mt-0.5 truncate text-[8px] font-medium text-white/42">{meta}</div>}
      </div>
    </div>
  );
}

export function EmptyPanel({ text, className = '' }: { text: string; className?: string }) {
  return (
    <div className={`wr-panel-2 flex min-h-0 flex-1 items-center justify-center p-5 text-center ${className}`}>
      <p className="max-w-[280px] text-[10px] font-medium leading-relaxed text-white/45">{text}</p>
    </div>
  );
}

export function GenreBars({
  genres,
  maxItems = 5,
}: {
  genres: { name: string; count: number }[];
  maxItems?: number;
}) {
  const visible = genres.slice(0, maxItems);
  if (visible.length === 0) {
    return <p className="py-3 text-center text-[10px] text-white/35">Henüz tür verisi yok.</p>;
  }
  const max = Math.max(...visible.map((genre) => genre.count), 1);
  const total = genres.reduce((sum, genre) => sum + genre.count, 0) || 1;
  return (
    <div className="space-y-2.5 md:space-y-3">
      {visible.map((genre, index) => (
        <div key={genre.name} className="wr-rise" style={delayStyle(index * 55)}>
          <div className="flex items-baseline gap-2">
            <span className="w-4 shrink-0 text-[9px] font-black tabular-nums text-white/25">
              {String(index + 1).padStart(2, '0')}
            </span>
            <span className="min-w-0 flex-1 truncate text-[11.5px] font-bold leading-tight text-white/92 md:text-[13px]">
              {genre.name}
            </span>
            <span className="shrink-0 text-[8.5px] font-semibold tabular-nums text-white/38">
              %{Math.round((genre.count / total) * 100)}
            </span>
            <span className="wr-accent-text w-6 shrink-0 text-right text-[10.5px] font-black tabular-nums md:text-[12px]">
              {genre.count}
            </span>
          </div>
          <div className="ml-6 mt-1.5 h-[5px] overflow-hidden rounded-full bg-white/[0.065] md:h-[7px]">
            <div
              className="wr-bar-x h-full rounded-full"
              style={{
                ...delayStyle(index * 55 + 80),
                width: `${Math.max(8, (genre.count / max) * 100)}%`,
                background: 'var(--wr-a)',
              }}
            />
          </div>
        </div>
      ))}
    </div>
  );
}

export function RatingBars({ bars }: { bars: WrappedRatingBar[] }) {
  const max = Math.max(...bars.map((bar) => bar.count), 1);
  const total = bars.reduce((sum, bar) => sum + bar.count, 0);
  if (total === 0) {
    return <p className="py-4 text-center text-[10px] text-white/35">Henüz puan verisi yok.</p>;
  }
  return (
    <div className="relative" role="img" aria-label="Puan dağılımı">
      <div className="pointer-events-none absolute inset-x-0 bottom-[17px] top-[17px] flex flex-col justify-between">
        {[0, 1, 2, 3].map((line) => (
          <span key={line} className="block h-px w-full bg-white/[0.055]" />
        ))}
      </div>
      <div className="relative grid grid-cols-10 items-end gap-1 md:gap-2">
        {bars.map((bar, index) => (
          <div key={bar.score} className="flex min-w-0 flex-col items-center gap-1">
            <span
              className={`h-3 text-[8px] font-bold leading-none tabular-nums ${
                bar.count > 0 ? 'text-white/70' : 'text-transparent'
              }`}
            >
              {bar.count}
            </span>
            <div className="wr-rating-track flex h-[88px] w-full items-end justify-center md:h-[200px]">
              <div
                className="wr-bar-y w-full max-w-[18px] rounded-t-[4px] md:max-w-[24px]"
                style={{
                  ...delayStyle(index * 45),
                  height: `${bar.count > 0 ? Math.max(7, (bar.count / max) * 100) : 3}%`,
                  background: 'var(--wr-a)',
                  opacity: bar.count > 0 ? 0.5 + (bar.score / 10) * 0.5 : 0.16,
                }}
                title={`${bar.score} puan: ${bar.count} kayıt`}
              />
            </div>
            <span className="text-[8px] font-bold leading-none tabular-nums text-white/38">
              {bar.score}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function SharePoster({
  snapshot,
  scopeLabel,
  periodLabel,
}: {
  snapshot: WrappedSnapshot;
  scopeLabel: string;
  periodLabel: string;
}) {
  const pick = snapshot.topPicks[0];
  const genre = snapshot.genres[0]?.name || 'Sinema';
  const nickname = snapshot.profile.nickname || 'Sinevia';
  const initial = nickname.trim().charAt(0).toLocaleUpperCase('tr-TR') || 'S';
  return (
    <div className="wr-share-card mx-auto flex h-full max-h-[430px] min-h-0 aspect-[9/16] w-auto max-w-full flex-col p-3">
      <div className="flex shrink-0 items-center justify-between gap-1.5">
        <div className="flex shrink-0 items-center gap-1.5">
          <span className="wr-tile flex size-[18px] shrink-0 items-center justify-center">
            <Film size={10} strokeWidth={2.4} />
          </span>
          <span className="flex flex-col leading-none">
            <span className="whitespace-nowrap text-[5px] font-extrabold uppercase tracking-[0.24em] text-white/45">
              Sinevia
            </span>
            <span className="mt-[2px] whitespace-nowrap text-[8.5px] font-black uppercase leading-none tracking-[0.12em] text-white">
              Wrapped
            </span>
          </span>
        </div>
        <span className="min-w-0 truncate text-right text-[5.5px] font-extrabold uppercase leading-none tracking-[0.08em] text-white/50">
          {periodLabel}
        </span>
      </div>

      <div className="wr-share-poster relative mt-2.5 min-h-0 flex-1">
        {pick?.posterUrl ? (
          <Poster title={pick.title} posterUrl={pick.posterUrl} className="h-full w-full rounded-none" />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-white/[0.04]">
            <span className="text-4xl font-black tracking-[-0.06em] text-white/20">SV</span>
          </div>
        )}
        <div className="wr-scrim pointer-events-none absolute inset-0" />
        <span className="wr-accent-bg absolute left-2 top-2 rounded-[6px] px-1.5 py-1 text-[6px] font-black uppercase leading-none tracking-[0.1em]">
          {scopeLabel}
        </span>
        {pick && pick.rating > 0 && (
          <span className="absolute right-2 top-2 flex items-center gap-0.5 rounded-[6px] bg-black/80 px-1.5 py-1 text-[7.5px] font-black leading-none text-white">
            <Star size={6} className="wr-star" />
            {pick.rating.toFixed(1)}
          </span>
        )}
        <div className="absolute inset-x-2.5 bottom-2.5">
          <div className="flex items-start gap-1.5">
            <span className="mt-[1px] shrink-0 text-[12px] leading-none">{snapshot.persona.icon}</span>
            <span className="line-clamp-2 min-w-0 text-[10px] font-black leading-[1.1] text-white">
              {snapshot.persona.title}
            </span>
          </div>
          <div className="mt-1 truncate text-[6.5px] font-bold uppercase tracking-[0.12em] text-white/55">
            {pick?.title || genre}
          </div>
        </div>
      </div>

      <div className="mt-2.5 grid shrink-0 grid-cols-3 gap-1.5">
        {[
          { label: 'Süre', value: formatCompactDuration(snapshot.totalMinutes) },
          { label: 'Puan', value: `★ ${snapshot.rating.average.toFixed(1)}` },
          { label: 'Film', value: String(snapshot.counts.movies) },
        ].map((item) => (
          <div key={item.label} className="wr-panel-2 min-w-0 px-1.5 py-1.5">
            <div className="truncate text-[5.5px] font-extrabold uppercase leading-none tracking-[0.14em] text-white/40">
              {item.label}
            </div>
            <div className="mt-1 truncate whitespace-nowrap text-[8.5px] font-black leading-none tabular-nums text-white/92">
              {item.value}
            </div>
          </div>
        ))}
      </div>
      <div className="mt-2 flex shrink-0 items-center justify-between gap-2">
        <span className="flex min-w-0 items-center gap-1.5">
          <span className="wr-tile flex size-[15px] shrink-0 items-center justify-center text-[6px] font-black">
            {initial}
          </span>
          <span className="truncate text-[6.5px] font-extrabold uppercase tracking-[0.12em] text-white/65">
            {nickname}
          </span>
        </span>
        <span className="wr-accent-text shrink-0 text-[6.5px] font-extrabold uppercase tracking-[0.1em]">
          LVL {snapshot.profile.level}
        </span>
      </div>
    </div>
  );
}

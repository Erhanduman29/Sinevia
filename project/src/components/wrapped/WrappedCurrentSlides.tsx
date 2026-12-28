import { useMemo, type ComponentType, type ReactNode } from 'react';
import {
  Building2,
  Clapperboard,
  Download,
  Star,
  Users,
} from 'lucide-react';
import { ACHIEVEMENT_DEFS, AchievementIcon, TIER_COLORS, TIER_ORDER } from '../../lib/achievements';
import type { WrappedPick } from '../../lib/wrappedLogic';
import {
  AnimatedNumber,
  delayStyle,
  EmptyPanel,
  formatMinutes,
  GenreBars,
  MetricTile,
  PersonRow,
  Poster,
  PosterCard,
  RatingBars,
  SectionLabel,
  SharePoster,
  SlideTitle,
  type WrappedDeckSlideProps,
} from './WrappedPrimitives';

const n = (value: number): string => value.toLocaleString('tr-TR');
const WEEKDAYS = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'] as const;

function ProfileStrip({ nickname, level, totalXp }: { nickname: string; level: number; totalXp: number }) {
  const initial = (nickname || 'S').trim().charAt(0).toLocaleUpperCase('tr-TR') || 'S';
  return (
    <div className="wr-panel-2 hidden shrink-0 items-center justify-between gap-2 px-3 py-2 md:flex">
      <div className="flex min-w-0 items-center gap-2">
        <span className="wr-tile flex size-[22px] shrink-0 items-center justify-center text-[9px] font-black">
          {initial}
        </span>
        <span className="truncate text-[9px] font-extrabold uppercase tracking-[0.12em] text-white/70">
          {nickname}
        </span>
      </div>
      <span className="wr-num shrink-0 text-[8.5px] font-extrabold uppercase tracking-[0.08em] text-white/42">
        LVL {level} · {n(totalXp)} XP
      </span>
    </div>
  );
}

function HeroPoster({ pick, badge = 'ZİRVE' }: { pick?: WrappedPick; badge?: string }) {
  if (!pick) {
    return (
      <div className="wr-poster-card flex h-full w-full items-center justify-center">
        <div className="text-center">
          <div className="text-[38px] font-black leading-none tracking-[-0.06em] text-white/20">SV</div>
          <div className="mt-2 text-[7px] font-extrabold uppercase tracking-[0.24em] text-white/35">Sinevia</div>
        </div>
      </div>
    );
  }
  return <PosterCard pick={pick} badge={badge} featured className="h-full w-full" />;
}

function coverTitle(snapshot: WrappedDeckSlideProps['snapshot']): string {
  if (snapshot.scope === 'all') return 'Tüm zamanların özeti';
  if (snapshot.period === 'year') return `${snapshot.year} sinema özetin`;
  if (snapshot.period === 'month') return 'Son 30 günün özeti';
  return 'Tüm zamanların özeti';
}

function CoverSlide(props: WrappedDeckSlideProps) {
  const { snapshot, scopeLabel } = props;
  const { counts, persona, profile, rating, totalMinutes, totalDaysDecimal } = snapshot;
  const topGenre = snapshot.genres[0]?.name;
  const secondPick = snapshot.topPicks[1];
  const summaryLine = [
    `${n(counts.movies)} film`,
    `${n(counts.episodes)} bölüm`,
    `${n(counts.series)} farklı dizi`,
  ].join(' · ');

  return (
    <div className="wr-rise flex h-full min-h-0 flex-col gap-2.5 md:gap-3">
      <div className="flex shrink-0 items-end justify-between gap-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="wr-accent-bg flex h-[19px] min-w-[26px] shrink-0 items-center justify-center rounded-[6px] px-1 text-[8.5px] font-black leading-none">
              01
            </span>
            <span className="wr-label wr-label-accent truncate">Sinevia Wrapped · {scopeLabel}</span>
          </div>
          <h2 className="wr-display mt-1.5 text-[22px] leading-[1.02] md:mt-2 md:text-[40px] md:leading-[0.94]">{coverTitle(snapshot)}</h2>
        </div>
        <div className="hidden shrink-0 text-right md:block">
          <div className="wr-label">Rapor dönemi</div>
          <div className="mt-1.5 text-[11px] font-extrabold uppercase tracking-[0.12em] text-white/60">
            {snapshot.period === 'year' && snapshot.scope === 'current'
              ? `${snapshot.year} yılı`
              : snapshot.period === 'month' && snapshot.scope === 'current'
                ? 'Son 30 gün'
                : 'Tüm zamanlar'}
          </div>
        </div>
      </div>

      <div className="wr-mobile-cover md:hidden flex min-h-0 flex-1 flex-col justify-center gap-2.5">
        <div className="flex min-h-0 items-stretch gap-2.5">
          <div className="w-[44%] max-w-[180px] shrink-0">
            <div className="wr-cover-poster w-full aspect-[2/3]">
              <HeroPoster pick={snapshot.topPicks[0]} />
            </div>
          </div>

          <div className="flex min-w-0 flex-1 flex-col gap-2">
            <div className="wr-panel-accent flex min-h-0 flex-1 flex-col justify-center px-3.5 py-3">
              <div className="wr-label">Toplam süre</div>
              <div className="mt-1.5 flex items-end gap-1.5 leading-none">
                <span className="wr-num text-[34px] font-black">
                  <AnimatedNumber value={totalMinutes} />
                </span>
                <span className="mb-0.5 text-[10px] font-black opacity-60">dk</span>
              </div>
              <div className="mt-1.5 text-[8.5px] font-semibold opacity-70">
                {formatMinutes(totalMinutes)} · {totalDaysDecimal} gün
              </div>
            </div>

            <div className="grid shrink-0 grid-cols-2 gap-2">
              <MetricTile label="Film" value={n(counts.movies)} className="!px-2.5 !py-2" />
              <MetricTile label="Bölüm" value={n(counts.episodes)} className="!px-2.5 !py-2" />
            </div>

            <div className="wr-panel-2 flex shrink-0 items-center justify-between gap-2 px-3 py-2">
              <div className="min-w-0">
                <div className="wr-label">Ortalama puan</div>
                <div className="mt-0.5 truncate text-[8.5px] font-medium text-white/40">
                  {topGenre ? `Favori tür: ${topGenre}` : 'Henüz tür verisi yok'}
                </div>
              </div>
              <span className="flex shrink-0 items-center gap-1 text-[17px] font-black tabular-nums">
                <Star size={11} className="wr-star" />
                {rating.average.toFixed(1)}
              </span>
            </div>
          </div>
        </div>

        <div className="wr-panel-soft flex shrink-0 items-center gap-2.5 px-3 py-2.5">
          <span className="wr-tile-soft flex size-[34px] shrink-0 items-center justify-center rounded-[11px] text-[18px]">
            {persona.icon}
          </span>
          <div className="min-w-0 flex-1">
            <div className="wr-label wr-label-accent">Sinema karakterin</div>
            <div className="mt-0.5 truncate text-[13px] font-black leading-tight tracking-[-0.02em] text-white">
              {persona.title}
            </div>
            <p className="mt-0.5 line-clamp-1 text-[8.5px] font-medium text-white/50">{persona.desc}</p>
          </div>
          <div className="shrink-0 text-right">
            <div className="wr-label">Seviye</div>
            <div className="wr-num mt-1 text-[11px] font-black leading-none">LVL {profile.level}</div>
          </div>
        </div>

        <div className="wr-mobile-tall min-h-0 grid-cols-2 gap-2">
          {[
            {
              label: 'Favori tür',
              sub: topGenre ? 'en çok izlenen' : 'veri bekleniyor',
              value: topGenre ?? '—',
            },
            {
              label: 'En yüksek',
              sub: snapshot.topPicks[0]?.title ?? 'puan bekleniyor',
              value: snapshot.topPicks[0] && snapshot.topPicks[0].rating > 0
                ? `★ ${snapshot.topPicks[0].rating.toFixed(1)}`
                : '—',
            },
            {
              label: 'Tekrar',
              sub: `${snapshot.rewatches.uniqueTitles} farklı yapım`,
              value: `${snapshot.rewatches.total} kez`,
            },
            {
              label: 'En uzun seri',
              sub: snapshot.habits.maxDaily > 0 ? `en yoğun gün ${snapshot.habits.maxDaily} kayıt` : 'yeni başlıyor',
              value: `${snapshot.habits.maxStreakEver} gün`,
            },
          ].map((item) => (
            <div key={item.label} className="wr-panel-2 flex min-w-0 items-center justify-between gap-2 px-3 py-2">
              <div className="min-w-0">
                <div className="wr-label truncate">{item.label}</div>
                <div className="mt-0.5 truncate text-[7.5px] font-medium text-white/38">{item.sub}</div>
              </div>
              <div className="wr-num shrink-0 max-w-[48%] truncate text-[11px] font-black leading-none">{item.value}</div>
            </div>
          ))}
        </div>
      </div>

      <div className="hidden min-h-0 flex-1 gap-2.5 md:grid md:grid-cols-[minmax(0,0.95fr)_minmax(0,0.72fr)_minmax(0,0.93fr)] md:gap-4">
        <div className="flex min-h-0 items-center justify-center md:items-stretch md:justify-start">
          <div className="wr-cover-poster h-full max-w-full aspect-[2/3]">
            <HeroPoster pick={snapshot.topPicks[0]} />
          </div>
        </div>

        <div className="hidden min-h-0 min-w-0 flex-col gap-2.5 md:flex">
          <div className="wr-panel-soft flex min-h-0 flex-1 flex-col justify-center px-4 py-4">
            <div className="wr-label wr-label-accent">Sinema karakterin</div>
            <div className="mt-2.5 flex items-start gap-2.5">
              <span className="text-[26px] leading-none">{persona.icon}</span>
              <div className="min-w-0">
                <div className="text-[19px] font-black leading-[1.05] tracking-[-0.02em] text-white">
                  {persona.title}
                </div>
              </div>
            </div>
            <p className="mt-2 text-[9.5px] font-medium leading-relaxed text-white/55">{persona.desc}</p>
            <p className="mt-3 text-[8.5px] font-semibold leading-relaxed text-white/40">{summaryLine}</p>
          </div>
          {secondPick && (
            <div className="wr-panel flex shrink-0 items-center gap-3 px-3 py-2.5">
              <div className="h-[62px] w-[42px] shrink-0 overflow-hidden rounded-[7px]">
                <Poster title={secondPick.title} posterUrl={secondPick.posterUrl} className="h-full w-full" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="wr-label">İkinci sıradaki</div>
                <div className="mt-1 truncate text-[11.5px] font-bold text-white/90" title={secondPick.title}>
                  {secondPick.title}
                </div>
                <div className="mt-0.5 text-[8.5px] font-semibold text-white/40">{secondPick.kindLabel}</div>
              </div>
              {secondPick.rating > 0 && (
                <span className="flex shrink-0 items-center gap-1 text-[13px] font-black tabular-nums text-white">
                  <Star size={10} className="wr-star" />
                  {secondPick.rating.toFixed(1)}
                </span>
              )}
            </div>
          )}
        </div>

        <div className="flex min-h-0 min-w-0 flex-col gap-2 md:gap-2.5">
          <div className="wr-panel-accent flex min-h-0 flex-1 flex-col justify-center px-3.5 py-3 md:px-4 md:py-4">
            <div className="wr-label">Toplam süre</div>
            <div className="mt-1.5 flex items-end gap-1.5 leading-none">
              <span className="wr-num text-[33px] font-black md:text-[48px]">
                <AnimatedNumber value={totalMinutes} />
              </span>
              <span className="mb-0.5 text-[10px] font-black opacity-60 md:text-[12px]">dk</span>
            </div>
            <div className="mt-1.5 text-[8.5px] font-semibold opacity-70 md:mt-2 md:text-[10px]">
              {formatMinutes(totalMinutes)} · {totalDaysDecimal} gün
            </div>
          </div>
          <div className="grid shrink-0 grid-cols-2 gap-2">
            <MetricTile label="Film" value={n(counts.movies)} className="!px-2.5 !py-2 md:!px-3 md:!py-2.5" />
            <MetricTile label="Bölüm" value={n(counts.episodes)} className="!px-2.5 !py-2 md:!px-3 md:!py-2.5" />
          </div>
          <div className="wr-panel hidden shrink-0 items-center justify-between gap-2 px-3 py-2.5 md:flex">
            <div className="min-w-0">
              <div className="wr-label">Ortalama puan</div>
              <div className="mt-1 truncate text-[9px] font-medium text-white/40">
                {topGenre ? `Favori tür: ${topGenre}` : 'Henüz tür verisi yok'}
              </div>
            </div>
            <span className="flex shrink-0 items-center gap-1 text-[18px] font-black tabular-nums">
              <Star size={12} className="wr-star" />
              {rating.average.toFixed(1)}
            </span>
          </div>
        </div>
      </div>

      <ProfileStrip nickname={profile.nickname} level={profile.level} totalXp={profile.totalXp} />
    </div>
  );
}

function DaypartPanel({ snapshot, compact = false }: { snapshot: WrappedDeckSlideProps['snapshot']; compact?: boolean }) {
  const buckets = snapshot.stats.timeBuckets;
  const rows = [
    { label: 'Sabah', count: buckets.morning },
    { label: 'Gündüz', count: buckets.afternoon },
    { label: 'Akşam', count: buckets.evening },
    { label: 'Gece', count: buckets.night },
  ];
  const max = Math.max(...rows.map((row) => row.count), 1);
  const total = rows.reduce((sum, row) => sum + row.count, 0);
  return (
    <div className="flex min-h-0 flex-1 flex-col justify-center gap-2.5">
      {rows.map((row, index) => (
        <div key={row.label}>
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-[10.5px] font-bold text-white/85 md:text-[12px]">{row.label}</span>
            <span className="text-[8.5px] font-semibold tabular-nums text-white/40">
              {total > 0 ? `%${Math.round((row.count / total) * 100)}` : '—'}
            </span>
          </div>
          <div className="mt-1.5 h-[5px] overflow-hidden rounded-full bg-white/[0.07]">
            <div
              className="wr-bar-x h-full rounded-full"
              style={{
                ...delayStyle(index * 50),
                width: `${row.count > 0 ? Math.max(8, (row.count / max) * 100) : 0}%`,
                background: 'var(--wr-a)',
                opacity: row.count > 0 ? 1 : 0.2,
              }}
            />
          </div>
        </div>
      ))}
      {!compact && total === 0 && (
        <p className="text-[8.5px] text-white/35">İzleme saati bilgisi olan kayıt yok.</p>
      )}
    </div>
  );
}

function WeekdayPanel({ snapshot, compact = false }: { snapshot: WrappedDeckSlideProps['snapshot']; compact?: boolean }) {
  const raw = snapshot.habits.dayOfWeek;
  const values = [1, 2, 3, 4, 5, 6, 0].map((day) => raw[day] ?? 0);
  const max = Math.max(...values, 1);
  const busiestIndex = values.indexOf(Math.max(...values));
  const busiestLabel = values[busiestIndex] > 0 ? WEEKDAYS[busiestIndex] : null;
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className={`flex min-h-0 flex-1 items-end gap-1.5 md:gap-2 ${compact ? 'pt-1' : 'pt-2'}`}>
        {values.map((count, index) => (
          <div key={WEEKDAYS[index]} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1.5">
            <span className={`shrink-0 ${compact ? 'text-[7.5px]' : 'text-[8px]'} font-bold tabular-nums ${count > 0 ? 'text-white/55' : 'text-transparent'}`}>
              {count}
            </span>
            <div
              className="wr-bar-y w-full max-w-[22px] rounded-t-[4px]"
              style={{
                ...delayStyle(index * 40),
                height: `${count > 0 ? Math.max(8, (count / max) * 100) : 4}%`,
                background: 'var(--wr-a)',
                opacity: count > 0 ? 0.9 : 0.18,
              }}
            />
            <span
              className={`shrink-0 text-[7.5px] font-extrabold uppercase tracking-[0.04em] ${
                busiestLabel === WEEKDAYS[index] ? 'wr-accent-text' : 'text-white/38'
              }`}
            >
              {WEEKDAYS[index]}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

function MonthlyPanel({ snapshot }: { snapshot: WrappedDeckSlideProps['snapshot'] }) {
  const monthly = snapshot.stats.monthly;
  const max = Math.max(snapshot.stats.maxMonthly, 1);
  if (monthly.length === 0) {
    return (
      <div className="flex min-h-0 flex-1 items-center justify-center">
        <p className="text-[9px] text-white/35">Aylık veri henüz oluşmadı.</p>
      </div>
    );
  }
  return (
    <div className="flex min-h-0 flex-1 items-end gap-2 pt-2">
      {monthly.map(([key, value], index) => {
        const label = new Date(`${key}-01T00:00:00`).toLocaleDateString('tr-TR', { month: 'short' });
        return (
          <div key={key} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1.5">
            <span className={`shrink-0 text-[8px] font-bold tabular-nums ${value.total > 0 ? 'text-white/55' : 'text-transparent'}`}>
              {value.total}
            </span>
            <div
              className="wr-bar-y w-full max-w-[26px] rounded-t-[4px]"
              style={{
                ...delayStyle(index * 45),
                height: `${value.total > 0 ? Math.max(8, (value.total / max) * 100) : 4}%`,
                background: 'var(--wr-a)',
                opacity: value.total > 0 ? 0.9 : 0.18,
              }}
            />
            <span className="shrink-0 truncate text-[7.5px] font-extrabold uppercase tracking-[0.04em] text-white/38">
              {label}
            </span>
          </div>
        );
      })}
    </div>
  );
}

function TimeSlide(props: WrappedDeckSlideProps) {
  const { snapshot } = props;
  const { counts, habits, rating, stats, totalHours, totalMinutes, totalDaysDecimal } = snapshot;
  const timeRows = [
    { label: 'Sabah', count: stats.timeBuckets.morning },
    { label: 'Gündüz', count: stats.timeBuckets.afternoon },
    { label: 'Akşam', count: stats.timeBuckets.evening },
    { label: 'Gece', count: stats.timeBuckets.night },
  ];
  const timeTotal = timeRows.reduce((sum, row) => sum + row.count, 0);
  const timeMax = Math.max(...timeRows.map((row) => row.count), 1);
  const timePeak = [...timeRows].sort((a, b) => b.count - a.count)[0];
  const weekdayValues = [1, 2, 3, 4, 5, 6, 0].map((day) => habits.dayOfWeek[day] ?? 0);
  const busiestWeekday = weekdayValues.indexOf(Math.max(...weekdayValues));
  const busiestWeekdayLabel = weekdayValues[busiestWeekday] > 0 ? WEEKDAYS[busiestWeekday] : null;
  const noteItems = [
    { label: 'En uzun seri', value: `${habits.maxStreakEver} gün`, sub: 'kesintisiz izleme' },
    {
      label: 'En yoğun gün',
      value: habits.busiestDay.count > 0 ? `${habits.busiestDay.count} kayıt` : '—',
      sub: habits.busiestDay.count > 0 ? habits.busiestDay.date : 'henüz yok',
    },
    { label: 'Bu ay', value: `${stats.thisMonthCount} kayıt`, sub: 'güncel ay' },
    {
      label: 'Kalan film',
      value: `${stats.remainingMovies} film`,
      sub: `%${stats.movieCompletionPct} tamamlandı`,
    },
  ];
  return (
    <div className="wr-rise flex h-full min-h-0 flex-col gap-2.5 md:gap-3">
      <SlideTitle
        mark="02"
        eyebrow="Zaman Kapsülü"
        title="Ekran başındaki süren"
        subtitle="İzleme ritmin, en yoğun günlerin ve aylık tempon"
        right={
          <span className="wr-chip px-3 py-1.5 text-[8.5px] font-extrabold uppercase tracking-[0.1em]">
            {habits.maxStreakEver > 0 ? `${habits.maxStreakEver} günlük seri` : 'Yeni başlangıç'}
          </span>
        }
      />

      <div className="flex min-h-0 flex-1 flex-col gap-2 md:grid md:grid-cols-12 md:grid-rows-1 md:gap-3.5">
        <div className="wr-panel-accent flex flex-row items-center justify-between gap-3 px-4 py-3 md:col-span-4 md:flex-col md:items-stretch md:justify-between md:gap-0 md:px-5 md:py-5">
          <div className="min-w-0 flex-1 md:flex-none">
            <div className="wr-label">Toplam izleme</div>
            <div className="mt-1.5 flex items-end gap-1.5 leading-none">
              <span className="wr-num text-[38px] font-black md:text-[76px]">
                <AnimatedNumber value={totalHours} />
              </span>
              <span className="mb-1 text-[11px] font-black opacity-60 md:text-[13px]">SAAT</span>
            </div>
            <div className="mt-1.5 truncate text-[8.5px] font-semibold opacity-70 md:whitespace-normal md:text-[10px]">
              {n(totalMinutes)} dakika · {totalDaysDecimal} gün
            </div>
          </div>
          <div className="grid w-[48%] shrink-0 grid-cols-2 gap-1.5 md:mt-5 md:w-auto md:shrink md:grid-cols-2 md:gap-2">
            {[
              { label: 'Film', value: n(counts.movies) },
              { label: 'Bölüm', value: n(counts.episodes) },
              { label: 'Dizi', value: n(counts.series) },
              { label: 'Ort. puan', value: rating.average.toFixed(1) },
            ].map((item) => (
              <div key={item.label} className="min-w-0 rounded-[10px] bg-black/15 px-2 py-1.5 md:px-2.5 md:py-2">
                <div className="truncate text-[7px] font-extrabold uppercase tracking-[0.1em] opacity-60 md:text-[7.5px]">
                  {item.label}
                </div>
                <div className="wr-num mt-1 truncate text-[12px] font-black leading-none md:mt-1 md:text-[18px]">
                  {item.value}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="hidden min-h-0 grid-cols-2 grid-rows-2 gap-2.5 md:col-span-8 md:grid md:gap-3">
          <div className="wr-panel flex min-h-0 flex-col p-4">
            <SectionLabel>Günün saatleri</SectionLabel>
            <div className="mt-2 flex min-h-0 flex-1 flex-col">
              <DaypartPanel snapshot={snapshot} />
            </div>
          </div>
          <div className="wr-panel flex min-h-0 flex-col p-4">
            <div className="flex items-center justify-between gap-2">
              <SectionLabel>Haftanın günleri</SectionLabel>
              <span className="wr-label">En hareketli gün</span>
            </div>
            <WeekdayPanel snapshot={snapshot} />
          </div>
          <div className="wr-panel flex min-h-0 flex-col p-4">
            <div className="flex items-center justify-between gap-2">
              <SectionLabel>Son 6 ayın temposu</SectionLabel>
              <span className="wr-label">Kayıt / ay</span>
            </div>
            <MonthlyPanel snapshot={snapshot} />
          </div>
          <div className="wr-panel flex min-h-0 flex-col p-4">
            <SectionLabel>Küçük notlar</SectionLabel>
            <div className="mt-2.5 grid min-h-0 flex-1 grid-cols-2 gap-x-4 gap-y-3">
              {noteItems.map((item) => (
                <div key={item.label} className="flex min-w-0 flex-col justify-center">
                  <div className="wr-label truncate">{item.label}</div>
                  <div className="wr-num mt-1 truncate text-[16px] font-black leading-none">{item.value}</div>
                  <div className="mt-1 truncate text-[8px] font-medium text-white/38">{item.sub}</div>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="flex min-h-0 flex-1 flex-col gap-2 md:hidden">
          <div className="wr-panel flex shrink-0 flex-col p-2.5">
            <div className="flex items-center justify-between gap-2">
              <SectionLabel>Günün saatleri</SectionLabel>
              <span className="wr-label truncate">
                {timePeak && timePeak.count > 0 ? `Zirve ${timePeak.label}` : 'Kayıt yok'}
              </span>
            </div>
            <div className="mt-2 grid grid-cols-4 items-end gap-2">
              {timeRows.map((row, index) => (
                <div key={row.label} className="flex min-w-0 flex-col items-center text-center">
                  <span className="text-[8px] font-bold tabular-nums text-white/48">
                    {timeTotal > 0 ? `%${Math.round((row.count / timeTotal) * 100)}` : '—'}
                  </span>
                  <div className="mt-1 flex h-[clamp(36px,6.5dvh,55px)] w-full items-end justify-center">
                    <div
                      className="wr-bar-y w-full max-w-[20px] rounded-t-[4px]"
                      style={{
                        ...delayStyle(index * 45),
                        height: `${row.count > 0 ? Math.max(10, (row.count / timeMax) * 100) : 4}%`,
                        background: 'var(--wr-a)',
                        opacity: row.count > 0 ? 0.92 : 0.18,
                      }}
                    />
                  </div>
                  <span className="mt-1.5 truncate text-[9.5px] font-extrabold text-white/85">{row.label}</span>
                  <span className="mt-0.5 truncate text-[7px] font-medium text-white/35">{row.count} kayıt</span>
                </div>
              ))}
            </div>
          </div>

          <div className="wr-panel flex shrink-0 flex-col p-2.5">
            <div className="flex items-center justify-between gap-2">
              <SectionLabel>Haftanın günleri</SectionLabel>
              <span className="wr-label truncate">
                {busiestWeekdayLabel ? `En hareketli ${busiestWeekdayLabel}` : 'Kayıt yok'}
              </span>
            </div>
            <div className="mt-2 flex h-[clamp(84px,12dvh,106px)] min-h-0 shrink-0 flex-col">
              <WeekdayPanel snapshot={snapshot} compact />
            </div>
          </div>

          <div className="wr-mobile-xltall min-h-0 flex-1 flex-col gap-2">
            <div className="wr-panel flex min-h-0 flex-1 flex-col p-2.5">
              <div className="flex shrink-0 items-center justify-between gap-2">
                <SectionLabel>Son 6 ayın temposu</SectionLabel>
                <span className="wr-label">Kayıt / ay</span>
              </div>
              <div className="mt-1.5 flex min-h-0 flex-1 flex-col">
                <MonthlyPanel snapshot={snapshot} />
              </div>
            </div>
            <div className="grid shrink-0 grid-cols-2 gap-1.5">
              {noteItems.map((item) => (
                <div key={item.label} className="wr-panel-2 flex min-w-0 items-center justify-between gap-2 px-2.5 py-1.5">
                  <div className="min-w-0">
                    <div className="wr-label truncate text-[7.5px]">{item.label}</div>
                    <div className="mt-0.5 truncate text-[7px] font-medium text-white/38">{item.sub}</div>
                  </div>
                  <div className="wr-num shrink-0 text-[11px] font-black leading-none">{item.value}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function DnaSlide(props: WrappedDeckSlideProps) {
  const { snapshot } = props;
  const decades = snapshot.decades.slice(0, 4);
  const languages = snapshot.languages.slice(0, 4);
  const maxDecade = Math.max(...decades.map((item) => item.count), 1);
  return (
    <div className="wr-rise flex h-full min-h-0 flex-col gap-2.5 md:gap-3">
      <SlideTitle
        mark="03"
        eyebrow="Sinema DNA'n"
        title="Zevkinin DNA'sı"
        subtitle="Türler, imza isimler, dönemler ve diller"
      />

      <div className="flex min-h-0 flex-1 flex-col gap-2.5 md:hidden">
        <div className="wr-panel relative flex min-h-0 flex-1 flex-col overflow-hidden p-3.5">
          <span aria-hidden="true" className="wr-watermark -bottom-2 -right-1 text-[78px]">
            DNA
          </span>
          <div className="relative flex items-center justify-between gap-2">
            <SectionLabel>En çok izlenen türler</SectionLabel>
            <span className="wr-label">Pay · Adet</span>
          </div>
          <div className="wr-genre-5 relative mt-2 flex min-h-0 flex-1 flex-col justify-center">
            <GenreBars genres={snapshot.genres} maxItems={5} />
          </div>
        </div>

        <div className="wr-panel flex shrink-0 flex-col gap-2 p-2">
          <PersonRow
            role="Yönetmen"
            name={snapshot.directors[0]?.name}
            count={snapshot.directors[0]?.count}
            avg={snapshot.directors[0]?.avg}
            icon={<Clapperboard size={15} />}
            className="min-w-0"
          />
          <PersonRow
            role="Oyuncu"
            name={snapshot.actors[0]?.name}
            count={snapshot.actors[0]?.count}
            avg={snapshot.actors[0]?.avg}
            icon={<Users size={15} />}
            className="min-w-0"
          />
        </div>

        <div className="wr-mobile-tall min-h-0 grid-cols-2 gap-2">
          <div className="wr-panel-2 min-w-0 p-2.5">
            <div className="flex items-center justify-between gap-2">
              <SectionLabel>Dönemler</SectionLabel>
              <span className="wr-label">Yıl</span>
            </div>
            {decades.length === 0 ? (
              <p className="mt-2 text-[8px] text-white/35">Henüz veri yok.</p>
            ) : (
              <div className="mt-2 space-y-1.5">
                {decades.map((item, index) => (
                  <div key={item.decade} className="flex items-center gap-2">
                    <span className="w-8 shrink-0 text-[8.5px] font-black tabular-nums text-white/80">
                      {item.decade}
                    </span>
                    <div className="h-[4px] min-w-0 flex-1 overflow-hidden rounded-full bg-white/[0.07]">
                      <div
                        className="wr-bar-x h-full rounded-full"
                        style={{
                          ...delayStyle(index * 50),
                          width: `${Math.max(8, (item.count / maxDecade) * 100)}%`,
                          background: 'var(--wr-a)',
                        }}
                      />
                    </div>
                    <span className="w-4 shrink-0 text-right text-[8px] font-bold tabular-nums text-white/50">
                      {item.count}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="wr-panel-2 min-w-0 p-2.5">
            <div className="flex items-center justify-between gap-2">
              <SectionLabel>Diller</SectionLabel>
              <span className="wr-label">Adet</span>
            </div>
            {languages.length === 0 ? (
              <p className="mt-2 text-[8px] text-white/35">Henüz veri yok.</p>
            ) : (
              <div className="mt-2 space-y-1.5">
                {languages.map((item) => (
                  <div key={item.code} className="flex min-w-0 items-center justify-between gap-2">
                    <span className="min-w-0 truncate text-[9px] font-bold text-white/82">
                      <span className="mr-1">{item.flag}</span>
                      {item.name.replace(/\s*\([^)]*\)\s*$/, '')}
                    </span>
                    <span className="shrink-0 text-[8px] font-black tabular-nums text-white/45">{item.count}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="hidden min-h-0 flex-1 gap-2.5 md:grid md:grid-cols-12 md:grid-rows-1 md:gap-3.5">
        <div className="wr-panel relative flex min-h-0 flex-col overflow-hidden p-3.5 md:col-span-5 md:p-5">
          <span aria-hidden="true" className="wr-watermark -bottom-2 -right-1 text-[78px] md:text-[108px]">
            DNA
          </span>
          <div className="relative flex items-center justify-between gap-2">
            <SectionLabel>En çok izlenen türler</SectionLabel>
            <span className="wr-label">Pay · Adet</span>
          </div>
          <div className="wr-genre-5 relative mt-2 flex min-h-0 flex-1 flex-col justify-center">
            <GenreBars genres={snapshot.genres} maxItems={5} />
          </div>
        </div>

        <div className="grid min-h-0 grid-cols-1 grid-rows-[1fr_auto] gap-2.5 md:col-span-7 md:grid-cols-2 md:grid-rows-[1fr_1fr] md:gap-3">
          <div className="wr-panel flex min-h-0 flex-col justify-center gap-2 p-2.5 md:col-span-2 md:grid md:grid-cols-3 md:gap-2.5 md:p-3.5">
            <PersonRow
              role="Yönetmen"
              name={snapshot.directors[0]?.name}
              count={snapshot.directors[0]?.count}
              avg={snapshot.directors[0]?.avg}
              icon={<Clapperboard size={15} />}
              className="min-w-0 flex-1"
            />
            <PersonRow
              role="Oyuncu"
              name={snapshot.actors[0]?.name}
              count={snapshot.actors[0]?.count}
              avg={snapshot.actors[0]?.avg}
              icon={<Users size={15} />}
              className="min-w-0 flex-1"
            />
            <div className="hidden min-w-0 md:flex">
              <PersonRow
                role="Stüdyo"
                name={snapshot.studios[0]?.name}
                count={snapshot.studios[0]?.count}
                avg={snapshot.studios[0]?.avg}
                icon={<Building2 size={15} />}
                className="w-full"
              />
            </div>
          </div>

          <div className="wr-panel hidden min-h-0 flex-col justify-center p-4 md:flex">
            <div className="flex items-center justify-between gap-2">
              <SectionLabel>Dönemler</SectionLabel>
              <span className="wr-label">Yapım yılı</span>
            </div>
            {decades.length === 0 ? (
              <p className="mt-3 text-[9px] text-white/35">Henüz dönem verisi yok.</p>
            ) : (
              <div className="mt-3 space-y-2.5">
                {decades.map((item, index) => (
                  <div key={item.decade} className="flex items-center gap-2.5">
                    <span className="w-10 shrink-0 text-[10px] font-black tabular-nums text-white/80">
                      {item.decade}
                    </span>
                    <div className="h-[6px] min-w-0 flex-1 overflow-hidden rounded-full bg-white/[0.07]">
                      <div
                        className="wr-bar-x h-full rounded-full"
                        style={{
                          ...delayStyle(index * 50),
                          width: `${Math.max(8, (item.count / maxDecade) * 100)}%`,
                          background: 'var(--wr-a)',
                        }}
                      />
                    </div>
                    <span className="w-5 shrink-0 text-right text-[9.5px] font-bold tabular-nums text-white/50">
                      {item.count}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="wr-panel hidden min-h-0 flex-col justify-center p-4 md:flex">
            <div className="flex items-center justify-between gap-2">
              <SectionLabel>Diller</SectionLabel>
              <span className="wr-label">Öne çıkanlar</span>
            </div>
            {languages.length === 0 ? (
              <p className="mt-3 text-[9px] text-white/35">Henüz dil verisi yok.</p>
            ) : (
              <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2.5">
                {languages.map((item) => (
                  <div key={item.code} className="flex min-w-0 items-center justify-between gap-2">
                    <span className="min-w-0 truncate text-[10.5px] font-bold text-white/82">
                      <span className="mr-1.5">{item.flag}</span>
                      {item.name.replace(/\s*\([^)]*\)\s*$/, '')}
                    </span>
                    <span className="shrink-0 text-[9.5px] font-black tabular-nums text-white/45">
                      {item.count}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function PodiumSlide(props: WrappedDeckSlideProps) {
  const { snapshot } = props;
  const picks = snapshot.topPicks.slice(0, 5);
  const mobilePicks = picks.slice(0, 3);
  const bottomItems: ReactNode[] = [];
  if (picks[3]) {
    bottomItems.push(
      <div key="pick-4" className="wr-panel flex min-w-0 items-center gap-2 px-2.5 py-2">
        <div className="h-[52px] w-[36px] shrink-0 overflow-hidden rounded-[7px]">
          <Poster title={picks[3].title} posterUrl={picks[3].posterUrl} className="h-full w-full" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="wr-label">4. sıra</div>
          <div className="mt-1 truncate text-[10px] font-bold text-white/88">{picks[3].title}</div>
        </div>
        {picks[3].rating > 0 && (
          <span className="flex shrink-0 items-center gap-0.5 text-[10px] font-black tabular-nums text-white/80">
            <Star size={8} className="wr-star" />
            {picks[3].rating.toFixed(1)}
          </span>
        )}
      </div>,
    );
  }
  if (picks[4]) {
    bottomItems.push(
      <div key="pick-5" className="wr-panel flex min-w-0 items-center gap-2 px-2.5 py-2">
        <div className="h-[52px] w-[36px] shrink-0 overflow-hidden rounded-[7px]">
          <Poster title={picks[4].title} posterUrl={picks[4].posterUrl} className="h-full w-full" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="wr-label">5. sıra</div>
          <div className="mt-1 truncate text-[10px] font-bold text-white/88">{picks[4].title}</div>
        </div>
        {picks[4].rating > 0 && (
          <span className="flex shrink-0 items-center gap-0.5 text-[10px] font-black tabular-nums text-white/80">
            <Star size={8} className="wr-star" />
            {picks[4].rating.toFixed(1)}
          </span>
        )}
      </div>,
    );
  }
  if (snapshot.worstPick) {
    bottomItems.push(
      <div key="worst" className="wr-panel flex min-w-0 items-center gap-2.5 px-2.5 py-2">
        <div className="min-w-0 flex-1">
          <div className="wr-label">En düşük puan</div>
          <div className="mt-1 truncate text-[10px] font-bold text-white/88">{snapshot.worstPick.title}</div>
        </div>
        <span className="shrink-0 text-[11px] font-black tabular-nums text-white/55">
          {snapshot.worstPick.rating.toFixed(1)}
        </span>
      </div>,
    );
  }

  return (
    <div className="wr-rise flex h-full min-h-0 flex-col gap-2.5 md:gap-3">
      <SlideTitle
        mark="04"
        eyebrow="Şeref Kürsüsü"
        title="Zirvedeki yapımların"
        subtitle={picks.length > 0 ? 'En yüksek puanı alan yapımların sıralaması' : undefined}
        right={
          picks.length > 0 ? (
            <span className="wr-chip px-3 py-1.5 text-[8.5px] font-extrabold uppercase tracking-[0.1em]">
              {picks.length} yapım · ilk 5
            </span>
          ) : undefined
        }
      />

      {picks.length === 0 ? (
        <EmptyPanel text="Bu kapsamda henüz puanlanmış yapım yok." />
      ) : (
        <div className="min-h-0 flex-1">
          {/* Geniş ekran: büyük zirve afişi + sıralı ızgara */}
          <div className="hidden h-full min-h-0 grid-cols-12 gap-4 md:grid">
            {picks.length === 1 ? (
              <div className="col-span-12 flex min-h-0 justify-center">
                <div className="h-full aspect-[2/3]">
                  <PosterCard pick={picks[0]} rank={1} badge="ZİRVE" featured className="h-full w-full" />
                </div>
              </div>
            ) : (
              <>
                <div className="col-span-5 flex min-h-0 justify-center">
                  <div className="h-full aspect-[2/3] max-w-full">
                    <PosterCard pick={picks[0]} rank={1} badge="ZİRVE" featured className="h-full w-full" />
                  </div>
                </div>
                <div className="col-span-7 flex min-h-0 flex-col gap-3">
                  <div className="grid min-h-0 flex-1 grid-cols-2 gap-3">
                    <div className="flex min-h-0 justify-center">
                      <div className="h-full aspect-[2/3] max-w-full">
                        <PosterCard pick={picks[1]} rank={2} className="h-full w-full" />
                      </div>
                    </div>
                    {picks[2] ? (
                      <div className="flex min-h-0 justify-center">
                        <div className="h-full aspect-[2/3] max-w-full">
                          <PosterCard pick={picks[2]} rank={3} className="h-full w-full" />
                        </div>
                      </div>
                    ) : (
                      <div className="wr-panel flex min-h-0 flex-col items-center justify-center gap-2 p-4 text-center">
                        <Star size={20} className="wr-star" />
                        <div className="text-[11px] font-black text-white/80">İlk üçlü tamamlanıyor</div>
                        <p className="max-w-[220px] text-[9px] leading-relaxed text-white/40">
                          Daha fazla yapım puanladıkça sıralama burada genişler.
                        </p>
                      </div>
                    )}
                  </div>
                  {bottomItems.length > 0 && (
                    <div
                      className="grid shrink-0 gap-2.5"
                      style={{ gridTemplateColumns: `repeat(${bottomItems.length}, minmax(0, 1fr))` }}
                    >
                      {bottomItems}
                    </div>
                  )}
                </div>
              </>
            )}
          </div>

          {/* Dar ekran: ilk 2 yapım oranlı afiş + 3. sıra kompakt satır */}
          <div className="flex h-full min-h-0 flex-col justify-center gap-2.5 md:hidden">
            <div className={`mx-auto grid w-full gap-2.5 ${mobilePicks.length === 1 ? 'max-w-[190px] grid-cols-1' : 'grid-cols-2'}`}>
              {mobilePicks.slice(0, 2).map((pick, idx) => (
                <div key={pick.key || idx} className="w-full overflow-hidden rounded-[14px] aspect-[2/3]">
                  <PosterCard
                    pick={pick}
                    rank={idx + 1}
                    badge={idx === 0 ? 'ZİRVE' : undefined}
                    featured={idx === 0}
                    className="h-full w-full"
                  />
                </div>
              ))}
            </div>
            {mobilePicks[2] && (
              <div className="wr-panel flex w-full items-center gap-2.5 px-3 py-2">
                <div className="h-[51px] w-[34px] shrink-0 overflow-hidden rounded-[7px]">
                  <Poster title={mobilePicks[2].title} posterUrl={mobilePicks[2].posterUrl} className="h-full w-full" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="wr-label">3. sıra</div>
                  <div className="mt-0.5 truncate text-[11px] font-bold text-white/88">{mobilePicks[2].title}</div>
                </div>
                {mobilePicks[2].rating > 0 && (
                  <span className="flex shrink-0 items-center gap-0.5 text-[11px] font-black tabular-nums text-white/80">
                    <Star size={8} className="wr-star" />
                    {mobilePicks[2].rating.toFixed(1)}
                  </span>
                )}
              </div>
            )}
            {(picks[3] || picks[4] || snapshot.worstPick) && (
              <div className="wr-mobile-tall w-full grid-cols-2 gap-2 md:hidden">
                {picks.slice(3, 5).map((pick, idx) => (
                  <div key={pick.key || idx} className="wr-panel-2 flex min-w-0 items-center gap-2 px-2.5 py-1.5">
                    <span className="wr-accent-text shrink-0 text-[10px] font-black tabular-nums">{idx + 4}.</span>
                    <span className="min-w-0 flex-1 truncate text-[10px] font-bold text-white/88">{pick.title}</span>
                    {pick.rating > 0 && (
                      <span className="flex shrink-0 items-center gap-0.5 text-[9px] font-black tabular-nums text-white/70">
                        <Star size={7} className="wr-star" />
                        {pick.rating.toFixed(1)}
                      </span>
                    )}
                  </div>
                ))}
                {snapshot.worstPick && (
                  <div className="wr-panel-2 col-span-2 flex min-w-0 items-center gap-2 px-2.5 py-1.5">
                    <span className="wr-label shrink-0">En düşük puan</span>
                    <span className="min-w-0 flex-1 truncate text-[10px] font-bold text-white/88">{snapshot.worstPick.title}</span>
                    <span className="shrink-0 text-[9px] font-black tabular-nums text-white/55">
                      {snapshot.worstPick.rating.toFixed(1)}
                    </span>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function CriticSlide(props: WrappedDeckSlideProps) {
  const { snapshot } = props;
  const { rating } = snapshot;
  const highest = snapshot.topPicks[0];
  const lowest = snapshot.worstPick;
  const topCount = rating.bars[9]?.count ?? 0;
  const topBar = rating.bars.reduce((best, bar) => (bar.count > best.count ? bar : best), rating.bars[0]);
  const metricItems = [
    { label: 'Film ortalaması', short: 'Film ort.', value: rating.ratedCount > 0 ? rating.movieAverage.toFixed(1) : '—' },
    { label: 'Dizi ortalaması', short: 'Dizi ort.', value: rating.ratedCount > 0 ? rating.seriesAverage.toFixed(1) : '—' },
    { label: 'En yüksek', short: 'En yüksek', value: highest ? `★ ${highest.rating.toFixed(1)}` : '—' },
    { label: 'En düşük', short: 'En düşük', value: lowest ? lowest.rating.toFixed(1) : '—' },
  ];
  return (
    <div className="wr-rise flex h-full min-h-0 flex-col gap-2.5 md:gap-3">
      <SlideTitle
        mark="05"
        eyebrow="Jüri Koltuğu"
        title="Puan çizgin"
        subtitle="Film ve dizilerdeki puan alışkanlığın"
      />

      <div className="grid min-h-0 flex-1 grid-cols-1 grid-rows-[auto_1fr] gap-2.5 md:grid-cols-12 md:grid-rows-1 md:gap-3.5">
        <div className="wr-panel-soft flex flex-col justify-between gap-3 px-4 py-3 md:col-span-4 md:gap-0 md:px-5 md:py-5">
          <div className="flex items-center justify-between gap-3 md:block">
            <div className="min-w-0">
              <div className="wr-label wr-label-accent">Ortalama puan</div>
              <div className="mt-1.5 flex items-end gap-1.5 leading-none">
                <span className="wr-num text-[38px] font-black md:text-[74px]">
                  <AnimatedNumber value={rating.average} decimals={1} />
                </span>
                <span className="mb-1 text-[10px] font-bold text-white/40 md:text-[13px]">/10</span>
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1">
                <span className={`text-[11px] font-black md:text-[14px] ${rating.persona.color}`}>
                  {rating.persona.label}
                </span>
                <span className="text-[8px] font-medium text-white/40 md:text-[8.5px]">
                  {rating.ratedCount > 0 ? `${rating.ratedCount} puanlı kayıt` : 'Henüz puan yok'}
                </span>
              </div>
            </div>

            <div className="grid shrink-0 grid-cols-2 gap-x-3 gap-y-2 md:hidden">
              {metricItems.map((item) => (
                <div key={item.short} className="min-w-0">
                  <div className="wr-label truncate text-[7.5px]">{item.short}</div>
                  <div className="wr-num mt-1 truncate text-[12px] font-black leading-none">{item.value}</div>
                </div>
              ))}
            </div>
          </div>

          <div className="hidden md:block">
            <div className="flex items-center justify-between gap-2">
              <span className="wr-label">Puan ekseni</span>
              <span className="text-[8px] font-semibold text-white/40">
                Ort. {rating.average.toFixed(1)} · En yüksek {highest ? highest.rating.toFixed(1) : '—'}
              </span>
            </div>
            <div className="mt-2 h-[6px] overflow-hidden rounded-full bg-white/[0.08]">
              <div
                className="h-full rounded-full"
                style={{
                  width: `${Math.min(100, Math.max(0, ((rating.average - 1) / 9) * 100))}%`,
                  background: 'var(--wr-a)',
                }}
              />
            </div>
            <div className="mt-1.5 flex justify-between text-[7px] font-bold tabular-nums text-white/30">
              {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((tick) => (
                <span key={tick}>{tick}</span>
              ))}
            </div>
          </div>

          <div className="hidden grid-cols-2 gap-x-3 gap-y-3.5 md:grid">
            {metricItems.map((item) => (
              <div key={item.label} className="min-w-0">
                <div className="wr-label truncate">{item.label}</div>
                <div className="wr-num mt-1.5 truncate text-[20px] font-black leading-none">{item.value}</div>
              </div>
            ))}
          </div>


        </div>

        <div className="wr-panel flex min-h-0 flex-col p-3 md:col-span-8 md:p-5">
          <div className="flex shrink-0 items-center justify-between gap-2">
            <SectionLabel>Puan dağılımı</SectionLabel>
            <span className="wr-label">1 → 10</span>
          </div>
          <div className="mt-2.5 flex min-h-0 flex-1 items-center md:mt-4">
            <div className="w-full">
              <RatingBars bars={rating.bars} />
            </div>
          </div>
          <div className="mt-3 hidden shrink-0 items-center justify-between gap-3 md:flex">
            <span className="text-[8.5px] font-medium text-white/42">
              {topCount > 0 ? `${topCount} kez tam puan verdin` : 'Henüz tam puanın yok'}
            </span>
            <span className="wr-label">
              {rating.ratedCount > 0
                ? `En çok ${rating.bars.reduce((best, bar) => (bar.count > best.count ? bar : best), rating.bars[0]).score} puan`
                : 'Veri bekleniyor'}
            </span>
          </div>
          <div className="mt-2.5 flex shrink-0 items-center justify-between gap-3 md:hidden">
            <span className="text-[8px] font-medium text-white/42">
              {topCount > 0 ? `${topCount} kez tam puan verdin` : 'Henüz tam puanın yok'}
            </span>
            <span className="wr-label truncate text-right">
              {rating.ratedCount > 0 && topBar ? `En çok ${topBar.score} puan` : 'Veri bekleniyor'}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

function RewatchSlide(props: WrappedDeckSlideProps) {
  const { snapshot } = props;
  const allRewatchItems = snapshot.rewatches.items;
  const items = allRewatchItems.slice(0, 3);
  const picks: WrappedPick[] = items.map((item) => ({
    key: item.key,
    title: item.title,
    rating: item.lastRating ?? 0,
    kind: item.kind,
    kindLabel: item.kind === 'series' ? 'Dizi' : 'Film',
    posterUrl: item.posterUrl,
  }));
  const summary = `${snapshot.rewatches.total} tekrar izleme · ${snapshot.rewatches.uniqueTitles} farklı yapım`;
  const extraCount = Math.max(0, allRewatchItems.length - 3);
  const mostWatched = [...allRewatchItems].sort((a, b) => b.totalWatches - a.totalWatches)[0];
  const rewatchShare = snapshot.counts.entries > 0
    ? Math.round((snapshot.rewatches.total / snapshot.counts.entries) * 100)
    : 0;
  const maxRewatchCount = Math.max(...allRewatchItems.map((item) => item.count), 1);
  const mobileSummary = [
    {
      label: 'En çok tekrar',
      value: items[0] ? `${items[0].count}×` : '—',
      sub: items[0]?.title ?? 'veri bekleniyor',
    },
    {
      label: 'En çok izleme',
      value: mostWatched ? `${mostWatched.totalWatches}×` : '—',
      sub: mostWatched?.title ?? 'veri bekleniyor',
    },
    {
      label: 'Tekrar payı',
      value: snapshot.counts.entries > 0 ? `%${rewatchShare}` : '—',
      sub: snapshot.counts.entries > 0 ? `${n(snapshot.counts.entries)} kayıttan` : 'kayıt yok',
    },
  ];

  return (
    <div className="wr-rise flex h-full min-h-0 flex-col gap-2.5 md:gap-3">
      <SlideTitle
        mark="06"
        eyebrow="Tekrar İzlemeler"
        title="Geri döndüğün yapımlar"
        subtitle={`${summary} · İkinci kez açtığın her sahne`}
      />

      {picks.length === 0 ? (
        <EmptyPanel text="Tekrar izlemelerin toplam sayıya dahil; arşivde ayrı yapım adı saklanmıyor." />
      ) : (
        <div className="flex min-h-0 flex-1 flex-col justify-center gap-2.5 md:grid md:grid-cols-12 md:justify-normal md:gap-3.5">
          <div className="wr-panel-accent flex shrink-0 items-center justify-between gap-3 px-4 py-3 md:col-span-4 md:flex-col md:items-stretch md:justify-between md:px-5 md:py-5">
            <div className="min-w-0">
              <div className="wr-label">Tekrar izleme</div>
              <div className="mt-1 flex items-end gap-1.5 leading-none md:mt-2">
                <span className="wr-num text-[34px] font-black md:text-[86px]">
                  <AnimatedNumber value={snapshot.rewatches.total} />
                </span>
                <span className="mb-0.5 text-[9px] font-black uppercase opacity-60 md:mb-2 md:text-[12px]">kez</span>
              </div>
              <div className="mt-1 text-[8px] font-semibold opacity-65 md:hidden">
                {snapshot.rewatches.uniqueTitles} farklı yapım
                {snapshot.rewatches.archivedCount > 0 ? ` · arşivde +${snapshot.rewatches.archivedCount}` : ''}
              </div>
            </div>
            {items[0] && (
              <div className="hidden md:block">
                <div className="wr-label">En çok tekrar</div>
                <div className="mt-1.5 line-clamp-2 text-[15px] font-black leading-tight">
                  {items[0].title}
                </div>
                <div className="mt-1.5 text-[9px] font-semibold opacity-60">
                  {items[0].count} kez tekrar · {items[0].totalWatches} izleme
                </div>
              </div>
            )}
            {items[0] && (
              <div className="min-w-0 max-w-[52%] text-right md:hidden">
                <div className="wr-label">En çok tekrar</div>
                <div className="mt-1 truncate text-[12px] font-black leading-tight">{items[0].title}</div>
                <div className="mt-0.5 text-[8px] font-semibold opacity-65">
                  {items[0].count} kez tekrar · {items[0].totalWatches} izleme
                </div>
              </div>
            )}
            <div className="hidden text-right md:block md:text-left">
              <div className="text-[9px] font-bold opacity-70 md:text-[10px]">
                {snapshot.rewatches.uniqueTitles} farklı yapım
              </div>
              {snapshot.rewatches.archivedCount > 0 ? (
                <div className="mt-1 text-[8px] font-semibold opacity-55 md:mt-2 md:text-[9px]">
                  Arşivde +{snapshot.rewatches.archivedCount} tekrar
                </div>
              ) : (
                <div className="mt-1 text-[8px] font-semibold opacity-55 md:mt-2 md:text-[9px]">
                  {summary}
                </div>
              )}
              {extraCount > 0 && (
                <div className="mt-1 text-[8.5px] font-semibold opacity-60">
                  Listede öne çıkan {items.length} yapım · +{extraCount} daha
                </div>
              )}
            </div>
          </div>

          <div className="flex min-h-0 flex-1 flex-col justify-center gap-2.5 md:contents">
            <div
              className={`grid min-h-0 gap-2 md:col-span-8 md:max-w-none md:flex-1 md:items-stretch md:gap-3 ${
                picks.length === 1
                  ? 'mx-auto w-full max-w-[170px] grid-cols-1 md:mx-0 md:grid-cols-3'
                  : picks.length === 2
                    ? 'mx-auto w-full max-w-[300px] grid-cols-2 md:mx-0 md:grid-cols-3'
                    : 'w-full grid-cols-3'
              }`}
            >
              {picks.map((pick, index) => (
                <div
                  key={pick.key}
                  className="wr-rise relative aspect-[2/3] min-h-0 w-full md:aspect-auto"
                  style={delayStyle(index * 70 + 60)}
                >
                  <PosterCard pick={pick} badge={`${items[index].count}×`} className="h-full w-full" />
                  <span
                    className={`absolute left-2 top-2 z-[5] flex h-[21px] min-w-[21px] items-center justify-center rounded-[7px] px-1.5 text-[10px] font-black tabular-nums md:hidden ${
                      index === 0 ? 'wr-accent-bg' : 'bg-black/75 text-white'
                    }`}
                  >
                    {index + 1}
                  </span>
                </div>
              ))}
            </div>

            <div className="grid shrink-0 grid-cols-3 gap-2 md:hidden">
              {mobileSummary.map((item) => (
                <div key={item.label} className="wr-panel-2 flex min-w-0 flex-col items-center justify-center px-1.5 py-2 text-center">
                  <div className="wr-label w-full truncate text-[7px]">{item.label}</div>
                  <div className="wr-num mt-1 text-[14px] font-black leading-none">{item.value}</div>
                  <div className="mt-1 w-full truncate text-[7px] font-medium text-white/38">{item.sub}</div>
                </div>
              ))}
            </div>
            {extraCount > 0 && (
              <div className="shrink-0 text-center text-[8px] font-semibold text-white/35 md:hidden">
                Listede öne çıkan {items.length} yapım · +{extraCount} daha
              </div>
            )}

            <div className="wr-rewatch-tall min-h-0 flex-1 grid-cols-1 md:hidden">
              <div className="wr-panel flex min-h-0 flex-1 flex-col p-3">
                <div className="flex shrink-0 items-center justify-between gap-2">
                  <SectionLabel>Tekrar dağılımı</SectionLabel>
                  <span className="wr-label">Tekrar · İzleme</span>
                </div>
                <div className="mt-2 flex min-h-0 flex-1 flex-col gap-1.5">
                  {allRewatchItems.map((item, index) => (
                    <div
                      key={item.key}
                      className="wr-panel-2 wr-rewatch-row flex min-h-0 flex-1 flex-col justify-center px-3 py-2"
                    >
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="min-w-0 truncate text-[10.5px] font-bold text-white/90">
                          <span className="wr-accent-text mr-1.5 tabular-nums">{index + 1}.</span>
                          {item.title}
                        </span>
                        <span className="wr-num shrink-0 text-[9.5px] font-black text-white/70">
                          {item.count}× tekrar
                        </span>
                      </div>
                      <div className="mt-1 h-[5px] overflow-hidden rounded-full bg-white/[0.06]">
                        <div
                          className="wr-bar-x h-full rounded-full"
                          style={{
                            ...delayStyle(index * 55 + 140),
                            width: `${Math.max(8, (item.count / maxRewatchCount) * 100)}%`,
                            background: 'var(--wr-a)',
                          }}
                        />
                      </div>
                      <div className="wr-rewatch-meta mt-1 flex items-center justify-between gap-2 text-[7.5px] font-medium text-white/35">
                        <span>Toplam {item.totalWatches} izleme</span>
                        <span>{item.kind === 'series' ? 'Dizi' : 'Film'}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function CharacterSlide(props: WrappedDeckSlideProps) {
  const { snapshot, achievements } = props;
  const { persona, profile } = snapshot;
  const progressByAchievement = useMemo(
    () => new Map((achievements || []).map((prog) => [prog.achievementId, prog])),
    [achievements],
  );
  const badges = useMemo(() => {
    const list: {
      key: string;
      achievementId: string;
      name: string;
      tierLabel: string;
      tier: string;
      description: string;
      hidden: boolean;
      rank: number;
    }[] = [];
    progressByAchievement.forEach((prog, achievementId) => {
      const def = ACHIEVEMENT_DEFS.find((item) => item.id === achievementId);
      if (!def) return;
      const unlocked = prog.unlockedTiers || [];
      let bestTierDef: (typeof def.tiers)[number] | undefined;
      let bestRank = -1;
      for (const tierDef of def.tiers) {
        if (!unlocked.includes(tierDef.tier)) continue;
        const rank = TIER_ORDER.indexOf(tierDef.tier);
        if (rank > bestRank) {
          bestRank = rank;
          bestTierDef = tierDef;
        }
      }
      if (!bestTierDef) return;
      list.push({
        key: `${def.id}-${bestTierDef.tier}`,
        achievementId: def.id,
        name: bestTierDef.name || def.name,
        tierLabel: TIER_COLORS[bestTierDef.tier]?.label ?? bestTierDef.tier,
        tier: bestTierDef.tier,
        description: def.description.replace('{threshold}', String(bestTierDef.threshold)),
        hidden: Boolean(def.hidden || def.secret),
        rank: bestRank,
      });
    });
    list.sort((a, b) => b.rank - a.rank || a.name.localeCompare(b.name, 'tr'));
    return list.slice(0, 3);
  }, [progressByAchievement]);

  const achievementItems = useMemo(() => {
    const badgeIds = new Set(badges.map((badge) => badge.achievementId));
    const rows: {
      key: string;
      achievementId: string;
      title: string;
      tierLabel: string;
      iconTier: string;
      description: string;
      current: number;
      target: number;
      pct: number;
      done: boolean;
      inProgress: boolean;
      usedAsBadge: boolean;
    }[] = [];
    progressByAchievement.forEach((prog, achievementId) => {
      const def = ACHIEVEMENT_DEFS.find((item) => item.id === achievementId);
      if (!def || def.tiers.length === 0) return;
      const unlocked = prog.unlockedTiers || [];
      const nextTier = def.tiers.find((tierDef) => !unlocked.includes(tierDef.tier));
      const highestTier = [...def.tiers].reverse().find((tierDef) => unlocked.includes(tierDef.tier));
      const targetTier = nextTier ?? highestTier ?? def.tiers[0];
      const current = Math.max(0, Number(prog.current) || 0);
      const target = Math.max(1, Number(targetTier.threshold) || 1);
      const done = !nextTier;
      const inProgress = Boolean(nextTier && current > 0);
      const hidden = Boolean(def.hidden || def.secret);
      if (hidden && !done && !inProgress) return;
      rows.push({
        key: def.id,
        achievementId: def.id,
        title: def.name,
        tierLabel: TIER_COLORS[targetTier.tier]?.label ?? targetTier.tier,
        iconTier: done || inProgress ? targetTier.tier : 'locked',
        description: def.description.replace('{threshold}', String(targetTier.threshold)),
        current,
        target,
        pct: done ? 100 : Math.min(100, Math.round((current / target) * 100)),
        done,
        inProgress,
        usedAsBadge: badgeIds.has(def.id),
      });
    });
    rows.sort((a, b) => {
      if (a.usedAsBadge !== b.usedAsBadge) return a.usedAsBadge ? 1 : -1;
      if (a.inProgress !== b.inProgress) return a.inProgress ? -1 : 1;
      if (a.done !== b.done) return a.done ? -1 : 1;
      if (b.pct !== a.pct) return b.pct - a.pct;
      return a.title.localeCompare(b.title, 'tr');
    });
    return rows.slice(0, 3);
  }, [progressByAchievement, badges]);

  return (
    <div className="wr-rise flex h-full min-h-0 flex-col gap-2.5 md:gap-3">
      <SlideTitle mark="07" eyebrow="Karakter & Rozetler" title="Sinema karakterin" />

      <div className="flex min-h-0 flex-1 flex-col gap-2 md:grid md:grid-cols-12 md:grid-rows-1 md:gap-3.5">
        <div className="wr-panel-soft wr-char-profile flex shrink-0 items-center gap-3 px-3 py-2.5 md:col-span-4 md:flex-col md:items-stretch md:justify-between md:px-5 md:py-5">
          <div className="min-w-0 md:flex-1">
            <div className="flex items-center gap-3 md:block">
              <span className="wr-char-profile-icon wr-tile flex size-[38px] shrink-0 items-center justify-center rounded-[11px] text-[18px] md:size-[58px] md:rounded-[17px] md:text-[28px]">
                {persona.icon}
              </span>
              <div className="min-w-0 md:mt-4">
                <div className="wr-label wr-label-accent">Sinema karakterin</div>
                <div className="mt-1 truncate text-[15px] font-black leading-tight tracking-[-0.02em] md:mt-2 md:whitespace-normal md:text-[23px] md:leading-[1.05]">
                  {persona.title}
                </div>
              </div>
            </div>
            <p className="wr-char-profile-desc mt-1.5 line-clamp-1 text-[8.5px] font-medium leading-relaxed text-white/55 md:mt-3 md:line-clamp-3 md:text-[10.5px]">
              {persona.desc}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-3 md:grid md:grid-cols-3 md:gap-2">
            <div className="text-right md:text-left">
              <div className="wr-label">Seviye</div>
              <div className="wr-num mt-1 text-[18px] font-black leading-none md:text-[24px]">LVL {profile.level}</div>
              <div className="mt-1 text-[7.5px] font-semibold text-white/40 md:hidden">{n(profile.totalXp)} XP</div>
            </div>
            <div className="hidden md:block">
              <div className="wr-label">Deneyim</div>
              <div className="wr-num mt-1 text-[19px] font-black leading-none">{n(profile.totalXp)}</div>
            </div>
            <div className="hidden md:block">
              <div className="wr-label">Rozet</div>
              <div className="wr-num mt-1 text-[19px] font-black leading-none">{profile.unlockedTierCount}</div>
            </div>
          </div>
        </div>

        <div className="wr-panel wr-char-panel flex min-h-0 flex-1 flex-col p-2.5 md:col-span-4 md:flex-none md:p-4">
          <div className="wr-char-panel-head flex shrink-0 items-center justify-between gap-2">
            <SectionLabel>Öne çıkan rozetler</SectionLabel>
            <span className="wr-label">
              {profile.unlockedTierCount > 0 ? `${profile.unlockedTierCount} açık` : '0'}
            </span>
          </div>
          {badges.length > 0 ? (
            <div className="wr-char-rows mt-2 flex min-h-0 flex-1 flex-col gap-1.5 md:mt-3 md:gap-2">
              {badges.map((badge, index) => (
                <div
                  key={badge.key}
                  className="wr-panel-2 wr-rise wr-char-row flex min-h-0 flex-1 items-center gap-2 px-2 py-1.5 md:gap-2.5 md:px-2.5 md:py-2"
                  style={delayStyle(index * 60 + 80)}
                >
                  <AchievementIcon
                    achievementId={badge.achievementId}
                    tier={badge.tier}
                    size={26}
                    className="wr-char-icon !h-[34px] !w-[34px] md:!h-[46px] md:!w-[46px]"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="wr-label wr-label-accent wr-char-meta truncate text-[7.5px] md:text-[8px]">
                      {badge.tierLabel} rozet{badge.hidden ? ' · Gizli' : ''}
                    </div>
                    <div className="wr-char-title mt-0.5 truncate text-[11px] font-black leading-tight text-white/95 md:text-[12.5px]">
                      {badge.name}
                    </div>
                    <p className="wr-char-desc mt-0.5 line-clamp-2 text-[8px] font-medium leading-snug text-white/48 md:text-[9.5px]">
                      {badge.description}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="flex flex-1 items-center justify-center text-center text-[10px] text-white/35">
              Henüz açılmış rozet yok.
            </div>
          )}
        </div>

        <div className="wr-panel wr-char-panel flex min-h-0 flex-1 flex-col p-2.5 md:col-span-4 md:flex-none md:p-4">
          <div className="wr-char-panel-head flex shrink-0 items-center justify-between gap-2">
            <SectionLabel>Başarımlar</SectionLabel>
            <span className="wr-label">Sıradaki hedefler</span>
          </div>
          {achievementItems.length > 0 ? (
            <div className="wr-char-rows mt-2 flex min-h-0 flex-1 flex-col gap-1.5 md:mt-3 md:gap-2">
              {achievementItems.map((item, index) => (
                <div
                  key={item.key}
                  className="wr-panel-2 wr-rise wr-char-row flex min-h-0 flex-1 items-center gap-2 px-2 py-1.5 md:gap-2.5 md:px-2.5 md:py-2"
                  style={delayStyle(index * 60 + 140)}
                >
                  <AchievementIcon
                    achievementId={item.achievementId}
                    tier={item.iconTier}
                    size={24}
                    className="wr-char-icon !h-[32px] !w-[32px] md:!h-[42px] md:!w-[42px]"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="wr-char-title min-w-0 flex-1 truncate text-[10.5px] font-extrabold leading-tight text-white/92 md:text-[12px]">
                        {item.title}
                      </span>
                      <span className="flex shrink-0 items-baseline gap-1.5">
                        <span className="wr-label wr-label-accent wr-char-meta text-[7px] md:hidden">
                          {item.done ? 'Tamamlandı' : `${item.tierLabel} hedefi`}
                        </span>
                        <span className="wr-num text-[9px] font-black leading-none text-white/65 md:text-[10px]">
                          {item.done ? 'Tamam' : `${n(item.current)}/${n(item.target)}`}
                        </span>
                      </span>
                    </div>
                    <div className="wr-label wr-label-accent mt-1 hidden text-[8px] md:block">
                      {item.done ? 'Tamamlandı' : `${item.tierLabel} hedefi`}
                    </div>
                    <p className="wr-char-desc mt-0.5 line-clamp-2 text-[8px] font-medium leading-snug text-white/48 md:text-[9.5px]">
                      {item.description}
                    </p>
                    <div className="wr-char-progress mt-1 h-[3px] w-full overflow-hidden rounded-full bg-white/[0.07] md:mt-1.5 md:h-[4px]">
                      <div
                        className="wr-bar-x h-full rounded-full"
                        style={{
                          ...delayStyle(index * 60 + 170),
                          width: `${item.done ? 100 : Math.max(4, item.pct)}%`,
                          background: 'var(--wr-a)',
                        }}
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="flex flex-1 items-center justify-center text-center text-[10px] text-white/35">
              Henüz başarım verisi yok.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function ShareSlide(props: WrappedDeckSlideProps) {
  const { snapshot, scopeLabel, periodLabel, onDownload } = props;
  const topPick = snapshot.topPicks[0];
  const downloadButton = (mobile: boolean) => (
    <button
      type="button"
      onClick={onDownload}
      className={`wr-btn-primary wr-focus ${
        mobile ? 'flex md:hidden' : 'hidden md:flex'
      } min-h-[46px] w-full shrink-0 items-center justify-center gap-2 rounded-[14px] px-4 text-[10px] font-black uppercase tracking-[0.11em] md:min-h-[48px] md:rounded-[13px]`}
    >
      <Download size={15} strokeWidth={2.5} /> Story Olarak İndir
    </button>
  );

  return (
    <div className="wr-rise flex h-full min-h-0 flex-col gap-2.5 md:gap-3">
      <SlideTitle
        mark="08"
        eyebrow="Paylaşım Kartı"
        title="Hikâyeni paylaş"
        subtitle="1080 × 1920 hikâye formatı · PNG"
      />

      <div className="grid min-h-0 flex-1 grid-cols-1 grid-rows-[1fr_auto] gap-2.5 md:grid-cols-12 md:grid-rows-1 md:gap-4">
        <div className="flex min-h-0 items-stretch gap-2.5 md:col-span-5 md:items-center md:justify-center md:gap-0">
          <div className="relative flex min-h-0 flex-1 items-center justify-center md:h-full md:w-full">
            <div className="pointer-events-none absolute left-1/2 top-1/2 hidden h-[84%] w-[196px] -translate-x-[70%] -translate-y-1/2 -rotate-6 rounded-[22px] bg-white/[0.04] md:block" />
            <div className="pointer-events-none absolute left-1/2 top-1/2 hidden h-[84%] w-[196px] -translate-x-[30%] -translate-y-1/2 rotate-6 rounded-[22px] bg-white/[0.025] md:block" />
            <div className="relative flex h-full min-h-0 w-full items-center justify-center">
              <SharePoster snapshot={snapshot} scopeLabel={scopeLabel} periodLabel={periodLabel} />
            </div>
          </div>
        </div>

        <div className="hidden min-h-0 md:col-span-7 md:flex md:flex-col md:justify-between md:gap-3 md:py-1">
          <div className="flex min-h-0 flex-1 flex-col justify-center gap-3">
            <div>
              <div className="wr-label wr-label-accent">Hikâyede seni bekleyenler</div>
              <h3 className="wr-display mt-2 text-[27px]">Tek bakışta {periodLabel.toLocaleLowerCase('tr-TR')} özetin</h3>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div className="wr-panel-2 min-w-0 px-3.5 py-3">
                <div className="wr-label">Zirve yapım</div>
                <div className="mt-1.5 truncate text-[12px] font-black text-white/92">
                  {topPick ? topPick.title : 'Henüz yok'}
                </div>
                <div className="mt-1 truncate text-[8.5px] text-white/40">
                  {topPick && topPick.rating > 0 ? `★ ${topPick.rating.toFixed(1)} · ${topPick.kindLabel}` : 'Puan bekleniyor'}
                </div>
              </div>
              <div className="wr-panel-2 min-w-0 px-3.5 py-3">
                <div className="wr-label">Toplam süre</div>
                <div className="wr-num mt-1.5 truncate text-[16px] font-black leading-none">
                  {formatMinutes(snapshot.totalMinutes)}
                </div>
                <div className="mt-1.5 truncate text-[8.5px] text-white/40">
                  {snapshot.counts.movies} film · {snapshot.counts.episodes} bölüm
                </div>
              </div>
              <div className="wr-panel-2 min-w-0 px-3.5 py-3">
                <div className="wr-label">Ortalama puan</div>
                <div className="wr-num mt-1.5 truncate text-[16px] font-black leading-none">
                  ★ {snapshot.rating.average.toFixed(1)} / 10
                </div>
                <div className="mt-1.5 truncate text-[8.5px] text-white/40">
                  {snapshot.rating.persona.label}
                </div>
              </div>
              <div className="wr-panel-2 min-w-0 px-3.5 py-3">
                <div className="wr-label">Sinema karakterin</div>
                <div className="mt-1.5 truncate text-[12px] font-black text-white/92">
                  {snapshot.persona.icon} {snapshot.persona.title}
                </div>
                <div className="mt-1 truncate text-[8.5px] text-white/40">
                  LVL {snapshot.profile.level} · {n(snapshot.profile.totalXp)} XP
                </div>
              </div>
            </div>
            <div className="wr-panel-2 flex items-center justify-between gap-3 px-3.5 py-2.5">
              <div className="min-w-0">
                <div className="wr-label">Format</div>
                <div className="mt-1 truncate text-[10px] font-bold text-white/80">1080 × 1920 · PNG</div>
              </div>
              <div className="shrink-0 text-right">
                <div className="wr-label">Hazırlayan</div>
                <div className="wr-accent-text mt-1 text-[10px] font-black uppercase tracking-[0.1em]">
                  Sinevia Wrapped
                </div>
              </div>
            </div>
          </div>
          {downloadButton(false)}
        </div>

        {downloadButton(true)}
      </div>
    </div>
  );
}

export const CurrentSlides: Record<string, ComponentType<WrappedDeckSlideProps>> = {
  cover: CoverSlide,
  time: TimeSlide,
  dna: DnaSlide,
  podium: PodiumSlide,
  critic: CriticSlide,
  rewatch: RewatchSlide,
  persona: CharacterSlide,
  share: ShareSlide,
};

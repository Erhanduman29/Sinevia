import { type ComponentType, type ReactNode } from 'react';
import {
  Building2,
  Clapperboard,
  Download,
  Star,
  Users,
} from 'lucide-react';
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

function HeroPoster({ pick }: { pick?: WrappedPick }) {
  if (!pick) {
    return (
      <div className="wr-poster-card flex h-full w-full items-center justify-center">
        <div className="text-center">
          <div className="text-[38px] font-black leading-none tracking-[-0.06em] text-white/20">SV</div>
          <div className="mt-2 text-[7px] font-extrabold uppercase tracking-[0.24em] text-white/35">Nostalji</div>
        </div>
      </div>
    );
  }
  return <PosterCard pick={pick} badge="ZİRVE" featured className="h-full w-full" />;
}

function PastCover(props: WrappedDeckSlideProps) {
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
          <h2 className="wr-display mt-1.5 text-[22px] leading-[1.02] md:mt-2 md:text-[40px] md:leading-[0.94]">Nostalji arşivin</h2>
        </div>
        <div className="hidden shrink-0 text-right md:block">
          <div className="wr-label">Rapor dönemi</div>
          <div className="mt-1.5 text-[11px] font-extrabold uppercase tracking-[0.12em] text-white/60">
            Tarih bağımsız arşiv
          </div>
        </div>
      </div>

      <div className="md:hidden flex min-h-0 flex-1 flex-col justify-center gap-2.5">
        <div className="flex min-h-0 items-stretch gap-2.5">
          <div className="w-[44%] max-w-[180px] shrink-0">
            <div className="wr-cover-poster w-full aspect-[2/3]">
              <HeroPoster pick={snapshot.topPicks[0]} />
            </div>
          </div>

          <div className="flex min-w-0 flex-1 flex-col gap-2">
            <div className="wr-panel-accent flex min-h-0 flex-1 flex-col justify-center px-3.5 py-3">
              <div className="wr-label">Önceden süre</div>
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
            <div className="wr-label wr-label-accent">Nostalji karakterin</div>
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
              label: 'Dönem',
              sub: snapshot.decades[0] ? `${snapshot.decades[0].count} yapım` : 'veri bekleniyor',
              value: snapshot.decades[0]?.decade ?? '—',
            },
            {
              label: 'Dil',
              sub: snapshot.languages[0] ? `${snapshot.languages[0].count} yapım` : 'veri bekleniyor',
              value: snapshot.languages[0]
                ? `${snapshot.languages[0].flag} ${snapshot.languages[0].name.replace(/\s*\([^)]*\)\s*$/, '')}`
                : '—',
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
            <div className="wr-label wr-label-accent">Nostalji karakterin</div>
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
            <div className="wr-label">Önceden süre</div>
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
            {!compact && (
              <span className={`text-[8px] font-bold tabular-nums ${count > 0 ? 'text-white/55' : 'text-transparent'}`}>
                {count}
              </span>
            )}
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
              className={`text-[7.5px] font-extrabold uppercase tracking-[0.04em] ${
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

function PastNumbers(props: WrappedDeckSlideProps) {
  const { snapshot } = props;
  const { counts, rating, habits, totalHours, totalMinutes, totalDaysDecimal } = snapshot;
  const yearCount = snapshot.pastYearDistribution.length;
  const extraNotes = [
    {
      label: 'En yoğun gün',
      value: habits.busiestDay.count > 0 ? `${habits.busiestDay.count} kayıt` : '—',
      sub: habits.busiestDay.count > 0 ? habits.busiestDay.date : 'henüz yok',
    },
    {
      label: 'En uzun seri',
      value: `${habits.maxStreakEver} gün`,
      sub: habits.maxDaily > 0 ? `en yoğun gün ${habits.maxDaily} kayıt` : 'kesintisiz arşiv',
    },
    {
      label: 'En çok izlenen dizi',
      value: snapshot.mostWatchedSeries ? snapshot.mostWatchedSeries.title : '—',
      sub: snapshot.mostWatchedSeries ? `${snapshot.mostWatchedSeries.count} bölüm` : 'dizi kaydı yok',
    },
    {
      label: 'En uzun film',
      value: snapshot.longestMovie ? snapshot.longestMovie.title : '—',
      sub: snapshot.longestMovie ? formatMinutes(snapshot.longestMovie.runtime) : 'film kaydı yok',
    },
  ];

  return (
    <div className="wr-rise flex h-full min-h-0 flex-col gap-2.5 md:gap-3">
      <SlideTitle
        mark="02"
        eyebrow="Nostalji Sayıları"
        title="Nostalji sayıların"
        subtitle="İzleme tarihinden bağımsız, toplu arşiv"
        right={
          <span className="wr-chip px-3 py-1.5 text-[8.5px] font-extrabold uppercase tracking-[0.1em]">
            {yearCount > 0 ? `${yearCount} yıllık arşiv` : 'Toplu arşiv'}
          </span>
        }
      />

      <div className="grid min-h-0 flex-1 grid-cols-1 grid-rows-[auto_1fr] gap-2.5 md:grid-cols-12 md:grid-rows-1 md:gap-3.5">
        <div className="wr-panel-accent flex flex-row items-center justify-between gap-3 px-4 py-3 md:col-span-4 md:flex-col md:items-stretch md:justify-between md:gap-0 md:px-5 md:py-5">
          <div className="min-w-0 flex-1 md:flex-none">
            <div className="wr-label">Arşivde biriken zaman</div>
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
              { label: 'Puanlanan', value: n(rating.ratedCount) },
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
              <SectionLabel>Arşiv notları</SectionLabel>
              <span className="wr-label">Öne çıkanlar</span>
            </div>
            <div className="mt-2.5 grid min-h-0 flex-1 grid-cols-2 gap-x-4 gap-y-2">
              {extraNotes.map((item) => (
                <div key={item.label} className="flex min-w-0 flex-col justify-center">
                  <div className="wr-label truncate">{item.label}</div>
                  <div className="mt-1 truncate text-[11.5px] font-black leading-none text-white/92" title={item.value}>
                    {item.value}
                  </div>
                  <div className="mt-0.5 truncate text-[8px] font-medium text-white/38">{item.sub}</div>
                </div>
              ))}
            </div>
          </div>
          <div className="wr-panel flex min-h-0 flex-col p-4">
            <div className="flex items-center justify-between gap-2">
              <SectionLabel>Puan özeti</SectionLabel>
              <span className="wr-label">{rating.ratedCount} kayıt</span>
            </div>
            <div className="mt-2.5 grid min-h-0 flex-1 grid-cols-2 gap-x-4 gap-y-2">
              {[
                { label: 'Ortalama', value: rating.average.toFixed(1), sub: rating.persona.label },
                {
                  label: 'Film ort.',
                  value: rating.ratedCount > 0 ? rating.movieAverage.toFixed(1) : '—',
                  sub: 'film puanları',
                },
                {
                  label: 'Dizi ort.',
                  value: rating.ratedCount > 0 ? rating.seriesAverage.toFixed(1) : '—',
                  sub: 'dizi puanları',
                },
                {
                  label: 'En yüksek',
                  value: snapshot.topPicks[0] ? snapshot.topPicks[0].rating.toFixed(1) : '—',
                  sub: snapshot.topPicks[0] ? snapshot.topPicks[0].title : 'puan bekleniyor',
                },
              ].map((item) => (
                <div key={item.label} className="flex min-w-0 flex-col justify-center">
                  <div className="wr-label truncate">{item.label}</div>
                  <div className="wr-num mt-1 truncate text-[16px] font-black leading-none">{item.value}</div>
                  <div className="mt-0.5 truncate text-[8px] font-medium text-white/38">{item.sub}</div>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="grid min-h-0 grid-cols-2 gap-2.5 md:hidden">
          <div className="wr-panel flex min-h-0 flex-col p-3">
            <SectionLabel>Günün saatleri</SectionLabel>
            <div className="mt-2 flex min-h-0 flex-1 flex-col">
              <DaypartPanel snapshot={snapshot} compact />
            </div>
          </div>
          <div className="wr-panel flex min-h-0 flex-col p-3">
            <SectionLabel>Haftanın günleri</SectionLabel>
            <WeekdayPanel snapshot={snapshot} compact />
          </div>
        </div>

        <div className="wr-mobile-tall min-h-0 grid-cols-2 gap-2 md:hidden">
          {extraNotes.map((item) => (
            <div key={item.label} className="wr-panel-2 flex min-w-0 items-center justify-between gap-2 px-3 py-2">
              <div className="min-w-0">
                <div className="wr-label truncate">{item.label}</div>
                <div className="mt-0.5 truncate text-[8px] font-medium text-white/38">{item.sub}</div>
              </div>
              <div className="wr-num shrink-0 max-w-[48%] truncate text-[11px] font-black leading-none">{item.value}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function PastDna(props: WrappedDeckSlideProps) {
  const { snapshot } = props;
  const decades = snapshot.decades.slice(0, 4);
  const languages = snapshot.languages.slice(0, 4);
  const maxDecade = Math.max(...decades.map((item) => item.count), 1);
  return (
    <div className="wr-rise flex h-full min-h-0 flex-col gap-2.5 md:gap-3">
      <SlideTitle
        mark="03"
        eyebrow="Nostalji DNA'sı"
        title="Zevkinin izleri"
        subtitle="Arşivde öne çıkan türler, isimler, dönemler ve diller"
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

function PastPicks(props: WrappedDeckSlideProps) {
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
        eyebrow="En İyi Puanlananlar"
        title="Zirvedeki yapımların"
        subtitle={picks.length > 0 ? 'Nostalji arşivinin en yüksek puanlıları' : undefined}
        right={
          picks.length > 0 ? (
            <span className="wr-chip px-3 py-1.5 text-[8.5px] font-extrabold uppercase tracking-[0.1em]">
              {picks.length} yapım · ilk 5
            </span>
          ) : undefined
        }
      />

      {picks.length === 0 ? (
        <EmptyPanel text="Önceden izlenenler arasında henüz puanlanmış bir yapım yok." />
      ) : (
        <div className="min-h-0 flex-1">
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
              <div className="wr-panel mx-auto flex w-full items-center gap-2.5 px-3 py-2">
                <div className="h-[51px] w-[34px] shrink-0 overflow-hidden rounded-[7px]">
                  <Poster title={mobilePicks[2].title} posterUrl={mobilePicks[2].posterUrl} className="h-full w-full" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="wr-label">3. sıra</div>
                  <div className="mt-0.5 truncate text-[11px] font-bold text-white/88">{mobilePicks[2].title}</div>
                </div>
                {mobilePicks[2].rating > 0 && (
                  <span className="flex shrink-0 items-center gap-0.5 text-[11px] font-black tabular-nums text-white/80">
                    <Star size={9} className="wr-star" />
                    {mobilePicks[2].rating.toFixed(1)}
                  </span>
                )}
              </div>
            )}
            {(picks[3] || picks[4] || snapshot.worstPick) && (
              <div className="wr-mobile-tall w-full grid-cols-2 gap-2">
                {picks.slice(3, 5).map((pick, idx) => (
                  <div key={pick.key || idx} className="wr-panel-2 flex min-w-0 items-center gap-2 px-2.5 py-2">
                    <div className="min-w-0 flex-1">
                      <div className="wr-label">{idx + 4}. sıra</div>
                      <div className="mt-0.5 truncate text-[10px] font-bold text-white/88">{pick.title}</div>
                    </div>
                    {pick.rating > 0 && (
                      <span className="flex shrink-0 items-center gap-0.5 text-[9px] font-black tabular-nums text-white/75">
                        <Star size={8} className="wr-star" />
                        {pick.rating.toFixed(1)}
                      </span>
                    )}
                  </div>
                ))}
                {snapshot.worstPick && (
                  <div className="wr-panel-2 col-span-2 flex min-w-0 items-center justify-between gap-3 px-2.5 py-2">
                    <div className="min-w-0 flex-1">
                      <div className="wr-label">En düşük puan</div>
                      <div className="mt-0.5 truncate text-[10px] font-bold text-white/88">{snapshot.worstPick.title}</div>
                    </div>
                    <span className="shrink-0 text-[11px] font-black tabular-nums text-white/60">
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

function PastCritic(props: WrappedDeckSlideProps) {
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
        eyebrow="Puan & Damga"
        title="Puan damgan"
        subtitle="Nostalji arşivindeki puan alışkanlığın"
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

function PastShare(props: WrappedDeckSlideProps) {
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
        mark="06"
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
              <h3 className="wr-display mt-2 text-[27px]">Tek bakışta nostalji özetin</h3>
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
                <div className="wr-label">Nostalji karakterin</div>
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

export const PastSlides: Record<string, ComponentType<WrappedDeckSlideProps>> = {
  cover: PastCover,
  nostalgia: PastNumbers,
  'past-dna': PastDna,
  'past-picks': PastPicks,
  'past-critic': PastCritic,
  share: PastShare,
};

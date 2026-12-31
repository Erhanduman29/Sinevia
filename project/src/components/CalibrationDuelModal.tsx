import { useEffect, useMemo, useRef, useState } from 'react';
import { useDialogA11y } from '../hooks/useDialogA11y';
import {
  ArrowLeft,
  ArrowRight,
  Crown,
  Dices,
  Film,
  Gauge,
  Scale,
  SkipForward,
  Star,
  Swords,
  Tv,
  X,
} from 'lucide-react';
import { useActions, useLibrary, useSettings } from '../context/slices';
import { calculateEloDelta, calculateEloTie, DuelCandidate, DuelPair, duelPairKey, movieToDuelCandidate, pickDuelCandidatePair, seriesToDuelCandidate } from '../lib/calibrationEngine';
import { handleImgFallback } from '../lib/selectors';
import { ratingBgClass } from '../lib/utils';
import { isTypingTarget } from '../lib/shortcuts';
import { useShortcuts } from '../hooks/useShortcuts';

/**
 * KÖR KALİBRASYON DÜELLO MODALI (Zevk Puan Düellosuu — Mod 2)
 *
 * Medya türü (film/dizi) seçilir, ardından tür filtresi/rastgele mod ayarlanır.
 * pickDuelCandidatePair() ile sıradaki eşleşme seçilir; kullanıcı ← / → ile
 * (veya afiş kartlarına dokunarak) kazananı seçer, ↓/Boşluk ile atlar. resolveDuel()
 * reducer'ı Elo güncellemesini (calibratedScore, duelCount/duelWins) halleder.
 * Tur sayısı settings.duelRounds'tan gelir (10/15/20/30/50, varsayılan 10);
 * tamamlanınca modal kapanır ve toast yayınlanır.
 *
 * Tasarım: masaüstünde sinematik VS ekranı (büyük afişler, tıklanabilir kart),
 * mobilde kompakt tek-satır meta. Tur ilerlemesi modalın en üstünde ince bar
 * olarak taşınır.
 *
 * Klavye: useShortcuts "close" (ESC) eylemini taşır; ok/boşluk tuşları
 * modalın kendi keydown dinleyicisinde yakalanır (metin girişi odaktayken
 * etkisizdir).
 *
 * Renkler sabit DEĞİL — var() fallback zincirleri (tema motoru uyumlu).
 */

const RED = 'var(--red, var(--color-1, #e8384f))';
const SURFACE = 'var(--bg-surface, #10121a)';
const TEXT = 'var(--text-main, #f4f4f2)';
const MUTED = 'var(--muted, #9aa0ab)';
const LINE = 'var(--line, rgba(244, 244, 242, 0.14))';
const ON_RED = 'var(--on-color-1, #0a0a0e)';
const GLASS = 'var(--glass, rgba(255, 255, 255, 0.05))';
/** Nötr cam ikinci ton (karşılaştırma çubuğunda B tarafı). */
const GLASS_TEXT = `color-mix(in srgb, ${TEXT} 35%, transparent)`;
/** Afiş üzerinde okunurluk perdesi (siyah → saydam dikey degrade). */
const POSTER_SCRIM =
  'linear-gradient(to top, rgba(8, 8, 12, 0.96) 0%, rgba(8, 8, 12, 0.55) 32%, rgba(8, 8, 12, 0.08) 62%, transparent 100%)';

/** Tur uzunluğu: varsayılan 10 düello (settings'ten override olur). */
const DEFAULT_ROUNDS = 10;
/** Tur sonu (delta animasyonu) ekranının gösterim süresi. */
const REVEAL_MS = 1400;

/** İşaretli delta metni: +0.10 / −0.10 / ±0.00. */
function formatDelta(d: number): string {
  if (d > 0) return `+${d.toFixed(2)}`;
  if (d < 0) return `−${Math.abs(d).toFixed(2)}`;
  return `±0.00`;
}

export type MediaType = 'movie' | 'series';

interface MediaTypeCardProps {
  type: MediaType;
  count: number;
  selected: boolean;
  onSelect: (type: MediaType) => void;
}

interface RevealSide {
  id: string;
  title: string;
  posterUrl: string | null;
  oldScore: number;
  newScore: number;
  mediaType?: MediaType;
}

interface RevealState {
  side: 'a' | 'b' | 'tie';
  delta: number;
  /** Beraberlikte ikinci filmin kazancı. */
  tieDeltaB?: number;
  winner: RevealSide;
  loser: RevealSide;
}

interface CalibrationDuelModalProps {
  onClose: () => void;
}

/**
 * VS kartı — sinematik afiş paneli.
 * Tüm kart kazanan seçimine tıklanabilir (hover'da afiş hafif büyür,
 * kenarlık aksan rengine döner); alt şeritte kalibre puan + düello sayısı.
 */
function DuelSide({
  candidate,
  side,
  disabled,
  onPick,
}: {
  candidate: DuelCandidate;
  side: 'a' | 'b';
  disabled: boolean;
  onPick: () => void;
}) {
  const calibrated = candidate.calibratedScore ?? candidate.rating;
  return (
    <button
      type="button"
      onClick={onPick}
      disabled={disabled}
      title={`Kazanan: ${candidate.title} (${side === 'a' ? '←' : '→'})`}
      style={{ background: GLASS, borderColor: LINE }}
      className="group relative w-full min-w-0 max-w-[min(300px,28svh)] sm:max-w-[min(320px,28svh)] lg:max-w-[min(340px,30svh)] mx-auto rounded-2xl overflow-hidden border text-left transition-all duration-200 hover:border-[color:var(--red,#e8384f)] hover:-translate-y-1 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-60 disabled:hover:translate-y-0"
    >
      {/* AFİŞ */}
      <div
        style={{ background: SURFACE }}
        className="relative w-full aspect-[2/3] overflow-hidden"
      >
        {candidate.posterUrl ? (
          <img
            decoding="async"
            src={candidate.posterUrl}
            alt={candidate.title}
            onError={handleImgFallback}
            className="absolute inset-0 w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.05]"
          />
        ) : (
          <div
            style={{ color: MUTED }}
            className="absolute inset-0 grid place-items-center"
          >
            {candidate.mediaType === 'series' ? (
              <Tv size={34} strokeWidth={1.5} />
            ) : (
              <Film size={34} strokeWidth={1.5} />
            )}
          </div>
        )}

        {/* Okunurluk perdesi */}
        <div className="absolute inset-0" style={{ background: POSTER_SCRIM }} />

        {/* Puan rozeti — afişin sol üstünde (Geçmiş'teki ratingBgClass paleti) */}
        <span
          className={`absolute top-2.5 left-2.5 sm:top-3 sm:left-3 text-[11px] sm:text-sm font-black px-2 py-1 rounded-lg flex items-center gap-1 tabular-nums shadow-lg ${ratingBgClass(candidate.rating ?? 0)}`}
        >
          <Star size={11} fill="currentColor" /> {candidate.rating ?? '—'}
        </span>

        {/* Kazanan yön ipucu — afişin sağ üstünde (sadece hover) */}
        <span
          style={{ background: 'rgba(8, 8, 12, 0.72)', color: TEXT, borderColor: LINE }}
          className="hidden sm:flex absolute top-3 right-3 items-center gap-1 text-[10px] font-black px-2 py-1 rounded-lg border opacity-0 group-hover:opacity-100 transition-opacity duration-200"
        >
          {side === 'a' ? <ArrowLeft size={11} /> : <ArrowRight size={11} />}
          Kazandı
        </span>

        {/* Başlık — perde üzerinde */}
        <div className="absolute bottom-0 inset-x-0 p-2.5 sm:p-3.5">
          <div
            style={{ color: TEXT }}
            className="text-[13px] sm:text-lg lg:text-xl font-black leading-tight line-clamp-2 drop-shadow"
          >
            {candidate.title}
          </div>
          <div
            style={{ color: 'color-mix(in srgb, var(--text-main, #f4f4f2) 60%, transparent)' }}
            className="text-[10px] sm:text-xs font-bold mt-0.5 tabular-nums"
          >
            {candidate.year || '—'}
          </div>
        </div>
      </div>

      {/* META ŞERİDİ */}
      <div
        style={{ borderColor: LINE }}
        className="flex items-center justify-between gap-2 px-2.5 sm:px-3.5 py-2 sm:py-2.5 border-t"
      >
        <span style={{ color: MUTED }} className="text-[10px] sm:text-[11px] font-bold">
          Kalibre{' '}
          <span style={{ color: TEXT }} className="font-black tabular-nums">
            {calibrated != null ? calibrated.toFixed(2) : '—'}
          </span>
        </span>
        <span
          style={{ color: MUTED }}
          className="text-[9.5px] sm:text-[10px] font-bold tabular-nums flex items-center gap-1"
          title="Bu media girdiği düello sayısı"
        >
          <Swords size={10} /> {candidate.duelCount || 0} düello
        </span>
      </div>
    </button>
  );
}

/** Medya türü seçimi kartı (Film / Dizi). */
function MediaTypeCard({ type, count, selected, onSelect }: MediaTypeCardProps) {
  return (
    <button
      type="button"
      onClick={() => onSelect(type)}
      style={{
        background: selected
          ? `color-mix(in srgb, ${RED} 14%, transparent)`
          : GLASS,
        borderColor: selected
          ? `color-mix(in srgb, ${RED} 45%, transparent)`
          : LINE,
        color: selected ? RED : TEXT,
      }}
      className="w-full flex flex-col items-center gap-2.5 px-3.5 sm:px-5 py-4 sm:py-5 rounded-2xl border transition-all hover:border-[color:var(--red,#e8384f)]"
    >
      <div
        style={{
          background: selected ? RED : 'rgba(255,255,255,0.06)',
          color: selected ? ON_RED : TEXT,
        }}
        className="w-14 sm:w-16 h-14 sm:h-16 rounded-2xl flex items-center justify-center shrink-0 transition-all"
      >
        {type === 'movie' ? <Film size={24} strokeWidth={2} /> : <Tv size={24} strokeWidth={2} />}
      </div>
      <span
        style={{ color: TEXT }}
        className="text-sm sm:text-base font-black uppercase tracking-wider"
      >
        {type === 'movie' ? 'Film' : 'Dizi'}
      </span>
      <span
        style={{ color: MUTED }}
        className="text-[10px] sm:text-xs font-bold"
      >
        {count} uygun aday
      </span>
    </button>
  );
}

/** VS amblemi: ince çizgiler + merkez rozet. */
function VsEmblem({ label }: { label: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 px-1 py-2">
      <div style={{ background: LINE }} className="hidden sm:block w-px flex-1 min-h-6" />
      <div
        style={{ background: RED, color: ON_RED, boxShadow: '0 8px 28px rgba(232, 56, 79, 0.35)' }}
        className="w-11 h-11 sm:w-14 sm:h-14 rounded-full flex items-center justify-center font-black text-sm sm:text-lg tracking-tight shrink-0"
      >
        VS
      </div>
      <div style={{ background: LINE }} className="hidden sm:block w-px flex-1 min-h-6" />
      <span
        style={{ color: MUTED }}
        className="text-[9px] sm:text-[9px] font-black uppercase tracking-widest text-center leading-tight max-w-[74px] sm:max-w-[86px]"
      >
        {label}
      </span>
    </div>
  );
}

/** Klavye ipucu tuşu (masaüstü). */
function KeyCap({ children }: { children: React.ReactNode }) {
  return (
    <kbd
      style={{ borderColor: LINE, color: TEXT, background: GLASS }}
      className="px-1.5 py-0.5 rounded-md border text-[10px] font-black"
    >
      {children}
    </kbd>
  );
}

export default function CalibrationDuelModal({ onClose }: CalibrationDuelModalProps) {
  const dialogRef = useDialogA11y<HTMLDivElement>(onClose);
  const { movies, series, duelSeenPairs } = useLibrary();
  const { resolveDuel, resolveDuelTie, skipDuel, showToast } = useActions();
  const { duelRounds: settingsRounds } = useSettings();

  // Ref'ler: reveal effect'in onClose/round/totalRounds dependency'sinden kurtulmak için.
  // `onClose` parent render'ında yeni referans alıyor (useVisibleNow regresyonu).
  const onCloseRef = useRef(onClose);
  useEffect(() => { onCloseRef.current = onClose; }, [onClose]);

  const [round, setRound] = useState(0);
  const totalRounds = Math.max(10, Math.min(50, settingsRounds || DEFAULT_ROUNDS));
  const totalRoundsRef = useRef(totalRounds);
  useEffect(() => { totalRoundsRef.current = totalRounds; }, [totalRounds]);

  /** Ekran adımı: 'media' → 'setup' → 'duel'. */
  const [step, setStep] = useState<'media' | 'setup' | 'duel'>('media');
  /** Seçilen medya türü: 'movie' | 'series'. */
  const [mediaType, setMediaType] = useState<MediaType>('movie');
  /** Kullanıcının atlattığı çiftler (kalıcı, skipDuel üzerinden). */
  const [excludedPairKeys, setExcludedPairKeys] = useState<Set<string>>(new Set());
  const [reveal, setReveal] = useState<RevealState | null>(null);
  /** Seçilen türler (boş = tüm türler). */
  const [selectedGenres, setSelectedGenres] = useState<string[]>([]);
  /** Rastgele mod: eşit puan bandında rastgele ikili seçer. */
  const [randomMode, setRandomMode] = useState(false);

  /** Seçilen mediaType'e göre DuelCandidate havuzu. */
  const pool = useMemo(() => {
    if (mediaType === 'movie') {
      return movies
        .filter((m) => m.watched && typeof m.rating === 'number' && !m.abandoned)
        .map(movieToDuelCandidate);
    }
    return series
      .filter((s) => !s.abandoned)
      .map(seriesToDuelCandidate)
      .filter((c): c is DuelCandidate => c !== null);
  }, [movies, series, mediaType]);

  /** Film ve dizi aday sayıları (media seçim ekranında gösterilir). */
  const movieCandidateCount = movies.filter(
    (m) => m.watched && typeof m.rating === 'number' && !m.abandoned
  ).length;
  const seriesCandidateCount = series.filter(
    (s) => !s.abandoned && seriesToDuelCandidate(s) !== null
  ).length;

  /** Havuzun türleri. */
  const allGenres = useMemo(() => {
    const set = new Set<string>();
    pool.forEach((c) => (c.genres || []).forEach((g) => set.add(g)));
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'tr'));
  }, [pool]);

  const toggleGenre = (g: string) =>
    setSelectedGenres((prev) => (prev.includes(g) ? prev.filter((x) => x !== g) : [...prev, g]));

  /** Mevcut çift — seenPairs + mediaType guard ile filtrelenmiş. */
  const pair = useMemo<DuelPair | null>(() => {
    const seen = new Set<string>();
    // Kalıcı çift veritabanı (duelSeenPairs) + bu oturumda atlananlar.
    (duelSeenPairs || []).forEach((k) => seen.add(k));
    excludedPairKeys.forEach((k) => seen.add(k));
    return pickDuelCandidatePair(pool, undefined, {
      genres: selectedGenres.length > 0 ? selectedGenres : undefined,
      random: randomMode,
      seenPairs: seen,
    });
  }, [pool, duelSeenPairs, excludedPairKeys, selectedGenres, randomMode]);

  // ESC — useShortcuts'ın "close" eylemi (modal açıkken de tetiklenir).
  useShortcuts({ close: () => onCloseRef.current() });

  const pickWinner = (side: 'a' | 'b') => {
    if (!pair || reveal) return;
    import('../lib/sound').then(({ playDuelSelectSound }) => playDuelSelectSound());
    const winner = side === 'a' ? pair.a : pair.b;
    const loser = side === 'a' ? pair.b : pair.a;
    const wOld = winner.calibratedScore ?? winner.rating ?? 5;
    const lOld = loser.calibratedScore ?? loser.rating ?? 5;
    // Sonucu reducer öncesi yerel olarak hesapla — calculateEloDelta saf ve
    // reducer'la aynı girdileri kullandığı için değerler birebir örtüşür.
    const { winnerNew, loserNew, delta } = calculateEloDelta(wOld, lOld);
    setReveal({
      side,
      delta,
      winner: {
        id: winner.id,
        title: winner.title,
        posterUrl: winner.posterUrl || null,
        oldScore: wOld,
        newScore: winnerNew,
        mediaType: winner.mediaType,
      },
      loser: {
        id: loser.id,
        title: loser.title,
        posterUrl: loser.posterUrl || null,
        oldScore: lOld,
        newScore: loserNew,
        mediaType: loser.mediaType,
      },
    });
    // Reducer: Elo + duelCount/duelWins + duelSeenPairs kaydı.
    resolveDuel(winner.id, loser.id, mediaType);
  };

  const skipPair = () => {
    if (!pair || reveal) return;
    import('../lib/sound').then(({ playDuelSelectSound }) => playDuelSelectSound());
    // Çifti kalıcı olarak engelle (skor/duelCount/tur değiştirmez).
    skipDuel(pair.a.id, pair.b.id, mediaType);
    setExcludedPairKeys((prev) => {
      const next = new Set(prev);
      next.add(duelPairKey(mediaType, pair.a.id, pair.b.id));
      return next;
    });
  };

  /** Beraberlik: iki film de kazanan gibi Elo kazancı alır. */
  const pickTie = () => {
    if (!pair || reveal) return;
    import('../lib/sound').then(({ playDuelSelectSound }) => playDuelSelectSound());
    const aOld = pair.a.calibratedScore ?? pair.a.rating ?? 5;
    const bOld = pair.b.calibratedScore ?? pair.b.rating ?? 5;
    const { aNew, bNew, deltaA, deltaB } = calculateEloTie(aOld, bOld);
    setReveal({
      side: 'tie',
      delta: deltaA,
      tieDeltaB: deltaB,
      winner: {
        id: pair.a.id,
        title: pair.a.title,
        posterUrl: pair.a.posterUrl || null,
        oldScore: aOld,
        newScore: aNew,
        mediaType: pair.a.mediaType,
      },
      loser: {
        id: pair.b.id,
        title: pair.b.title,
        posterUrl: pair.b.posterUrl || null,
        oldScore: bOld,
        newScore: bNew,
        mediaType: pair.b.mediaType,
      },
    });
    resolveDuelTie(pair.a.id, pair.b.id, mediaType);
  };

  // Tur akışı: sonuç ekranı REVEAL_MS → sonraki tur; son turda kapanış + toast.
  useEffect(() => {
    if (!reveal) return;
    const t = window.setTimeout(() => {
      setReveal(null);
      const next = round + 1;
      if (next >= totalRoundsRef.current) {
        showToast(`⚖️ ${totalRoundsRef.current} düello tamamlandı — puanlar kalibre edildi`, 'success');
        onCloseRef.current();
      } else {
        setRound(next);
      }
    }, REVEAL_MS);
    return () => window.clearTimeout(t);
  }, [reveal, round, showToast]);

  // Klavye işleyicileri güncel state'i (reveal/pair) görmeli; listener'ı her
  // render'da yeniden kurmamak için ref üzerinden çağrılır.
  const pickWinnerRef = useRef(pickWinner);
  const skipPairRef = useRef(skipPair);
  useEffect(() => {
    pickWinnerRef.current = pickWinner;
    skipPairRef.current = skipPair;
  });

  // Klavye: ← Sol kazanan, → Sağ kazanan, ↓ / Boşluk atla.
  // (useShortcuts yalnızca tanımlı eylemleri yürütür; ok/boşluk eylem
  //  listesinde olmadığından modal kendi dinleyicisini kurar — core'a dokunmadan.)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (step !== 'duel') return;
      if (e.defaultPrevented || e.repeat) return;
      if (isTypingTarget(e.target)) return;
      // Odaklı butonda Boşluk doğal tıklamayı tetikler — çift aksiyonu engelle.
      const onButton = (e.target as HTMLElement | null)?.tagName === 'BUTTON';
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        pickWinnerRef.current('a');
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        pickWinnerRef.current('b');
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        skipPairRef.current();
      } else if (e.key === ' ') {
        if (onButton) return;
        e.preventDefault();
        skipPairRef.current();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [step]);

  const aRating = typeof pair?.a.rating === 'number' ? pair.a.rating : 0;
  const bRating = typeof pair?.b.rating === 'number' ? pair.b.rating : 0;
  const ratingTotal = Math.max(aRating + bRating, 0.001);
  const aPct = (aRating / ratingTotal) * 100;

  return (
    <div
      className="fixed inset-0 z-[95] flex items-center justify-center p-2 sm:p-6 bg-black/80 backdrop-blur-md animate-fade-in"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label="Puan Düellosu"
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        style={{ background: SURFACE, borderColor: LINE, color: TEXT }}
        className="relative w-full max-w-xl sm:max-w-4xl lg:max-w-5xl border rounded-2xl sm:rounded-[1.75rem] overflow-hidden shadow-[0_30px_90px_rgba(0,0,0,0.9)] flex flex-col max-h-[96dvh] sm:max-h-[94dvh] animate-fade-in-up"
      >
        {/* TUR İLERLEMESİ — en üstte ince bar */}
        <div style={{ background: LINE }} className="absolute top-0 inset-x-0 h-[3px] z-20">
          <div
            className="h-full rounded-full transition-all duration-500"
            style={{
              width: `${step === 'duel' ? ((round + (reveal ? 1 : 0)) / totalRounds) * 100 : 0}%`,
              background: RED,
            }}
          />
        </div>

        {/* ÜST BAŞLIK */}
        <div
          style={{ borderColor: LINE }}
          className="relative z-10 flex items-center justify-between gap-3 px-3.5 pt-3 pb-2.5 sm:px-7 sm:pt-4 sm:pb-3.5 border-b shrink-0"
        >
          <div className="min-w-0">
            <div
              style={{ color: RED }}
              className="inline-flex items-center gap-1.5 text-[9px] sm:text-[10px] font-black uppercase tracking-widest mb-0.5"
            >
              <Swords size={12} /> Puan Düellosu
            </div>
            <h2
              style={{ color: TEXT }}
              className="text-base sm:text-2xl font-black uppercase tracking-tight truncate leading-none"
            >
              {step === 'media'
                ? 'Düello Modu'
                : step === 'setup'
                  ? 'Düello Filtresi'
                  : 'Puan Düellosuna Başla'}
            </h2>
          </div>

          <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
            {step === 'duel' && (
              <span
                style={{ color: MUTED }}
                className="text-[10px] sm:text-xs font-black tabular-nums uppercase tracking-wider"
              >
                {Math.min(round + 1, totalRounds)} / {totalRounds}
              </span>
            )}
            <button
              onClick={onClose}
              title="Kapat"
              style={{ background: GLASS, borderColor: LINE, color: MUTED }}
              className="sv-tap w-9 h-9 sm:w-9 sm:h-9 rounded-full border flex items-center justify-center transition-all hover:opacity-75"
            >
              <X size={17} />
            </button>
          </div>
        </div>

        {/* İÇERİK */}
        <div className="relative z-10 flex-1 min-h-0 overflow-y-auto p-2.5 sm:p-5 custom-scrollbar">
          {reveal ? (
            /* ---------- TUR SONU: animasyonlu ±delta ---------- */
            <div className="animate-fade-in-up space-y-4 py-2 sm:py-4">
              <div className="text-center">
                <div
                  style={{ color: RED }}
                  className="text-[10px] sm:text-xs font-black uppercase tracking-[0.25em] flex items-center justify-center gap-1.5"
                >
                  <Crown size={13} /> Tur Sonucu
                </div>
                <div
                  style={{ color: TEXT }}
                  className="text-4xl sm:text-6xl font-black tabular-nums tracking-tight mt-1.5"
                >
                  {reveal.side === 'tie'
                    ? `${formatDelta(reveal.delta)} · ${formatDelta(reveal.tieDeltaB ?? reveal.delta)}`
                    : `±${reveal.delta.toFixed(2)}`}
                </div>
                <div style={{ color: MUTED }} className="text-[11px] sm:text-xs font-bold mt-1">
                  {reveal.side === 'tie' ? 'Berabere — iki yapım da kazandı' : 'Elo güncellemesi uygulandı'}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5 sm:gap-4 max-w-2xl mx-auto">
                {[reveal.winner, reveal.loser].map((item, idx) => {
                  const won = reveal.side === 'tie' ? true : idx === 0;
                  const itemDelta =
                    reveal.side === 'tie'
                      ? idx === 0
                        ? reveal.delta
                        : reveal.tieDeltaB ?? reveal.delta
                      : reveal.delta;
                  return (
                    <div
                      key={`${item.id}-${won ? 'w' : 'l'}`}
                      style={{
                        background: won
                          ? `color-mix(in srgb, ${RED} 12%, transparent)`
                          : GLASS,
                        borderColor: won
                          ? `color-mix(in srgb, ${RED} 45%, transparent)`
                          : LINE,
                      }}
                      className="border rounded-2xl p-2.5 sm:p-4 flex items-center gap-2.5 sm:gap-3.5 animate-fade-in-up min-w-0"
                    >
                      {/* Küçük afiş */}
                      <div
                        style={{ background: SURFACE, borderColor: LINE }}
                        className="w-11 sm:w-16 aspect-[2/3] rounded-lg overflow-hidden border shrink-0"
                      >
                        {item.posterUrl ? (
                          <img
                            src={item.posterUrl}
                            alt={item.title}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div
                            style={{ color: MUTED }}
                            className="w-full h-full grid place-items-center"
                          >
                            {item.mediaType === 'series' ? (
                              <Tv size={16} />
                            ) : (
                              <Film size={16} />
                            )}
                          </div>
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center justify-between gap-1.5 mb-1">
                          <span
                            style={{ color: won ? RED : MUTED }}
                            className="text-[9px] sm:text-[10px] font-black uppercase tracking-widest flex items-center gap-1"
                          >
                            {won ? (
                              <>
                                <Crown size={11} /> Kazanan
                              </>
                            ) : (
                              'Kaybeden'
                            )}
                          </span>
                          <span
                            style={{ color: won ? RED : MUTED }}
                            className="text-xs sm:text-sm font-black tabular-nums"
                          >
                            {formatDelta(won ? itemDelta : -itemDelta)}
                          </span>
                        </div>
                        <div
                          style={{ color: TEXT }}
                          className="text-[11px] sm:text-sm font-black truncate"
                          title={item.title}
                        >
                          {item.title}
                        </div>
                        <div
                          style={{ color: MUTED }}
                          className="text-[10px] sm:text-[11px] font-bold tabular-nums mt-0.5"
                        >
                          {item.oldScore.toFixed(2)} → {item.newScore.toFixed(2)}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : step === 'media' ? (
            /* ---------- 1. ADIM: MEDYA TÜRÜ SEÇİMİ ---------- */
            <div className="space-y-5 sm:space-y-6 max-w-lg mx-auto animate-fade-in-up">
              <div className="text-center">
                <div
                  style={{ color: RED }}
                  className="text-[10px] sm:text-xs font-black uppercase tracking-[0.25em] flex items-center justify-center gap-1.5"
                >
                  <Swords size={13} /> Medya Türü
                </div>
                <h2
                  style={{ color: TEXT }}
                  className="text-base sm:text-2xl font-black uppercase tracking-tight truncate leading-none mb-2"
                >
                  Hangi türde düello yapmak istersin?
                </h2>
                <p
                  style={{ color: MUTED }}
                  className="text-[11px] sm:text-sm leading-relaxed"
                >
                  Filmler filmlerle, diziler dizilerle eşleşir. Bir film ile bir
                  dizi asla karşılaşmaz.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <MediaTypeCard
                  type="movie"
                  count={movieCandidateCount}
                  selected={mediaType === 'movie'}
                  onSelect={setMediaType}
                />
                <MediaTypeCard
                  type="series"
                  count={seriesCandidateCount}
                  selected={mediaType === 'series'}
                  onSelect={setMediaType}
                />
              </div>

              <div className="flex flex-col sm:flex-row gap-3 sm:gap-4">
                <button
                  type="button"
                  onClick={onClose}
                  style={{ background: GLASS, borderColor: LINE, color: MUTED }}
                  className="flex-1 sm:flex-1 py-3 sm:py-3.5 rounded-xl border font-black text-[11px] sm:text-sm uppercase tracking-wider transition-all hover:opacity-80 active:scale-[0.98]"
                >
                  İptal
                </button>
                <button
                  type="button"
                  onClick={() => setStep('setup')}
                  disabled={movieCandidateCount === 0 && seriesCandidateCount === 0}
                  style={{ background: RED, color: ON_RED, borderColor: RED }}
                  className="flex-1 sm:flex-1 py-3 sm:py-3.5 min-h-12 rounded-xl border font-black text-sm uppercase tracking-wider flex items-center justify-center gap-2 transition-all active:scale-[0.98] disabled:opacity-50"
                >
                  <Swords size={16} /> Devam
                </button>
              </div>

              <p style={{ color: MUTED }} className="text-[10px] text-center leading-relaxed">
                Filmler ve diziler ayrı havuzlardan eşleştirilir. Film ile dizi
                asla karşılaşmaz.
              </p>
            </div>
          ) : step === 'setup' ? (
            /* ---------- AÇILIŞ: FİLTRE PENCERESİ ---------- */
            <div className="space-y-4 sm:space-y-5 max-w-lg mx-auto animate-fade-in-up">
              <div className="text-center">
                <div
                  style={{ color: RED }}
                  className="text-[10px] sm:text-xs font-black uppercase tracking-[0.25em] flex items-center justify-center gap-1.5"
                >
                  <Swords size={13} /> Düello Filtresi
                </div>
                <p
                  style={{ color: MUTED }}
                  className="text-[11px] sm:text-sm mt-1.5 leading-relaxed"
                >
                  Düellolara hangi yapımlarla gireceğini seç. Eşleşmeler yalnızca aynı
                  puanlı (veya <strong style={{ color: TEXT }}>±0.5</strong> puan
                  aralığındaki) yapımlar arasından yapılır.
                </p>
              </div>

              {/* RASTGELE MOD */}
              <button
                type="button"
                onClick={() => setRandomMode((v) => !v)}
                style={{
                  background: randomMode
                    ? `color-mix(in srgb, ${RED} 14%, transparent)`
                    : GLASS,
                  borderColor: randomMode
                    ? `color-mix(in srgb, ${RED} 45%, transparent)`
                    : LINE,
                  color: randomMode ? RED : MUTED,
                }}
                className="w-full flex items-center justify-between gap-3 px-3.5 sm:px-4 py-3 sm:py-3.5 rounded-xl border text-left transition-all"
              >
                <span className="min-w-0 flex items-center gap-2.5">
                  <Dices size={18} className="shrink-0" />
                  <span className="min-w-0">
                    <span className="block text-[11px] sm:text-xs font-black uppercase tracking-wider">
                      Rastgele Eşleşme
                    </span>
                    <span className="block text-[10px] sm:text-[11px] font-bold opacity-75 mt-0.5">
                      Aynı puan bandındaki adaylardan rastgele ikili seç
                    </span>
                  </span>
                </span>
                <span
                  className="shrink-0 text-[9.5px] sm:text-[10px] font-black px-2 py-1 rounded-lg border tabular-nums"
                  style={{
                    background: randomMode ? RED : 'transparent',
                    color: randomMode ? ON_RED : MUTED,
                    borderColor: randomMode ? RED : LINE,
                  }}
                >
                  {randomMode ? 'AÇIK' : 'KAPALI'}
                </span>
              </button>

              {/* TÜR FİLTRESİ */}
              <div>
                <div
                  style={{ color: MUTED }}
                  className="text-[9.5px] sm:text-[10px] font-black uppercase tracking-widest mb-2"
                >
                  Türler {selectedGenres.length > 0 && `(${selectedGenres.length} seçili)`}
                </div>
                {allGenres.length === 0 ? (
                  <p style={{ color: MUTED }} className="text-xs py-3 text-center">
                    Düello havuzunda uygun yapım yok — önce izleyip puanla.
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => setSelectedGenres([])}
                      style={{
                        background: selectedGenres.length === 0 ? RED : GLASS,
                        borderColor: selectedGenres.length === 0 ? RED : LINE,
                        color: selectedGenres.length === 0 ? ON_RED : MUTED,
                      }}
                      className="px-3 py-1.5 rounded-lg border text-[11px] font-black transition-all"
                    >
                      Tümü
                    </button>
                    {allGenres.map((g) => {
                      const on = selectedGenres.includes(g);
                      return (
                        <button
                          key={g}
                          type="button"
                          onClick={() => toggleGenre(g)}
                          style={{
                            background: on
                              ? `color-mix(in srgb, ${RED} 14%, transparent)`
                              : GLASS,
                            borderColor: on
                              ? `color-mix(in srgb, ${RED} 45%, transparent)`
                              : LINE,
                            color: on ? RED : MUTED,
                          }}
                          className="px-3 py-1.5 rounded-lg border text-[11px] font-bold transition-all"
                        >
                          {g}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* BAŞLA */}
              <button
                type="button"
                onClick={() => { setRound(0); setStep('duel'); }}
                disabled={pool.length < 2}
                style={{ background: RED, color: ON_RED, borderColor: RED }}
                className="w-full py-3.5 sm:py-4 min-h-12 rounded-xl border font-black text-sm uppercase tracking-wider flex items-center justify-center gap-2 transition-all active:scale-[0.98] disabled:opacity-50"
              >
                <Swords size={16} /> Puan Düellosuna Başla
              </button>
              <p style={{ color: MUTED }} className="text-[10px] text-center leading-relaxed">
                Eşleşme bulunamazsa (±0.5 puan bandında yapım yoksa) düello boş durumu gösterir.
                {`${totalRounds} düello tamamlanınca modal kapanır.`}
              </p>
            </div>
          ) : step === 'duel' && pair ? (
            /* ---------- VS EKRANI ---------- */
            <div className="space-y-2 sm:space-y-3">
              <div className="grid grid-cols-[1fr_auto_1fr] gap-1.5 sm:gap-5 items-center">
                <DuelSide
                  candidate={pair.a}
                  side="a"
                  disabled={Boolean(reveal)}
                  onPick={() => pickWinner('a')}
                />
                <VsEmblem
                  label={pair.mode === 'target' ? 'Anlık Eşleşme' : 'En Yakın Eşleşme'}
                />
                <DuelSide
                  candidate={pair.b}
                  side="b"
                  disabled={Boolean(reveal)}
                  onPick={() => pickWinner('b')}
                />
              </div>

              {/* PUAN KARŞILAŞTIRMA ÇUBUĞU */}
              <div className="max-w-2xl mx-auto w-full">
                <div
                  style={{ color: MUTED }}
                  className="flex items-center justify-between text-[9.5px] sm:text-[10px] font-black uppercase tracking-widest mb-1.5"
                >
                  <span className={`tabular-nums px-1.5 py-0.5 rounded ${ratingBgClass(aRating || 0)}`}>Puan {aRating || '—'}</span>
                  <span>Karşılaştırma</span>
                  <span className={`tabular-nums px-1.5 py-0.5 rounded ${ratingBgClass(bRating || 0)}`}>{bRating || '—'} Puan</span>
                </div>
                <div
                  style={{ background: LINE }}
                  className="h-1.5 sm:h-2 w-full rounded-full overflow-hidden flex"
                >
                  <div
                    className="h-full transition-all duration-500"
                    style={{ width: `${aPct}%`, background: RED }}
                  />
                  <div
                    className="h-full transition-all duration-500"
                    style={{ width: `${100 - aPct}%`, background: GLASS_TEXT }}
                  />
                </div>
              </div>

              {/* AKSİYONLAR */}
              <div className="grid grid-cols-4 gap-1.5 sm:gap-3 max-w-2xl mx-auto w-full">
                <button
                  type="button"
                  onClick={() => pickWinner('a')}
                  disabled={Boolean(reveal)}
                  style={{ background: RED, color: ON_RED, borderColor: RED }}
                  className="py-2.5 min-h-10 rounded-xl border font-black text-[11px] sm:text-sm flex items-center justify-center gap-1.5 transition-all active:scale-[0.98] disabled:opacity-50"
                  title="Kazanan: Sol yapım (←)"
                >
                  <ArrowLeft size={15} /> <span className="hidden sm:inline">Sol Kazandı</span>
                  <span className="sm:hidden">Sol</span>
                </button>
                <button
                  type="button"
                  onClick={pickTie}
                  disabled={Boolean(reveal)}
                  style={{ background: 'color-mix(in srgb, #f59e0b 16%, transparent)', borderColor: 'color-mix(in srgb, #f59e0b 55%, transparent)', color: '#fbbf24' }}
                  className="py-2.5 min-h-10 rounded-xl border font-black text-[11px] sm:text-sm flex items-center justify-center gap-1 transition-all hover:opacity-85 active:scale-[0.98] disabled:opacity-50"
                  title="Berabere — iki yapım da kazanan sayılır"
                >
                  <Scale size={13} /> Eşit
                </button>
                <button
                  type="button"
                  onClick={skipPair}
                  disabled={Boolean(reveal)}
                  style={{ background: GLASS, borderColor: LINE, color: MUTED }}
                  className="py-2.5 min-h-10 rounded-xl border font-bold text-[11px] sm:text-sm flex items-center justify-center gap-1 transition-all hover:opacity-80 active:scale-[0.98] disabled:opacity-50"
                  title="Bu eşleşmeyi atla (↓ veya Boşluk)"
                >
                  <SkipForward size={13} /> Atla
                </button>
                <button
                  type="button"
                  onClick={() => pickWinner('b')}
                  disabled={Boolean(reveal)}
                  style={{ background: RED, color: ON_RED, borderColor: RED }}
                  className="py-2.5 min-h-10 rounded-xl border font-black text-[11px] sm:text-sm flex items-center justify-center gap-1.5 transition-all active:scale-[0.98] disabled:opacity-50"
                  title="Kazanan: Sağ yapım (→)"
                >
                  <span className="hidden sm:inline">Sağ Kazandı</span>
                  <span className="sm:hidden">Sağ</span> <ArrowRight size={15} />
                </button>
              </div>
            </div>
          ) : (
            /* ---------- BOŞ DURUM ---------- */
            <div className="text-center py-10 px-4">
              <Gauge size={36} style={{ color: MUTED }} className="mx-auto mb-3" />
              <p style={{ color: TEXT }} className="text-sm font-black uppercase tracking-widest">
                Uygun düello adayı yok
              </p>
              <p style={{ color: MUTED }} className="text-xs mt-1.5 leading-relaxed max-w-sm mx-auto">
                {mediaType === 'movie'
                  ? 'En az 2 izlenmiş ve puanlı film gerekiyor.'
                  : 'En az 2 izlenmiş dizi gerekiyor.'}
                {excludedPairKeys.size > 0
                  ? ' Atlattığın eşleşmeler kalıcı olarak engellenmiştir.'
                  : '.'}
              </p>
            </div>
          )}
        </div>

        {/* ALT: KLAVYE İPUÇLARI (masaüstü) + KAPAT */}
        <div
          style={{ borderColor: LINE, background: SURFACE }}
          className="relative z-10 px-3.5 py-2 sm:px-7 sm:py-3 border-t flex items-center justify-between gap-3 shrink-0"
        >
          <div
            style={{ color: MUTED }}
            className="hidden sm:flex items-center gap-3 text-[9.5px] font-black uppercase tracking-widest"
          >
            <span className="flex items-center gap-1">
              <KeyCap>←</KeyCap> Sol kazanan
            </span>
            <span className="flex items-center gap-1">
              <KeyCap>→</KeyCap> Sağ kazanan
            </span>
            <span className="flex items-center gap-1">
              <KeyCap>↓</KeyCap>
              <KeyCap>Boşluk</KeyCap> Atla
            </span>
          </div>
          <span
            style={{ color: MUTED }}
            className="sm:hidden text-[10px] font-bold"
          >
            Afişe dokunarak kazananı seç
          </span>
          <button
            type="button"
            onClick={onClose}
            style={{ background: GLASS, borderColor: LINE, color: TEXT }}
            className="px-3.5 py-2 min-h-9 rounded-xl border font-bold text-[11px] transition-all hover:opacity-80 shrink-0"
          >
            Kapat
          </button>
        </div>
      </div>
    </div>
  );
}

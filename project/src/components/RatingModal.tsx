import { useState, useMemo, useEffect, useRef } from 'react';
import { useDialogA11y } from '../hooks/useDialogA11y';
import { X, Star, Sparkles, SlidersHorizontal, StickyNote, Award, Flame, ThumbsUp, Meh, Frown, Skull, Check, Wand2, RotateCcw, Minus, Plus, Tag, History, ShieldAlert, Film, Swords } from 'lucide-react'; // YENİ: ShieldAlert ikonu eklendi
import { useApp, DEFAULT_REVIEW_TAGS, isPositiveTag } from '../context/AppContext';
import { useTutorial } from '../context/TutorialContext';
import { ratingBgClass } from '../lib/utils';
import { getRatingBand } from '../lib/rating';
import { handleImgFallback } from '../lib/selectors';
import { calculateEloDelta, pickDuelPair } from '../lib/calibrationEngine';
import type { Movie } from '../types';

interface RatingModalProps {
  title: string;
  subtitle: string;
  initialRating?: number | null;
  initialNote?: string;
  initialDetailedRating?: Record<string, number>;
  initialReviewTags?: string[];
  initialIsPastWatch?: boolean;
  allowPastWatch?: boolean;
  /** Dizi toptan puanı gibi film kalibrasyonu gerektirmeyen kullanımlar için. */
  disableCalibration?: boolean;
  /** Modal üstünde gösterilecek bilgilendirme metni (örn. toplu puanlama politikası). */
  infoText?: string;
  onRate: (rating: number, note: string, detailedRating?: Record<string, number>, reviewTags?: string[], isPastWatch?: boolean) => void;
  onClose: () => void;
}

const STAR_VALUES = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
const SEQUENTIAL_SCORES = [
  1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5, 5.5, 6, 6.5, 7, 7.5, 8, 8.5, 9, 9.5, 10
];

/** ANLIK KALİBRASYON VS satırı: kompakt poster + ad + puan + düello rozeti. */
function CalibSide({ movie }: { movie: Movie }) {
  return (
    <div className="flex items-center gap-2 min-w-0 bg-ink-950/60 border border-ink-800/80 rounded-xl p-2">
      <div className="w-9 h-[54px] rounded-lg overflow-hidden border border-ink-700 shrink-0">
        {movie.posterUrl ? (
          <img
            loading="lazy"
            decoding="async"
            src={movie.posterUrl}
            alt={movie.title}
            onError={handleImgFallback}
            className="w-full h-full object-cover"
          />
        ) : (
          <div className="w-full h-full grid place-items-center text-ink-600">
            <Film size={14} />
          </div>
        )}
      </div>
      <div className="min-w-0">
        <div className="text-[11px] font-black text-ink-50 line-clamp-2 leading-tight">{movie.title}</div>
        <div className="flex items-center gap-1 mt-1 flex-wrap">
          <span className="text-[9px] font-black px-1.5 py-0.5 rounded bg-gold-500/15 text-gold-300 border border-gold-500/30 tabular-nums">
            ★ {movie.rating ?? '—'}
          </span>
          <span className="text-[9px] font-bold text-ink-500 tabular-nums">{movie.duelCount || 0} düello</span>
        </div>
      </div>
    </div>
  );
}

export default function RatingModal({
  title,
  subtitle,
  initialRating,
  initialNote = '',
  initialDetailedRating,
  initialReviewTags = [],
  initialIsPastWatch = false,
  allowPastWatch,
  disableCalibration = false,
  infoText,
  onRate,
  onClose,
}: RatingModalProps) {
  const { data, resolveDuel } = useApp();
  const dialogRef = useDialogA11y<HTMLDivElement>(onClose);
  const { notifyModalOpen, notifyModalClose, notifyEvent } = useTutorial();
  const criteriaList = data.criteria || [];

  // ANLIK KALİBRASYON (tek tur VS): modalın açıldığı film, puanlı film
  // havuzundaysa en yakın ikinci adayla düello yapar. pickDuelPair havuz
  // koşulunu (izlenmiş + puanlı + terk edilmemiş) kendisi denetler.
  const targetMovie = useMemo(() => {
    if (disableCalibration) return null;
    if (subtitle.includes('Sezon')) return null; // dizi puanlaması → film havuzuna girmez
    const sameTitle = data.movies.filter((m) => m.title === title);
    if (sameTitle.length === 0) return null;
    const yearMatch = subtitle.match(/Çıkış Yılı:\s*(\d{4})/);
    const matched = yearMatch
      ? sameTitle.filter((m) => !m.year || m.year === yearMatch[1])
      : sameTitle;
    return matched[0] ?? null;
  }, [data.movies, title, subtitle, disableCalibration]);

  const instantPair = useMemo(
    () => (targetMovie ? pickDuelPair(data.movies, targetMovie.id) : null),
    [data.movies, targetMovie]
  );

  const [instantDone, setInstantDone] = useState<{ delta: number; winnerTitle: string; loserTitle: string } | null>(null);
  const [instantSkipped, setInstantSkipped] = useState(false);

  const resolveInstant = (side: 'a' | 'b') => {
    if (!instantPair || instantDone) return;
    const winner = side === 'a' ? instantPair.a : instantPair.b;
    const loser = side === 'a' ? instantPair.b : instantPair.a;
    const wOld = winner.calibratedScore ?? winner.rating ?? 5;
    const lOld = loser.calibratedScore ?? loser.rating ?? 5;
    const { delta } = calculateEloDelta(wOld, lOld);
    // Reducer: Elo güncellemesi + toplam +XP'yi kendi halleder; film puanı
    // değişirse kalibre alan senkronu da reducer'da (syncCalibratedRating).
    resolveDuel(winner.id, loser.id, 'movie');
    setInstantDone({ delta, winnerTitle: winner.title, loserTitle: loser.title });
  };

  // Puanlama tutoriali — ilk açılışta
  useEffect(() => {
    notifyModalOpen('modal_rating');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Pencere kapandığında (gönderdi ya da vazgeçti) açık tutoriali kapat
  const closeRef = useRef(notifyModalClose);
  const noteRef = useRef<HTMLTextAreaElement>(null);
  closeRef.current = notifyModalClose;
  useEffect(() => {
    return () => closeRef.current('modal_rating');
  }, []);
  const availableTags = data.reviewTags && data.reviewTags.length > 0 ? data.reviewTags : DEFAULT_REVIEW_TAGS;

  const canTogglePastWatch = allowPastWatch !== undefined ? allowPastWatch : !subtitle.includes('Sezon');

  const draftKey = useMemo(() => {
    return `sinevia_rating_draft_${title.trim()}_${subtitle.trim()}`;
  }, [title, subtitle]);

  const savedDraft = useMemo(() => {
    try {
      const raw = localStorage.getItem(draftKey);
      if (raw) return JSON.parse(raw);
    } catch {}
    return null;
  }, [draftKey]);

  const [hasRestoredDraft, setHasRestoredDraft] = useState<boolean>(Boolean(savedDraft));

  const [rating, setRating] = useState<number>(() => {
    if (savedDraft && typeof savedDraft.rating === 'number') return savedDraft.rating;
    return initialRating ?? 8;
  });

  const [hoverRating, setHoverRating] = useState<number | null>(null);

  const [note, setNote] = useState<string>(() => {
    if (savedDraft && typeof savedDraft.note === 'string') {
      // YENİ: Kayıtlı taslaktan spoiler etiketini temizleyerek göster
      return savedDraft.note.replace(/\[spoiler\]/g, '').trim();
    }
    return initialNote.replace(/\[spoiler\]/g, '').trim();
  });

  // YENİ: Spoiler Checkbox State
  const [isSpoiler, setIsSpoiler] = useState<boolean>(() => {
    if (savedDraft && typeof savedDraft.note === 'string') {
      return savedDraft.note.includes('[spoiler]');
    }
    return initialNote.includes('[spoiler]');
  });

  const [isPastWatch, setIsPastWatch] = useState<boolean>(() => {
    if (savedDraft && typeof savedDraft.isPastWatch === 'boolean') return savedDraft.isPastWatch;
    return Boolean(initialIsPastWatch);
  });

  const [selectedTags, setSelectedTags] = useState<string[]>(() => {
    if (savedDraft && Array.isArray(savedDraft.selectedTags)) return savedDraft.selectedTags;
    return initialReviewTags || [];
  });

  const [showCriteria, setShowCriteria] = useState<boolean>(() => {
    if (savedDraft && typeof savedDraft.showCriteria === 'boolean') return savedDraft.showCriteria;
    return Boolean(initialDetailedRating && Object.keys(initialDetailedRating).length > 0);
  });

  const [critScores, setCritScores] = useState<Record<string, number>>(() => {
    if (savedDraft && savedDraft.critScores) {
      return { ...savedDraft.critScores };
    }
    if (initialDetailedRating && Object.keys(initialDetailedRating).length > 0) {
      return { ...initialDetailedRating };
    }
    const defaults: Record<string, number> = {};
    criteriaList.forEach((c) => {
      defaults[c.id] = initialRating ?? 8;
    });
    return defaults;
  });

  const [critInputs, setCritInputs] = useState<Record<string, string>>(() => {
    const map: Record<string, string> = {};
    const source =
      (savedDraft && savedDraft.critScores) ||
      (initialDetailedRating && Object.keys(initialDetailedRating).length > 0 ? initialDetailedRating : null);

    criteriaList.forEach((c) => {
      const val = source?.[c.id] ?? initialRating ?? 8;
      map[c.id] = String(val);
    });
    return map;
  });

  useEffect(() => {
    // Taslak kaydı DEBOUNCE: her tuşta localStorage yazımı ana thread'i
    // blokluyordu (yavaş cihazda harf kaybına yol açıyordu) — 400ms bekle.
    const t = setTimeout(() => {
      try {
        localStorage.setItem(
          draftKey,
          JSON.stringify({
            rating,
            note: isSpoiler ? `[spoiler] ${note}` : note, // Taslağa kaydederken spoiler etiketini ekle
            selectedTags,
            showCriteria,
            critScores,
            isPastWatch,
          })
        );
      } catch {}
    }, 400);
    return () => clearTimeout(t);
  }, [draftKey, rating, note, isSpoiler, selectedTags, showCriteria, critScores, isPastWatch]);

  const handleResetDraft = () => {
    try {
      localStorage.removeItem(draftKey);
    } catch {}
    const defRating = initialRating ?? 8;
    setRating(defRating);
    const resetNote = initialNote.replace(/\[spoiler\]/g, '').trim();
    setNote(resetNote);
    if (noteRef.current) noteRef.current.value = resetNote;
    setIsSpoiler(initialNote.includes('[spoiler]'));
    setSelectedTags(initialReviewTags || []);
    setIsPastWatch(Boolean(initialIsPastWatch));
    const defShow = Boolean(initialDetailedRating && Object.keys(initialDetailedRating).length > 0);
    setShowCriteria(defShow);

    const nextScores: Record<string, number> = {};
    const nextInputs: Record<string, string> = {};
    criteriaList.forEach((c) => {
      const val = initialDetailedRating?.[c.id] ?? defRating;
      nextScores[c.id] = val;
      nextInputs[c.id] = String(val);
    });
    setCritScores(nextScores);
    setCritInputs(nextInputs);
    setHasRestoredDraft(false);
  };

  const activeScore = hoverRating !== null ? hoverRating : rating;

  const scoreMeta = useMemo(() => {
    // A5: Puan bandı adları Geçmiş sekmesindeki standart tabloyla aynıdır.
    const band = getRatingBand(activeScore);
    const byBand = {
      masterpiece: { sub: 'Sinema tarihine geçecek efsanevi bir deneyim!', icon: Award },
      great: { sub: 'Kesinlikle izlenmesi gereken, üst düzey kalite.', icon: Flame },
      good: { sub: 'Vaktine fazlasıyla değen, başarılı bir yapım.', icon: ThumbsUp },
      average: { sub: 'Eksikleri olsa da kendini izlettiren standart yapım.', icon: Meh },
      low: { sub: 'Potansiyelini harcamış, ciddi kusurları olan bir yapım.', icon: Frown },
      unrated: { sub: 'Henüz puanlanmadı.', icon: Skull },
    } as const;
    return { label: band.label, ...byBand[band.id] };
  }, [activeScore]);

  const MetaIcon = scoreMeta.icon;

  const recalculateWeightedAverage = (updatedScores: Record<string, number>) => {
    let totalWeight = 0;
    let weightedSum = 0;
    criteriaList.forEach((c) => {
      const s = updatedScores[c.id] ?? rating;
      weightedSum += s * c.weight;
      totalWeight += c.weight;
    });

    if (totalWeight > 0) {
      const avg = Math.round((weightedSum / totalWeight) * 2) / 2;
      setRating(Math.max(1, Math.min(10, avg)));
    }
  };

  const handleCriterionInputChange = (critId: string, rawVal: string) => {
    const normalized = rawVal.replace(',', '.');
    setCritInputs((prev) => ({ ...prev, [critId]: normalized }));

    if (normalized.trim() === '') return;

    const parsed = parseFloat(normalized);
    if (!isNaN(parsed)) {
      const clamped = Math.max(1, Math.min(10, parsed));
      const updated = { ...critScores, [critId]: clamped };
      setCritScores(updated);
      recalculateWeightedAverage(updated);
    }
  };

  const handleCriterionInputBlur = (critId: string) => {
    const raw = critInputs[critId];
    let parsed = parseFloat(raw);
    if (isNaN(parsed)) {
      parsed = critScores[critId] ?? 8;
    }
    const clamped = Math.max(1, Math.min(10, Math.round(parsed * 2) / 2));
    const updated = { ...critScores, [critId]: clamped };
    setCritScores(updated);
    setCritInputs((prev) => ({ ...prev, [critId]: String(clamped) }));
    recalculateWeightedAverage(updated);
  };

  const stepCriterionScore = (critId: string, delta: number) => {
    const current = critScores[critId] ?? rating;
    const next = Math.max(1, Math.min(10, Math.round((current + delta) * 2) / 2));
    const updated = { ...critScores, [critId]: next };
    setCritScores(updated);
    setCritInputs((prev) => ({ ...prev, [critId]: String(next) }));
    recalculateWeightedAverage(updated);
  };

  const toggleReviewTag = (tag: string) => {
    setSelectedTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  };

  const { positiveTags, negativeTags } = useMemo(() => {
    const all = Array.from(new Set([...availableTags, ...selectedTags]));
    return {
      positiveTags: all.filter((t) => isPositiveTag(t, data.tagSentiments)),
      negativeTags: all.filter((t) => !isPositiveTag(t, data.tagSentiments)),
    };
  }, [availableTags, selectedTags]);

  const handleSubmit = () => {
    const finalDetailed = showCriteria && criteriaList.length > 0 ? critScores : undefined;
    const finalTags = selectedTags.length > 0 ? selectedTags : undefined;
    
    // YENİ: Eğer spoiler işaretliyse nota etiketi ekle, yoksa temiz notu yolla (uncontrolled textarea: DOM'daki son değeri oku)
    const liveNote = noteRef.current?.value ?? note;
    const finalNote = isSpoiler ? `[spoiler] ${liveNote.trim()}` : liveNote.trim();
    
    try {
      localStorage.removeItem(draftKey);
    } catch {}
    
    onRate(rating, finalNote, finalDetailed, finalTags, canTogglePastWatch ? isPastWatch : false);
    notifyEvent('action_rating-submit');
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center p-0 sm:p-5 bg-black/80 backdrop-blur-md animate-fade-in"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={`${title} puanlama`}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-xl h-[100dvh] sm:h-auto bg-ink-950/95 border-0 sm:border border-ink-700/80 rounded-none sm:rounded-[2rem] overflow-hidden shadow-[0_25px_70px_rgba(0,0,0,0.85)] flex flex-col max-h-none sm:max-h-[92dvh] animate-fade-in-up pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] sm:pt-0 sm:pb-0"
      >
        <div className="absolute -top-24 left-1/2 -translate-x-1/2 w-96 h-64 bg-gold-500/15 rounded-full blur-[100px] pointer-events-none" />
        <div className="absolute -bottom-24 right-0 w-72 h-72 bg-azure-500/10 rounded-full blur-[110px] pointer-events-none" />

        <button
          onClick={onClose}
          className="sv-tap fixed top-3 right-3 sm:top-4 sm:right-4 z-30 w-11 h-11 sm:w-9 sm:h-9 rounded-full bg-ink-900/95 sm:bg-ink-900 text-ink-300 hover:text-white border border-ink-700 flex items-center justify-center shadow-lg transition-all"
          title="Kapat (Yazdıkların taslak olarak korunur)"
        >
          <X size={17} />
        </button>

        <div className="relative z-10 flex flex-1 min-h-0 flex-col">
        {/* ÜST BAŞLIK BARI */}
        <div className="relative z-10 flex items-center justify-between pl-4 pr-16 sm:px-6 pt-3.5 pb-3 sm:pt-5 sm:pb-4 border-b border-ink-800/60 shrink-0">
          <div className="min-w-0 pr-3">
            <div className="flex items-center gap-2 flex-wrap mb-0.5">
              <div className="inline-flex items-center gap-1 text-[9px] sm:text-[10px] font-black uppercase tracking-widest text-gold-400">
                <Sparkles size={11} /> Değerlendirme Stüdyosu
              </div>
              {hasRestoredDraft && (
                <button
                  type="button"
                  onClick={handleResetDraft}
                  className="inline-flex items-center gap-1 text-[10px] font-bold bg-ink-800 hover:bg-ink-700 text-ink-300 hover:text-white px-2 py-0.5 min-h-9 sm:min-h-0 rounded-full border border-ink-700 transition-colors"
                  title="Kaydedilen taslağı temizle ve sıfırla"
                >
                  <RotateCcw size={9} /> Sıfırla
                </button>
              )}
            </div>
            <h2 className="text-base sm:text-xl font-black text-ink-50 truncate">{title}</h2>
            <p className="text-[11px] sm:text-xs text-ink-400 truncate mt-0.5">{subtitle}</p>
          </div>
        </div>

        {/* İÇERİK GÖVDESİ */}
        <div className="relative z-10 flex-1 min-h-0 overflow-y-auto custom-scrollbar p-3.5 sm:p-6 space-y-4 sm:space-y-5">
          {infoText && (
            <div className="flex items-start gap-2 rounded-xl border border-azure-500/30 bg-azure-500/10 px-3 py-2.5 text-[11px] sm:text-xs text-azure-100 leading-snug">
              <ShieldAlert size={15} className="text-azure-300 shrink-0 mt-0.5" />
              <span>{infoText}</span>
            </div>
          )}
          {/* ÖNCEDEN İZLENDİ SEÇENEĞİ */}
          {canTogglePastWatch && (
            <button
              type="button"
              onClick={() => setIsPastWatch(!isPastWatch)}
              className={`w-full flex items-center justify-between p-3 rounded-2xl border text-left transition-all ${
                isPastWatch
                  ? 'bg-violet-500/20 border-violet-500/50 text-violet-200 shadow-lg shadow-violet-500/10'
                  : 'bg-ink-900/60 hover:bg-ink-900 border-ink-800 text-ink-300'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <div
                  className={`w-8 h-8 sm:w-9 sm:h-9 rounded-xl flex items-center justify-center flex-shrink-0 border ${
                    isPastWatch
                      ? 'bg-violet-500 text-white border-violet-400'
                      : 'bg-ink-950 text-ink-400 border-ink-800'
                  }`}
                >
                  <History size={16} />
                </div>
                <div className="min-w-0">
                  <div className="text-xs sm:text-sm font-black text-ink-50">
                    Önceden İzlendi (Daha Önce İzledim)
                  </div>
                  <div className="text-[10px] sm:text-[11px] text-ink-400 leading-snug mt-0.5">
                    {isPastWatch
                      ? 'Güncel seriyi ve istatistikleri değiştirmez; Daha Önce İzlenenler kısmına işlenir.'
                      : 'Geçmişte izlediysen işaretle (Güncel izleme geçmişine düşmez).'}
                  </div>
                </div>
              </div>

              <div
                className={`w-5 h-5 sm:w-6 sm:h-6 rounded-lg flex items-center justify-center flex-shrink-0 border transition-all ml-2 ${
                  isPastWatch
                    ? 'bg-violet-500 border-violet-300 text-white'
                    : 'bg-ink-950 border-ink-700 text-transparent'
                }`}
              >
                <Check size={13} strokeWidth={3} />
              </div>
            </button>
          )}

          {/* MERKEZİ PUAN KADRANI */}
          <div className="flex flex-col items-center text-center bg-ink-900/50 border border-ink-800/80 rounded-2xl sm:rounded-3xl p-3.5 sm:p-5 relative overflow-hidden shadow-inner">
            <div className="flex items-center gap-3 sm:gap-4 mb-2.5">
              <div
                className={`px-4 py-2 sm:px-5 sm:py-3 rounded-2xl font-black text-2xl sm:text-4xl shadow-lg flex items-center gap-1.5 sm:gap-2 transition-all duration-300 ${ratingBgClass(activeScore)}`}
              >
                <MetaIcon size={22} className="sm:w-[26px] sm:h-[26px]" />
                <span>{activeScore % 1 === 0 ? `${activeScore}.0` : activeScore}</span>
              </div>

              <div className="text-left">
                <div className="text-xs sm:text-base font-black text-ink-100 tracking-wide">
                  {scoreMeta.label}
                </div>
                <p className="text-[11px] sm:text-xs text-ink-400 font-medium mt-0.5 max-w-[220px]">
                  {scoreMeta.sub}
                </p>
              </div>
            </div>

            {/* 10'LU İNTERAKTİF YILDIZ DİZİLİMİ */}
            <div
              data-tutorial="rating-stars"
              className="flex items-center justify-center gap-0.5 sm:gap-1.5 w-full mb-3 pt-1"
              onMouseLeave={() => setHoverRating(null)}
            >
              {STAR_VALUES.map((starVal) => {
                const isFilled = activeScore >= starVal;
                const isHalf = !isFilled && activeScore >= starVal - 0.5;
                return (
                  <button
                    key={starVal}
                    type="button"
                    onMouseEnter={() => setHoverRating(starVal)}
                    onClick={() => setRating(starVal)}
                    data-snd="rating"
                    className="p-1 sm:p-1.5 min-h-11 sm:min-h-0 rounded-lg transition-transform active:scale-125 sm:hover:scale-125 focus:outline-none"
                    title={`${starVal} Puan`}
                  >
                    <Star
                      size={20}
                      className={`sm:w-[22px] sm:h-[22px] transition-all duration-200 ${
                        isFilled
                          ? 'text-gold-400 fill-current drop-shadow-[0_0_8px_rgba(245,158,11,0.4)]'
                          : isHalf
                          ? 'text-gold-400 fill-current opacity-60'
                          : 'text-ink-700 hover:text-ink-500'
                      }`}
                    />
                  </button>
                );
              })}
            </div>

            {/* 1'DEN 10'A SIRALI PUAN BUTONLARI */}
            <div className="w-full space-y-2 pt-2.5 border-t border-ink-800/60">
              <div className="flex items-center justify-between text-[10px] sm:text-[11px] font-bold text-ink-400 px-1">
                <span>Puan Seçimi (1 - 10)</span>
                <span className="text-gold-400 tabular-nums">Seçilen: {rating} / 10</span>
              </div>

              <div className="grid grid-cols-5 sm:grid-cols-10 gap-1 sm:gap-1.5">
                {SEQUENTIAL_SCORES.map((num) => {
                  const isCurrent = rating === num;
                  const isWhole = num % 1 === 0;
                  return (
                    <button
                      key={num}
                      type="button"
                      onMouseEnter={() => setHoverRating(num)}
                      onMouseLeave={() => setHoverRating(null)}
                      onClick={() => setRating(num)}
                      data-snd="rating"
                      className={`py-1.5 sm:py-2 min-h-11 sm:min-h-0 rounded-xl text-xs transition-all border ${
                        num === 10 ? 'col-span-1 sm:col-span-2 font-black' : isWhole ? 'font-black' : 'font-bold'
                      } ${
                        isCurrent
                          ? `${ratingBgClass(num)} scale-105 shadow-md border-white/40`
                          : isWhole
                          ? 'bg-ink-950/90 text-ink-100 border-ink-700/80 hover:bg-ink-800'
                          : 'bg-ink-950/40 text-ink-400 border-ink-800/60 hover:bg-ink-800'
                      }`}
                    >
                      {num}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* ANLIK KALİBRASYON — tek tur VS (Atla her zaman mevcut) */}
          {instantPair && !instantSkipped && !instantDone && (
            <div className="bg-ink-900/40 border border-ink-800/80 rounded-2xl overflow-hidden animate-fade-in">
              <div className="flex items-center justify-between gap-2 px-3.5 sm:px-4 pt-3 pb-1">
                <div className="flex items-center gap-1.5 text-[10px] sm:text-[11px] font-black uppercase tracking-widest text-ink-200">
                  <Swords size={13} className="text-gold-400" /> Anlık Puan Düellosu
                  <span className="text-[9px] bg-ink-950 border border-ink-700 text-ink-400 px-1.5 py-0.5 rounded-full">
                    Tek Tur VS
                  </span>
                </div>
                <span className="text-[10px] text-ink-500 hidden sm:block">
                  Kör düello — Elo kalibre puanını dengeler
                </span>
              </div>

              <div className="px-3.5 sm:px-4 pt-1.5 pb-2 grid grid-cols-[1fr_auto_1fr] gap-2 items-center">
                <CalibSide movie={instantPair.a} />
                <div className="text-center px-0.5">
                  <div className="text-[11px] font-black text-gold-400">VS</div>
                </div>
                <CalibSide movie={instantPair.b} />
              </div>

              <div className="px-3.5 sm:px-4 pb-3.5 grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => resolveInstant('a')}
                  style={{
                    background: 'var(--red, var(--color-1, #e8384f))',
                    color: 'var(--on-color-1, #0a0a0e)',
                  }}
                  className="py-2.5 min-h-11 rounded-xl font-black text-[11px] flex items-center justify-center gap-1 transition-transform active:scale-[0.98]"
                  title="Kazanan: Sol film (←)"
                >
                  ← Sol
                </button>
                <button
                  type="button"
                  onClick={() => setInstantSkipped(true)}
                  className="py-2.5 min-h-11 rounded-xl font-bold text-[11px] bg-ink-950/70 text-ink-300 border border-ink-700/80 hover:bg-ink-800 transition-colors flex items-center justify-center gap-1"
                  title="Bu düelloyu atla"
                >
                  Atla
                </button>
                <button
                  type="button"
                  onClick={() => resolveInstant('b')}
                  style={{
                    background: 'var(--red, var(--color-1, #e8384f))',
                    color: 'var(--on-color-1, #0a0a0e)',
                  }}
                  className="py-2.5 min-h-11 rounded-xl font-black text-[11px] flex items-center justify-center gap-1 transition-transform active:scale-[0.98]"
                  title="Kazanan: Sağ film (→)"
                >
                  Sağ →
                </button>
              </div>
            </div>
          )}

          {/* ANLIK KALİBRASYON SONUCU */}
          {instantDone && (
            <div className="bg-ink-900/40 border border-ink-800/80 rounded-2xl p-3 flex items-center justify-between gap-3 animate-fade-in-up">
              <span className="flex items-center gap-1.5 text-[10px] sm:text-[11px] font-black uppercase tracking-widest text-ink-300 shrink-0">
                <Check size={13} className="text-emerald-400" /> Puan Düellosu Tamam
              </span>
              <span className="text-[11px] font-bold text-ink-400 min-w-0 truncate text-right">
                <span className="text-ink-100">{instantDone.winnerTitle}</span>{' '}
                <span className="text-emerald-400 tabular-nums">+{instantDone.delta.toFixed(2)}</span>
                <span className="mx-1.5 text-ink-600">·</span>
                <span className="text-ink-100">{instantDone.loserTitle}</span>{' '}
                <span className="text-red-400 tabular-nums">−{instantDone.delta.toFixed(2)}</span>
              </span>
            </div>
          )}

          {/* AĞIRLIKLI DETAYLI KRİTER HESAPLAYICI */}
          {criteriaList.length > 0 && (
            <div className="bg-ink-900/40 border border-ink-800/80 rounded-2xl overflow-hidden">
              <button
                type="button"
                onClick={() => setShowCriteria(!showCriteria)}
                className="w-full flex items-center justify-between p-3 sm:p-4 hover:bg-ink-800/40 transition-colors"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-xl bg-azure-500/20 border border-azure-500/30 flex items-center justify-center text-azure-400 flex-shrink-0">
                    <SlidersHorizontal size={15} />
                  </div>
                  <div className="text-left min-w-0">
                    <div className="text-xs font-black uppercase tracking-wider text-ink-100 flex items-center gap-1.5">
                      <span>Detaylı Kriter Puanlama</span>
                      {showCriteria && (
                        <span className="text-[9px] bg-azure-500/20 text-azure-300 px-1.5 py-0.5 rounded-full border border-azure-500/30">
                          Aktif
                        </span>
                      )}
                    </div>
                    <div className="text-[10px] sm:text-[11px] text-ink-400 truncate">
                      Kriter puanlarıyla ağırlıklı ortalaman otomatik hesaplansın
                    </div>
                  </div>
                </div>
                <div className="text-xs font-bold text-azure-400 bg-ink-950 px-2.5 py-1.5 rounded-xl border border-ink-800 flex items-center gap-1 flex-shrink-0 ml-2">
                  <Wand2 size={12} /> {showCriteria ? 'Gizle' : 'Aç'}
                </div>
              </button>

              {showCriteria && (
                <div className="p-3 sm:p-4 pt-2.5 border-t border-ink-800/60 space-y-2 animate-fade-in">
                  {criteriaList.map((crit) => {
                    const currentVal = critScores[crit.id] ?? rating;
                    const inputVal = critInputs[crit.id] ?? String(currentVal);
                    return (
                      <div
                        key={crit.id}
                        className="bg-ink-950/70 px-3 py-2 rounded-xl border border-ink-800/70 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-bold text-ink-100 truncate">
                            {crit.name}
                          </div>
                          <div className="text-[10px] font-semibold text-ink-500">
                            Ağırlık: <span className="text-azure-400">{crit.weight}/10</span>
                          </div>
                        </div>

                        <div className="flex items-center gap-1 flex-shrink-0">
                          <button
                            type="button"
                            onClick={() => stepCriterionScore(crit.id, -0.5)}
                            className="w-11 h-11 sm:w-7 sm:h-8 rounded-lg bg-ink-900 hover:bg-ink-800 text-ink-400 hover:text-white border border-ink-800 flex items-center justify-center"
                          >
                            <Minus size={12} />
                          </button>

                          <input
                            type="number"
                            min="1"
                            max="10"
                            step="0.5"
                            value={inputVal}
                            onChange={(e) => handleCriterionInputChange(crit.id, e.target.value)}
                            onBlur={() => handleCriterionInputBlur(crit.id)}
                            className="w-12 sm:w-14 h-11 sm:h-8 bg-ink-900 border border-ink-700 focus:border-gold-500 rounded-lg text-center font-black text-base sm:text-xs text-gold-400 focus:outline-none"
                          />

                          <button
                            type="button"
                            onClick={() => stepCriterionScore(crit.id, 0.5)}
                            className="w-11 h-11 sm:w-7 sm:h-8 rounded-lg bg-ink-900 hover:bg-ink-800 text-ink-400 hover:text-white border border-ink-800 flex items-center justify-center"
                          >
                            <Plus size={12} />
                          </button>

                          <span className={`ml-0.5 text-[11px] px-1.5 py-1 rounded-md font-bold min-w-[30px] text-center ${ratingBgClass(currentVal)}`}>
                            {currentVal}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* SEÇİLEBİLİR DEĞERLENDİRME BAŞLIKLARI */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <label className="text-[11px] sm:text-xs font-black uppercase tracking-wider text-ink-300 flex items-center gap-1.5">
                <Tag size={13} className="text-gold-400" /> Değerlendirme Başlıkları
              </label>
              {selectedTags.length > 0 && (
                <span className="text-[10px] font-bold text-gold-400 bg-gold-500/15 px-2 py-0.5 rounded-full border border-gold-500/30">
                  {selectedTags.length} Seçildi
                </span>
              )}
            </div>

            {positiveTags.length > 0 && (
              <div>
                <div className="flex items-center gap-1.5 mb-1.5">
                  <ThumbsUp size={12} className="text-emerald-400" />
                  <span className="text-[10px] font-black uppercase tracking-wider text-emerald-400">Övgü Yorumları</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {positiveTags.map((tag) => {
                    const isSelected = selectedTags.includes(tag);
                    return (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => toggleReviewTag(tag)}
                        className={`text-[11px] sm:text-xs font-bold px-2.5 py-1.5 min-h-9 sm:min-h-0 rounded-xl border transition-all flex items-center gap-1 ${
                          isSelected
                            ? 'bg-emerald-500 text-white border-emerald-400 shadow-md shadow-emerald-500/20'
                            : 'bg-ink-900/90 hover:bg-ink-800 text-ink-300 border-ink-800'
                        }`}
                      >
                        {isSelected && <Check size={11} strokeWidth={3} />}
                        <span>{tag}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {negativeTags.length > 0 && (
              <div>
                <div className="flex items-center gap-1.5 mb-1.5">
                  <Frown size={12} className="text-red-400" />
                  <span className="text-[10px] font-black uppercase tracking-wider text-red-400">Eleştiriler</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {negativeTags.map((tag) => {
                    const isSelected = selectedTags.includes(tag);
                    return (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => toggleReviewTag(tag)}
                        className={`text-[11px] sm:text-xs font-bold px-2.5 py-1.5 min-h-9 sm:min-h-0 rounded-xl border transition-all flex items-center gap-1 ${
                          isSelected
                            ? 'bg-red-500 text-white border-red-400 shadow-md shadow-red-500/20'
                            : 'bg-ink-900/90 hover:bg-ink-800 text-ink-300 border-ink-800'
                        }`}
                      >
                        {isSelected && <Check size={11} strokeWidth={3} />}
                        <span>{tag}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* KİŞİSEL İNCELEME DEFTERİ VE SPOILER KUTUSU */}
          <div className="space-y-1.5 pt-2 border-t border-ink-800/60">
            <div className="flex items-center justify-between mb-1">
              <label className="text-[11px] sm:text-xs font-black uppercase tracking-wider text-ink-300 flex items-center gap-1.5">
                <StickyNote size={13} className="text-gold-400" /> Eleştirmen Notun
              </label>
              
              {/* YENİ: SPOILER ONAY KUTUSU */}
              <button 
                type="button"
                onClick={() => setIsSpoiler(!isSpoiler)}
                className={`flex items-center gap-1.5 px-2.5 py-1 min-h-11 sm:min-h-0 rounded-lg border transition-all ${
                  isSpoiler 
                    ? 'bg-red-500/20 border-red-500/40 text-red-400' 
                    : 'bg-ink-900 border-ink-800 text-ink-500 hover:bg-ink-800 hover:text-ink-400'
                }`}
              >
                <ShieldAlert size={12} className={isSpoiler ? "animate-pulse" : ""} />
                <span className="text-[10px] font-bold uppercase tracking-widest">{isSpoiler ? 'Spoiler İçeriyor' : 'Spoiler Yok'}</span>
                <div className={`w-3 h-3 rounded flex items-center justify-center ml-1 border ${isSpoiler ? 'bg-red-500 border-red-400 text-white' : 'bg-ink-950 border-ink-700 text-transparent'}`}>
                  <Check size={10} strokeWidth={4} />
                </div>
              </button>
            </div>

            <textarea
              ref={noteRef}
              defaultValue={note}
              onChange={(e) => setNote(e.target.value)}
              rows={2}
              placeholder="Bu yapım hakkında ne düşündün? (Ağda arkadaşların da görecek...)"
              className="w-full bg-ink-900/80 border border-ink-700/80 rounded-2xl p-3 text-xs sm:text-sm text-ink-100 placeholder-ink-500 focus:outline-none focus:border-gold-500/50 transition-all resize-none shadow-inner"
            />
          </div>
        </div>
        </div>

        {/* ALT KAYDET BUTONU */}
        <div className="relative z-10 p-3.5 sm:p-5 border-t border-ink-800/60 bg-ink-950/95 flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 sm:py-3 min-h-11 sm:min-h-0 rounded-xl font-bold text-xs sm:text-sm bg-ink-900 hover:bg-ink-800 text-ink-300 border border-ink-800 transition-colors"
          >
            İptal
          </button>
          <button
            type="button"
            onClick={handleSubmit}
            data-tutorial="rating-submit"
            className={`flex-1 py-2.5 sm:py-3 px-4 min-h-11 sm:min-h-0 rounded-xl font-black text-xs sm:text-sm shadow-xl transition-all flex items-center justify-center gap-1.5 ${
              isPastWatch && canTogglePastWatch
                ? 'bg-gradient-to-r from-violet-500 to-fuchsia-500 hover:from-violet-400 hover:to-fuchsia-400 text-white shadow-violet-500/25'
                : 'bg-gradient-to-r from-gold-500 to-gold-600 hover:from-gold-400 hover:to-gold-500 text-ink-950 shadow-gold-500/20'
            }`}
          >
            <Check size={16} strokeWidth={3} />
            <span>
              {isPastWatch && canTogglePastWatch
                ? `${rating} Puanla (Önceden İzlendi)`
                : `${rating} Puanla ve Kaydet`}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
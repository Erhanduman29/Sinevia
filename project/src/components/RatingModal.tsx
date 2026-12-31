import { useState, useMemo, useEffect, useRef, type CSSProperties } from 'react';
import { useDialogA11y } from '../hooks/useDialogA11y';
import { X, Sparkles, SlidersHorizontal, StickyNote, Award, Flame, ThumbsUp, Meh, Frown, Skull, Check, Wand2, RotateCcw, Minus, Plus, Tag, History, ShieldAlert, Film, Swords } from 'lucide-react'; // YENİ: ShieldAlert ikonu eklendi
import { useApp, DEFAULT_REVIEW_TAGS, isPositiveTag } from '../context/AppContext';
import { useTutorial } from '../context/TutorialContext';
import { ratingBgClass } from '../lib/utils';
import { getRatingBand, RATED_RATING_BANDS } from '../lib/rating';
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

const clampScore = (n: number) => Math.min(10, Math.max(1, Math.round(n * 2) / 2));

/** ANLIK KALİBRASYON VS satırı: kompakt poster + ad + puan + düello rozeti. */
function CalibSide({ movie }: { movie: Movie }) {
  return (
    <div className="sv-panel-strong flex items-center gap-2 min-w-0 rounded-xl p-2">
      <div className="sv-line w-9 h-[54px] rounded-lg overflow-hidden border shrink-0">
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
          <div className="sv-muted w-full h-full grid place-items-center">
            <Film size={14} />
          </div>
        )}
      </div>
      <div className="min-w-0">
        <div className="sv-text text-[11px] font-black line-clamp-2 leading-tight">{movie.title}</div>
        <div className="flex items-center gap-1 mt-1 flex-wrap">
          <span className="sv-chip-accent text-[9.5px] font-black px-1.5 py-0.5 rounded tabular-nums">
            ★ {movie.rating ?? '—'}
          </span>
          <span className="sv-muted text-[9.5px] font-bold tabular-nums">{movie.duelCount || 0} düello</span>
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

  // Kaydetme sonrası isteğe bağlı tek ekranlık düello adımı.
  const [phase, setPhase] = useState<'rate' | 'duel'>('rate');
  const [savedPair, setSavedPair] = useState<{ a: Movie; b: Movie } | null>(null);

  const resolveDuelSide = (side: 'a' | 'b') => {
    if (!savedPair) return;
    const winner = side === 'a' ? savedPair.a : savedPair.b;
    const loser = side === 'a' ? savedPair.b : savedPair.a;
    const wOld = winner.calibratedScore ?? winner.rating ?? 5;
    const lOld = loser.calibratedScore ?? loser.rating ?? 5;
    // Reducer: Elo güncellemesi + toplam +XP'yi kendi halleder.
    void calculateEloDelta(wOld, lOld);
    resolveDuel(winner.id, loser.id, 'movie');
    onClose();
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

  const [showTags, setShowTags] = useState(false);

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

  const activeScore = rating;

  const scoreMeta = useMemo(() => {
    // A5: Puan bandı adları Geçmiş sekmesindeki standart tabloyla aynıdır.
    const band = getRatingBand(activeScore);
    const byBand = {
      masterpiece: { sub: 'Zirvede bir başyapıt: sinema tarihine geçecek eşsiz bir deneyim.', icon: Award },
      great: { sub: 'Çok güçlü ve etkileyici; yıllarca akılda kalacak üst düzey bir yapım.', icon: Flame },
      good: { sub: 'Akıcı, keyifli ve güvenilir; izlemeye fazlasıyla değer bir yapım.', icon: ThumbsUp },
      average: { sub: 'İzlenebilir ve kendini izlettirir; ancak iz bırakmayan sıradan bir yapım.', icon: Meh },
      low: { sub: 'Belirgin eksikleri ve kusurları var; beklentini karşılamaktan uzak.', icon: Frown },
      terrible: { sub: 'Büyük bir hayal kırıklığı; izlemek için ciddi bir sebep bulmak zor.', icon: Skull },
      unrated: { sub: 'Henüz puanlanmadı.', icon: Skull },
    } as const;
    return { label: band.label, colorHex: band.colorHex, bgClass: band.bgClass, ...byBand[band.id] };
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
    // Düello varsa puan zaten kaydedildi; pencere ikinci kısa adımda kalır.
    if (instantPair) {
      setSavedPair({ a: instantPair.a, b: instantPair.b });
      setPhase('duel');
      return;
    }
    onClose();
  };

  return (
    <div
      className="sv-modal-scrim fixed inset-0 z-[90] flex items-center justify-center p-0 sm:p-5 animate-fade-in"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={`${title} puanlama`}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        className="sv-modal-surface relative w-full max-w-xl h-[100dvh] sm:h-auto border-0 sm:border rounded-none sm:rounded-[2rem] overflow-hidden flex flex-col max-h-none sm:max-h-[92dvh] animate-fade-in-up pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] sm:pt-0 sm:pb-0"
      >
        <div className="sv-modal-hairline h-px w-full flex-shrink-0" />

        <button
          onClick={onClose}
          aria-label="Puanlamayı kapat"
          className="sv-tap sv-modal-close absolute top-3 right-3 sm:top-4 sm:right-4 z-30 w-10 h-10 rounded-full flex items-center justify-center shadow-lg transition-all"
          title="Kapat (Yazdıkların taslak olarak korunur)"
        >
          <X size={17} />
        </button>

        <div className="relative z-10 flex flex-1 min-h-0 flex-col">
        {/* ÜST BAŞLIK BARI */}
        <div className="relative z-10 flex items-center justify-between pl-3.5 pr-12 sm:px-6 pt-2.5 pb-2 sm:pt-5 sm:pb-4 border-b sv-line shrink-0">
          <div className="min-w-0 pr-2">
            <div className="flex items-center gap-2 flex-wrap mb-0.5">
              <div className="sv-accent inline-flex items-center gap-1 text-[10px] font-black uppercase tracking-widest">
                <Sparkles size={11} /> Değerlendirme Stüdyosu
              </div>
              {hasRestoredDraft && (
                <button
                  type="button"
                  onClick={handleResetDraft}
                  className="sv-chip inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 min-h-8 rounded-full transition-colors"
                  title="Kaydedilen taslağı temizle ve sıfırla"
                >
                  <RotateCcw size={9} /> Sıfırla
                </button>
              )}
            </div>
            <h2 className="sv-text text-base sm:text-xl font-black truncate">{title}</h2>
            <p className="sv-muted text-[11px] sm:text-xs truncate mt-0.5">{subtitle}</p>
          </div>
        </div>

        {/* İÇERİK GÖVDESİ */}
        <div className="relative z-10 flex-1 min-h-0 overflow-y-auto custom-scrollbar p-3 sm:p-6 space-y-3 sm:space-y-4">
          {infoText && (
            <div className="sv-panel flex items-start gap-2 rounded-xl px-3 py-2.5 text-[11px] sm:text-xs sv-text leading-snug">
              <ShieldAlert size={15} className="sv-accent-2 shrink-0 mt-0.5" />
              <span>{infoText}</span>
            </div>
          )}

          {phase === 'duel' && savedPair ? (
            <div className="flex flex-col items-center text-center py-1 sm:py-3">
              <div className="sv-accent inline-flex items-center gap-1.5 text-[10.5px] font-black uppercase tracking-widest">
                <Swords size={14} /> Puan Düellosu
              </div>
              <h3 className="sv-text mt-1.5 text-lg sm:text-xl font-black tracking-tight">
                Puanını netleştirmek ister misin?
              </h3>
              <p className="sv-muted mt-1 text-[12px] leading-relaxed max-w-sm">
                Puanın kaydedildi. İstersen iki filmden hangisini daha çok sevdiğini seçerek
                kalibre puanını dengeleyebilirsin.
              </p>

              <div className="sv-panel mt-4 w-full rounded-2xl p-3">
                <div className="grid grid-cols-[1fr_auto_1fr] gap-2 items-center">
                  <CalibSide movie={savedPair.a} />
                  <div className="sv-accent text-[11px] font-black">VS</div>
                  <CalibSide movie={savedPair.b} />
                </div>
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => resolveDuelSide('a')}
                    className="sv-btn-accent min-h-11 rounded-xl font-black text-[12.5px] active:scale-[0.98]"
                  >
                    ← Sol
                  </button>
                  <button
                    type="button"
                    onClick={() => resolveDuelSide('b')}
                    className="sv-btn-accent min-h-11 rounded-xl font-black text-[12.5px] active:scale-[0.98]"
                  >
                    Sağ →
                  </button>
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  className="sv-btn-ghost mt-2 w-full min-h-11 rounded-xl font-bold text-[12.5px]"
                >
                  Atla
                </button>
              </div>
              <p className="sv-muted mt-2.5 text-[10.5px]">
                Düello isteğe bağlıdır; seçim yapmazsan da puanın kayıtlı kalır.
              </p>
            </div>
          ) : (
          <>
          {/* TEK KOMPAKT PUAN KONTROLÜ — özel gradyan çubuk, tek skor, dokunmatik ± */}
          <div className="sv-panel rounded-2xl sm:rounded-3xl p-3 sm:p-5">
            <div className="flex items-center justify-between gap-2.5">
              <div className="min-w-0">
                <div className="sv-accent text-[10px] font-black uppercase tracking-wider">Puanın</div>
                <div
                  className="mt-0.5 text-[13px] sm:text-sm font-black tracking-wide flex items-center gap-1.5"
                  style={{ color: scoreMeta.colorHex }}
                >
                  <MetaIcon size={14} className="shrink-0" />
                  <span className="truncate">{scoreMeta.label}</span>
                </div>
                <p className="sv-muted mt-0.5 text-[10.5px] sm:text-xs font-medium line-clamp-2 sm:line-clamp-1">
                  {scoreMeta.sub}
                </p>
              </div>
              <div
                className={`flex items-baseline gap-1 flex-shrink-0 rounded-xl px-3 py-1.5 shadow-sm ${scoreMeta.bgClass}`}
                aria-live="polite"
              >
                <span className="text-[22px] sm:text-3xl font-black tabular-nums leading-none">
                  {activeScore.toFixed(1)}
                </span>
                <span className="text-[10.5px] sm:text-xs font-bold opacity-80">/10</span>
              </div>
            </div>

            <div
              data-tutorial="rating-stars"
              className="sv-rate-control mt-3 sm:mt-4"
              style={
                {
                  '--sv-rate-pct': `${((rating - 1) / 9) * 100}%`,
                  '--sv-rate-color': scoreMeta.colorHex,
                } as CSSProperties
              }
            >
              <button
                type="button"
                onClick={() => setRating((r) => clampScore(r - 0.5))}
                disabled={rating <= 1}
                aria-label="Puanı yarım puan düşür"
                className="sv-rate-step sv-chip inline-flex items-center justify-center w-10 h-10 rounded-xl disabled:opacity-40"
              >
                <Minus size={16} />
              </button>

              <div className="sv-rate-bar">
                <div className="sv-rate-track" aria-hidden="true">
                  <div className="sv-rate-fill" />
                  <div className="sv-rate-ticks">
                    {Array.from({ length: 10 }, (_, i) => (
                      <span key={i} className={i <= Math.floor(rating) - 1 ? 'is-on' : ''} />
                    ))}
                  </div>
                </div>
                <input
                  type="range"
                  min={1}
                  max={10}
                  step={0.5}
                  value={rating}
                  onChange={(e) => setRating(clampScore(Number(e.target.value)))}
                  data-snd="rating"
                  aria-label="Puan seçimi (1 - 10)"
                  aria-valuetext={`${rating.toFixed(1)} / 10`}
                  className="sv-rate-range"
                />
                <div className="sv-rate-scale" aria-hidden="true">
                  <span>1</span>
                  <span>5.5</span>
                  <span>10</span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setRating((r) => clampScore(r + 0.5))}
                disabled={rating >= 10}
                aria-label="Puanı yarım puan artır"
                className="sv-rate-step sv-chip inline-flex items-center justify-center w-10 h-10 rounded-xl disabled:opacity-40"
              >
                <Plus size={16} />
              </button>
            </div>

            <div className="mt-3 grid grid-cols-3 sm:grid-cols-6 gap-1.5" aria-label="Puan aralıkları">
              {[...RATED_RATING_BANDS].reverse().map((band) => {
                const active = getRatingBand(activeScore).id === band.id;
                return (
                  <div
                    key={band.id}
                    className="rounded-xl border px-1.5 py-1.5 text-center transition-all"
                    style={{
                      borderColor: active ? band.colorHex : 'color-mix(in srgb, var(--text-main, #fff) 12%, transparent)',
                      background: active
                        ? `color-mix(in srgb, ${band.colorHex} 18%, transparent)`
                        : 'color-mix(in srgb, var(--bg-base, #000) 45%, transparent)',
                      boxShadow: active ? `inset 0 0 0 1px ${band.colorHex}55` : undefined,
                    }}
                  >
                    <div className="flex items-center justify-center gap-1">
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ background: band.colorHex, boxShadow: `0 0 8px ${band.colorHex}` }}
                      />
                      <span
                        className="text-[9.5px] sm:text-[10px] font-black leading-tight truncate"
                        style={{ color: active ? band.colorHex : 'var(--text-main, #f4f4f2)' }}
                      >
                        {band.label}
                      </span>
                    </div>
                    <div className="sv-muted text-[8.5px] sm:text-[9px] font-bold tabular-nums leading-tight mt-0.5">
                      {band.range}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* AĞIRLIKLI DETAYLI KRİTER HESAPLAYICI */}
          {criteriaList.length > 0 && (
            <div className="sv-panel rounded-2xl overflow-hidden">
              <button
                type="button"
                onClick={() => setShowCriteria(!showCriteria)}
                className="w-full flex items-center justify-between p-3 sm:p-4 transition-colors"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="sv-chip sv-accent-2 w-8 h-8 rounded-xl flex items-center justify-center flex-shrink-0">
                    <SlidersHorizontal size={15} />
                  </div>
                  <div className="text-left min-w-0">
                    <div className="sv-text text-xs font-black uppercase tracking-wider flex items-center gap-1.5">
                      <span>Detaylı Kriter Puanlama</span>
                      {showCriteria && (
                        <span className="sv-chip-accent text-[9.5px] px-1.5 py-0.5 rounded-full">Aktif</span>
                      )}
                    </div>
                    <div className="sv-muted text-[10.5px] sm:text-[11px] truncate">
                      Kriter puanlarıyla ağırlıklı ortalaman otomatik hesaplansın
                    </div>
                  </div>
                </div>
                <div className="sv-chip sv-accent-2 text-[11px] font-bold px-2.5 py-1.5 rounded-xl flex items-center gap-1 flex-shrink-0 ml-2">
                  <Wand2 size={12} /> {showCriteria ? 'Gizle' : 'Aç'}
                </div>
              </button>

              {showCriteria && (
                <div className="p-3 sm:p-4 pt-2.5 border-t sv-line space-y-2 animate-fade-in">
                  {criteriaList.map((crit) => {
                    const currentVal = critScores[crit.id] ?? rating;
                    const inputVal = critInputs[crit.id] ?? String(currentVal);
                    return (
                      <div
                        key={crit.id}
                        className="sv-panel-strong px-3 py-2 rounded-xl flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="sv-text text-xs font-bold truncate">{crit.name}</div>
                          <div className="sv-muted text-[10.5px] font-semibold">
                            Ağırlık: <span className="sv-accent-2">{crit.weight}/10</span>
                          </div>
                        </div>

                        <div className="flex items-center gap-1 flex-shrink-0">
                          <button
                            type="button"
                            onClick={() => stepCriterionScore(crit.id, -0.5)}
                            aria-label={`${crit.name} puanını düşür`}
                            className="sv-chip w-10 h-10 sm:w-8 sm:h-9 rounded-lg flex items-center justify-center"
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
                            className="sv-chip w-12 sm:w-14 h-10 sm:h-9 rounded-lg text-center font-black text-base sm:text-xs sv-accent focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => stepCriterionScore(crit.id, 0.5)}
                            aria-label={`${crit.name} puanını artır`}
                            className="sv-chip w-10 h-10 sm:w-8 sm:h-9 rounded-lg flex items-center justify-center"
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

          {/* DEĞERLENDİRME ETİKETLERİ — varsayılan kapalı, kompakt */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="sv-muted text-[11px] sm:text-xs font-black uppercase tracking-wider flex items-center gap-1.5">
                <Tag size={13} className="sv-accent" /> Değerlendirme Başlıkları
              </span>
              <button
                type="button"
                onClick={() => setShowTags((v) => !v)}
                aria-expanded={showTags}
                className="sv-chip inline-flex items-center gap-1.5 min-h-9 px-2.5 rounded-full text-[10.5px] font-bold"
              >
                {showTags ? 'Gizle' : `Etiket Ekle${selectedTags.length > 0 ? ` (${selectedTags.length})` : ''}`}
              </button>
            </div>

            {selectedTags.length > 0 && !showTags && (
              <div className="flex flex-wrap gap-1.5">
                {selectedTags.map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => toggleReviewTag(tag)}
                    title="Etiketi kaldır"
                    className="sv-chip-accent inline-flex items-center gap-1 min-h-8 px-2.5 rounded-lg text-[10.5px] font-bold"
                  >
                    <Check size={11} strokeWidth={3} /> {tag}
                  </button>
                ))}
              </div>
            )}

            {showTags && (
              <div className="space-y-2 animate-fade-in">
                {positiveTags.length > 0 && (
                  <div>
                    <div className="flex items-center gap-1.5 mb-1">
                      <ThumbsUp size={12} className="text-emerald-400" />
                      <span className="text-[10.5px] font-black uppercase tracking-wider text-emerald-400">Övgü Yorumları</span>
                    </div>
                    <div className="flex gap-1.5 overflow-x-auto pb-1 no-scrollbar">
                      {positiveTags.map((tag) => {
                        const isSelected = selectedTags.includes(tag);
                        return (
                          <button
                            key={tag}
                            type="button"
                            aria-pressed={isSelected}
                            onClick={() => toggleReviewTag(tag)}
                            className={`flex-shrink-0 text-[11px] font-bold px-2.5 min-h-9 rounded-xl border transition-all flex items-center gap-1 ${
                              isSelected
                                ? 'bg-emerald-500 text-white border-emerald-400'
                                : 'sv-chip'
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
                    <div className="flex items-center gap-1.5 mb-1">
                      <Frown size={12} className="text-red-400" />
                      <span className="text-[10.5px] font-black uppercase tracking-wider text-red-400">Eleştiriler</span>
                    </div>
                    <div className="flex gap-1.5 overflow-x-auto pb-1 no-scrollbar">
                      {negativeTags.map((tag) => {
                        const isSelected = selectedTags.includes(tag);
                        return (
                          <button
                            key={tag}
                            type="button"
                            aria-pressed={isSelected}
                            onClick={() => toggleReviewTag(tag)}
                            className={`flex-shrink-0 text-[11px] font-bold px-2.5 min-h-9 rounded-xl border transition-all flex items-center gap-1 ${
                              isSelected
                                ? 'bg-red-500 text-white border-red-400'
                                : 'sv-chip'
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
            )}
          </div>

          {/* KİŞİSEL İNCELEME NOTU */}
          <div className="space-y-1.5 pt-2.5 border-t sv-line">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="rating-note" className="sv-muted text-[11px] sm:text-xs font-black uppercase tracking-wider flex items-center gap-1.5 min-w-0">
                <StickyNote size={13} className="sv-accent shrink-0" /> Eleştirmen Notun
              </label>
              <button
                type="button"
                aria-pressed={isSpoiler}
                onClick={() => setIsSpoiler(!isSpoiler)}
                className={`inline-flex items-center gap-1 px-2.5 min-h-8 rounded-full border text-[10px] sm:text-[11px] font-bold transition-all shrink-0 ${
                  isSpoiler
                    ? 'bg-red-500/15 border-red-500/45 text-red-400'
                    : 'sv-chip'
                }`}
              >
                <ShieldAlert size={12} />
                {isSpoiler ? 'Spoiler İçeriyor' : 'Spoiler Yok'}
                {isSpoiler && <Check size={11} strokeWidth={3} />}
              </button>
            </div>
            <textarea
              id="rating-note"
              ref={noteRef}
              defaultValue={note}
              onChange={(e) => setNote(e.target.value)}
              rows={2}
              placeholder="Bu yapım hakkında ne düşündün? (Ağda arkadaşların da görecek...)"
              className="sv-chip w-full rounded-2xl p-3 text-xs sm:text-sm sv-text placeholder:opacity-60 focus:outline-none focus:ring-1 focus:ring-[var(--color-1)] transition-all resize-none"
            />
          </div>
          </>
          )}
        </div>
        </div>

        {/* ALT KAYDET BUTONU — yalnızca puanlama adımında */}
        {phase === 'rate' && (
          <div className="relative z-10 p-2.5 sm:p-5 border-t sv-line flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="sv-btn-ghost px-2.5 sm:px-4 min-h-10 sm:min-h-11 rounded-xl font-bold text-[10.5px] sm:text-sm transition-colors shrink-0"
            >
              İptal
            </button>
            {canTogglePastWatch && (
              <button
                type="button"
                aria-pressed={isPastWatch}
                onClick={() => setIsPastWatch(!isPastWatch)}
                title="Önceden izlediysen işaretle; güncel seriyi ve istatistikleri değiştirmez."
                className={`inline-flex items-center justify-center gap-1 px-2 sm:px-2.5 min-h-10 sm:min-h-11 rounded-xl border text-[9.5px] sm:text-[11px] font-bold transition-all shrink-0 whitespace-nowrap ${
                  isPastWatch ? 'sv-chip-on' : 'sv-chip'
                }`}
              >
                <History size={11} className="sm:hidden" />
                <History size={13} className="hidden sm:block" />
                Önceden İzlendi
                {isPastWatch && <Check size={11} strokeWidth={3} />}
              </button>
            )}
            <button
              type="button"
              onClick={handleSubmit}
              data-tutorial="rating-submit"
              className="sv-btn-accent flex-1 min-w-0 px-2.5 sm:px-4 min-h-10 sm:min-h-11 rounded-xl font-black text-[10.5px] sm:text-sm transition-all flex items-center justify-center gap-1.5 active:scale-[0.99]"
            >
              <Check size={14} strokeWidth={3} className="shrink-0" />
              <span className="truncate">{rating.toFixed(1)} Puanla ve Kaydet</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

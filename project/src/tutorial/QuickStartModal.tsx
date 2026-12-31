import { useEffect, useRef, useState } from 'react';
import {
  Film,
  Clapperboard,
  Gauge,
  Star,
  FileSignature,
  Users,
  ArrowRight,
  ArrowLeft,
  Check,
  Sparkles,
  Plus,
  Minus,
} from 'lucide-react';
import { useTutorial } from '../context/TutorialContext';
import Sini, { type SiniMood } from './Sini';

/**
 * İlk açılış — Sini eşliğinde hızlı başlangıç turu + sandbox film ekleme/puanlama.
 * Hiçbir adım AppContext'e dokunmaz: kütüphane, geçmiş, XP, Coin ve istatistikler
 * tamamen değişmeden kalır. Tamamlanınca quickStartDone kalıcı olur ve sıradaki
 * "Tutorial ister misin?" penceresi açılır.
 */

interface SlideDef {
  icon: typeof Film;
  title: string;
  text: string;
  mood: SiniMood;
  accent: string;
}

const SLIDES: SlideDef[] = [
  {
    icon: Film,
    title: 'Kütüphanen tek yerde',
    text: 'Filmlerini ve dizilerini ekle; izlediklerini puanla, koleksiyonlara ayır. Her şey kendi cihazında ve hesabında düzenli kalır.',
    mood: 'happy',
    accent: 'from-amber-500/25 to-orange-500/5',
  },
  {
    icon: Gauge,
    title: 'Canlı sayaçlar',
    text: 'Seviye, XP, SineCoin ve günlük serin Ana Sayfa kartında canlı görünür. Her film ve bölüm seni bir sonraki hedefe taşır.',
    mood: 'talk',
    accent: 'from-sky-500/25 to-blue-500/5',
  },
  {
    icon: Star,
    title: 'Puanlama ve Sinema DNA’sı',
    text: 'Filmleri 1–10 arası puanla, etiketlerle zevkini kaydet. Sinema DNA’sı ve Puan Düellosu tercihlerini netleştirir.',
    mood: 'happy',
    accent: 'from-violet-500/25 to-fuchsia-500/5',
  },
  {
    icon: FileSignature,
    title: 'Sezon Kontratları',
    text: 'Kontratları kabul et, görevleri tamamla; XP ve SineCoin kazan. Pazardan kozmetikler ve koleksiyon kartları al.',
    mood: 'talk',
    accent: 'from-emerald-500/25 to-teal-500/5',
  },
  {
    icon: Users,
    title: 'Sinevia Ağı',
    text: 'Arkadaşlarını ekle, izlediklerini ve puanlarını takip et; zevkine güvendiğin kişilerden öneriler al.',
    mood: 'happy',
    accent: 'from-rose-500/25 to-red-500/5',
  },
];

interface DemoMovie {
  id: string;
  title: string;
  year: number;
  genre: string;
  runtime: number;
  gradient: string;
}

const DEMO_MOVIES: DemoMovie[] = [
  { id: 'demo-1', title: 'Yıldızlararası Yolculuk', year: 2014, genre: 'Bilim Kurgu', runtime: 169, gradient: 'linear-gradient(160deg,#1e3a8a,#0f172a 70%)' },
  { id: 'demo-2', title: 'Altın Saat', year: 2021, genre: 'Dram', runtime: 112, gradient: 'linear-gradient(160deg,#92400e,#1c1917 70%)' },
  { id: 'demo-3', title: 'Gece Nöbeti', year: 2019, genre: 'Gerilim', runtime: 98, gradient: 'linear-gradient(160deg,#4c1d95,#111827 70%)' },
  { id: 'demo-4', title: 'Küçük Kasaba', year: 2023, genre: 'Komedi', runtime: 104, gradient: 'linear-gradient(160deg,#065f46,#111827 70%)' },
];

type Stage = 'tour' | 'pick' | 'rate' | 'done';

export default function QuickStartModal() {
  const { completeQuickStart } = useTutorial();
  const [stage, setStage] = useState<Stage>('tour');
  const [slide, setSlide] = useState(0);
  const [demoId, setDemoId] = useState<string | null>(null);
  const [score, setScore] = useState(7.5);
  const primaryRef = useRef<HTMLButtonElement | null>(null);

  const activeSlide = SLIDES[slide];
  const demo = DEMO_MOVIES.find((m) => m.id === demoId) ?? null;

  useEffect(() => {
    primaryRef.current?.focus();
  }, [stage, slide]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        completeQuickStart();
        return;
      }
      if (stage === 'tour') {
        if (e.key === 'ArrowRight') setSlide((s) => Math.min(SLIDES.length - 1, s + 1));
        if (e.key === 'ArrowLeft') setSlide((s) => Math.max(0, s - 1));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [stage, completeQuickStart]);

  const titleId = 'quickstart-title';
  const roundScore = (n: number) => Math.min(10, Math.max(1, Math.round(n * 2) / 2));

  return (
    <div
      className="qs-overlay fixed inset-0 z-[330] flex items-center justify-center p-3 sm:p-4 animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
    >
      <div className="qs-surface relative w-full max-w-lg overflow-hidden rounded-[1.75rem] shadow-[0_30px_100px_-30px_rgba(0,0,0,.75)] flex flex-col max-h-[calc(100dvh-1.5rem)]">
        <div className="qs-hairline h-px w-full flex-shrink-0" />

        <div className="relative flex-1 min-h-0 overflow-y-auto custom-scrollbar">
          {stage === 'tour' && (
            <>
              <div className="flex items-start justify-between gap-3 px-4 sm:px-6 pt-3.5 sm:pt-5">
                <div className="min-w-0">
                  <p className="qs-kicker text-[10.5px] font-black uppercase tracking-[0.18em]">
                    Hızlı Başlangıç · {slide + 1}/{SLIDES.length}
                  </p>
                  <h2 id={titleId} className="qs-title mt-1 text-lg sm:text-xl font-black tracking-tight">
                    {activeSlide.title}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={completeQuickStart}
                  className="qs-text-muted flex-shrink-0 rounded-full px-3 min-h-10 text-[12px] font-bold transition-colors hover:text-[var(--text-main)]"
                >
                  Atla
                </button>
              </div>

              <div key={slide} className="qs-slide px-4 sm:px-6 pt-3 sm:pt-4 pb-2">
                <div className={`qs-illustration relative min-h-[148px] sm:min-h-[210px] rounded-2xl border overflow-hidden bg-gradient-to-br ${activeSlide.accent}`}>
                  <div className="absolute inset-0 qs-grid opacity-40" aria-hidden="true" />
                  <div className="relative flex items-center justify-between gap-4 h-full px-4 sm:px-6 py-4">
                    <div className="flex-1 min-w-0">
                      <span className="qs-icon-badge inline-flex items-center justify-center w-11 h-11 rounded-xl border">
                        <activeSlide.icon size={20} strokeWidth={2.2} />
                      </span>
                      <p className="qs-text mt-3 text-[13px] sm:text-sm leading-relaxed max-w-[22rem]">
                        {activeSlide.text}
                      </p>
                    </div>
                    <div className="flex-shrink-0">
                      <Sini size={96} mood={activeSlide.mood} />
                    </div>
                  </div>
                  <div className="qs-scan" aria-hidden="true" />
                </div>
              </div>

              <div className="flex items-center justify-center gap-1.5 py-2 sm:py-3" aria-hidden="true">
                {SLIDES.map((_, i) => (
                  <span
                    key={i}
                    className={`h-1.5 rounded-full transition-all duration-300 ${i === slide ? 'w-6 qs-dot-active' : 'w-1.5 qs-dot'}`}
                  />
                ))}
              </div>
            </>
          )}

          {stage === 'pick' && (
            <div className="px-4 sm:px-6 pt-3.5 sm:pt-5 pb-2">
              <p className="qs-kicker text-[10.5px] font-black uppercase tracking-[0.18em]">Formalite · 1/2</p>
              <h2 id={titleId} className="qs-title mt-1 text-lg sm:text-xl font-black tracking-tight">
                Bir film seç ve kütüphanene ekle
              </h2>
              <p className="qs-text-muted mt-1 text-[12.5px] leading-relaxed">
                Bu sadece bir deneme: seçtiğin film kaydedilmez, puanın da hiçbir yere yazılmaz.
              </p>

              <div className="mt-4 grid grid-cols-2 gap-2.5" role="list" aria-label="Demo filmler">
                {DEMO_MOVIES.map((m) => {
                  const selected = demoId === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      role="listitem"
                      aria-pressed={selected}
                      onClick={() => setDemoId(m.id)}
                      className={`qs-demo-card group text-left rounded-2xl border p-2.5 transition-all min-h-[112px] sm:min-h-[132px] flex gap-2.5 items-stretch ${selected ? 'qs-demo-card-selected' : ''}`}
                    >
                      <span
                        className="w-12 rounded-xl flex-shrink-0 flex items-end justify-center pb-1.5 overflow-hidden"
                        style={{ background: m.gradient }}
                        aria-hidden="true"
                      >
                        <Clapperboard size={16} className="text-white/75" />
                      </span>
                      <span className="min-w-0 flex-1 flex flex-col">
                        <span className="qs-title text-[12.5px] font-extrabold leading-tight break-words">{m.title}</span>
                        <span className="qs-text-muted mt-1 text-[10.5px] font-bold">
                          {m.year} · {m.runtime} dk
                        </span>
                        <span className="qs-text-muted mt-0.5 text-[10.5px]">{m.genre}</span>
                        <span className={`mt-auto self-start inline-flex items-center gap-1 text-[10.5px] font-black ${selected ? 'qs-accent-text' : 'qs-text-muted'}`}>
                          {selected ? <><Check size={12} /> Seçildi</> : 'Seç'}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {stage === 'rate' && demo && (
            <div className="px-4 sm:px-6 pt-3.5 sm:pt-5 pb-2">
              <p className="qs-kicker text-[10.5px] font-black uppercase tracking-[0.18em]">Formalite · 2/2</p>
              <h2 id={titleId} className="qs-title mt-1 text-lg sm:text-xl font-black tracking-tight">
                Şimdi de puanla
              </h2>
              <div className="qs-demo-picked mt-3 flex items-center gap-3 rounded-2xl border p-3">
                <span className="w-12 h-16 rounded-xl flex-shrink-0 flex items-end justify-center pb-1.5" style={{ background: demo.gradient }} aria-hidden="true">
                  <Clapperboard size={16} className="text-white/75" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="qs-title text-sm font-extrabold leading-tight">{demo.title}</p>
                  <p className="qs-text-muted text-[11px] font-bold mt-0.5">{demo.year} · {demo.genre} · {demo.runtime} dk</p>
                  <p className="qs-text-muted text-[10.5px] mt-1">Listende <span className="font-black">Künye</span> olarak görünecek.</p>
                </div>
              </div>

              <div className="qs-score-panel mt-3 rounded-2xl border p-3.5">
                <div className="flex items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => setScore((s) => roundScore(s - 0.5))}
                    disabled={score <= 1}
                    aria-label="Puanı yarım puan düşür"
                    className="qs-step-btn inline-flex items-center justify-center w-11 h-11 rounded-xl border disabled:opacity-40"
                  >
                    <Minus size={18} />
                  </button>
                  <div className="text-center">
                    <p className="qs-score-value text-4xl font-black tabular-nums leading-none">{score.toFixed(1)}</p>
                    <p className="qs-text-muted text-[10.5px] font-bold mt-1">/ 10</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setScore((s) => roundScore(s + 0.5))}
                    disabled={score >= 10}
                    aria-label="Puanı yarım puan artır"
                    className="qs-step-btn inline-flex items-center justify-center w-11 h-11 rounded-xl border disabled:opacity-40"
                  >
                    <Plus size={18} />
                  </button>
                </div>
                <input
                  type="range"
                  min={1}
                  max={10}
                  step={0.5}
                  value={score}
                  onChange={(e) => setScore(roundScore(Number(e.target.value)))}
                  aria-label="Film puanı"
                  aria-valuetext={`${score.toFixed(1)} / 10`}
                  className="qs-range mt-3 w-full"
                />
                <div className="qs-text-muted flex justify-between text-[10px] font-bold mt-1" aria-hidden="true">
                  <span>1</span><span>5</span><span>10</span>
                </div>
              </div>
            </div>
          )}

          {stage === 'done' && demo && (
            <div className="px-5 sm:px-6 pt-6 pb-3 text-center">
              <div className="qs-success-ring mx-auto flex items-center justify-center w-16 h-16 rounded-2xl border">
                <Sparkles size={26} />
              </div>
              <p className="qs-kicker mt-3 text-[10.5px] font-black uppercase tracking-[0.18em]">Formalite tamamlandı</p>
              <h2 id={titleId} className="qs-title mt-1 text-lg sm:text-xl font-black tracking-tight">
                Harika! İlk filmini böyle ekleyip puanlayacaksın
              </h2>
              <p className="qs-text-muted mt-2 text-[12.5px] leading-relaxed">
                <span className="font-extrabold">{demo.title}</span> filmine {score.toFixed(1)} puan verdin.
                Bu gerçek bir kayıt değildi; kütüphanen ve istatistiklerin olduğu gibi kaldı.
              </p>
              <div className="qs-demo-picked mt-4 flex items-center gap-3 rounded-2xl border p-3 text-left">
                <span className="w-11 h-14 rounded-xl flex-shrink-0 flex items-end justify-center pb-1.5" style={{ background: demo.gradient }} aria-hidden="true">
                  <Clapperboard size={15} className="text-white/75" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="qs-title text-[12.5px] font-extrabold leading-tight">{demo.title}</p>
                  <p className="qs-text-muted text-[10.5px] font-bold mt-0.5">Deneme kaydı · kaydedilmedi</p>
                </div>
                <span className="qs-score-chip rounded-xl px-2.5 py-1.5 text-sm font-black tabular-nums">{score.toFixed(1)}</span>
              </div>
            </div>
          )}
        </div>

        <div className="qs-footer flex-shrink-0 border-t px-5 sm:px-6 py-3.5">
          {stage === 'tour' && (
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setSlide((s) => Math.max(0, s - 1))}
                disabled={slide === 0}
                className="qs-ghost-btn inline-flex items-center justify-center gap-1.5 min-h-11 px-4 rounded-xl border text-[12.5px] font-extrabold disabled:opacity-40"
              >
                <ArrowLeft size={15} /> Geri
              </button>
              <button
                ref={primaryRef}
                type="button"
                onClick={() => {
                  if (slide < SLIDES.length - 1) setSlide((s) => s + 1);
                  else setStage('pick');
                }}
                className="qs-primary-btn flex-1 inline-flex items-center justify-center gap-1.5 min-h-11 px-4 rounded-xl text-[13px] font-black"
              >
                {slide < SLIDES.length - 1 ? 'İleri' : 'Denemeye Başla'} <ArrowRight size={15} />
              </button>
            </div>
          )}

          {stage === 'pick' && (
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setStage('tour')}
                className="qs-ghost-btn inline-flex items-center justify-center min-h-11 px-4 rounded-xl border text-[12.5px] font-extrabold"
              >
                Geri
              </button>
              <button
                ref={primaryRef}
                type="button"
                disabled={!demo}
                onClick={() => setStage('rate')}
                className="qs-primary-btn flex-1 inline-flex items-center justify-center gap-1.5 min-h-11 px-4 rounded-xl text-[13px] font-black disabled:opacity-45"
              >
                Puanlamaya Geç <ArrowRight size={15} />
              </button>
            </div>
          )}

          {stage === 'rate' && (
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setStage('pick')}
                className="qs-ghost-btn inline-flex items-center justify-center min-h-11 px-4 rounded-xl border text-[12.5px] font-extrabold"
              >
                Geri
              </button>
              <button
                ref={primaryRef}
                type="button"
                onClick={() => setStage('done')}
                className="qs-primary-btn flex-1 inline-flex items-center justify-center gap-1.5 min-h-11 px-4 rounded-xl text-[13px] font-black"
              >
                Puanla ve Gör <Check size={15} />
              </button>
            </div>
          )}

          {stage === 'done' && (
            <button
              ref={primaryRef}
              type="button"
              onClick={completeQuickStart}
              className="qs-primary-btn w-full inline-flex items-center justify-center gap-1.5 min-h-11 px-4 rounded-xl text-[13px] font-black"
            >
              Devam Et <ArrowRight size={15} />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

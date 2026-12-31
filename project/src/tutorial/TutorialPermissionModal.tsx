import { useState } from 'react';
import { GraduationCap, Sparkles, Check, Compass, BookOpen, Settings } from 'lucide-react';
import { useTutorial } from '../context/TutorialContext';
import Sini from './Sini';

/**
 * İlk açılış izni — "Tutorial ister misin?".
 *
 * - "Evet" → karşılama turu + akademi normal akışla başlar.
 * - "Hayır" → hiçbir tutorial başlamaz; kullanıcıya Tutorial Merkezi'ne
 *   nereden ulaşacağı bilgisi gösterilir ve ancak onaylayınca kapanır.
 *
 * Not: Bu modal yalnızca `permissionAsked === false` iken render edilir.
 */
export default function TutorialPermissionModal() {
  const { answerPermission } = useTutorial();
  const [declined, setDeclined] = useState(false);

  if (declined) {
    return (
      <div
        className="fixed inset-0 z-[310] flex items-center justify-center p-3 sm:p-4 sv-modal-scrim animate-fade-in"
        role="dialog"
        aria-modal="true"
        aria-labelledby="tutorial-declined-title"
      >
        <div className="sv-modal-surface relative w-full max-w-md overflow-hidden rounded-[2rem] animate-fade-in">
          <div className="sv-modal-hairline h-px w-full" />
          <span className="pointer-events-none absolute -top-14 -right-14 w-40 h-40 rounded-full bg-[color:var(--color-1)] opacity-15 blur-3xl" />

          <div className="relative flex items-start gap-3 px-4 sm:px-6 pt-4 sm:pt-5 pb-3">
            <div className="relative flex-shrink-0">
              <span className="absolute inset-0 rounded-2xl bg-[color:var(--color-1)] opacity-20 blur-lg" />
              <div className="relative rounded-2xl border border-[color:var(--line-2)] bg-[color:var(--surface,var(--bg-base))] p-1.5">
                <Sini size={48} mood="talk" showGlow={false} />
              </div>
            </div>
            <div className="flex-1 min-w-0">
              <h2 id="tutorial-declined-title" className="sv-text text-base font-black flex items-center gap-2">
                <Compass size={16} className="sv-accent" />
                Sorun değil!
              </h2>
              <p className="sv-muted text-[12px] mt-1 leading-snug">
                Tutorialleri şimdi göstermeyeceğim. Sinevia'yı dilediğin gibi keşfedebilirsin.
              </p>
            </div>
          </div>

          <div className="relative px-4 sm:px-6 pb-4 sm:pb-5">
            <div className="sv-panel rounded-2xl p-3.5 space-y-2.5">
              <p className="sv-text text-[12px] font-bold flex items-center gap-2">
                <BookOpen size={14} className="sv-accent flex-shrink-0" />
                Tutoriallere istediğin zaman ulaşabilirsin:
              </p>
              <div className="flex items-start gap-2 text-[11px] text-ink-300 leading-snug">
                <Settings size={13} className="sv-muted flex-shrink-0 mt-0.5" />
                <span>
                  Menüdeki <span className="font-black sv-accent">Tutorial Merkezi</span> bölümünü aç.
                  Karşılama turu, sayfa turları ve Sinevia Akademisi'ni oradan başlatabilirsin.
                </span>
              </div>
              <div className="flex items-start gap-2 text-[11px] sv-muted leading-snug">
                <GraduationCap size={13} className="flex-shrink-0 mt-0.5" />
                <span>Mobilde aynı bölüm üstteki/menüdeki menü düğmesindedir.</span>
              </div>
            </div>

            <button
              onClick={() => answerPermission(false)}
              className="sv-btn-accent mt-4 min-h-11 w-full rounded-xl px-4 py-2.5 text-sm font-black transition-all active:scale-95"
            >
              Anladım, devam et
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className="fixed inset-0 z-[310] flex items-center justify-center p-3 sm:p-4 sv-modal-scrim animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="tutorial-permission-title"
    >
      <div className="sv-modal-surface relative w-full max-w-md overflow-hidden rounded-[2rem] animate-fade-in">
        <div className="sv-modal-hairline h-px w-full" />
        <span className="pointer-events-none absolute -top-14 -right-14 w-40 h-40 rounded-full bg-[color:var(--color-1)] opacity-20 blur-3xl" />
        <span className="pointer-events-none absolute -bottom-16 -left-16 w-44 h-44 rounded-full bg-[color:var(--color-2)] opacity-15 blur-3xl" />

        <div className="relative flex items-start gap-3 px-4 sm:px-6 pt-4 sm:pt-5 pb-3">
          <div className="relative flex-shrink-0">
            <span className="absolute inset-0 rounded-2xl bg-[color:var(--color-1)] opacity-25 blur-lg" />
            <div className="relative rounded-2xl border border-[color:var(--line-2)] bg-[color:var(--surface,var(--bg-base))] p-1.5">
              <Sini size={52} mood="happy" showGlow={false} />
            </div>
          </div>
          <div className="flex-1 min-w-0">
            <h2
              id="tutorial-permission-title"
              className="sv-text text-base sm:text-lg font-black flex items-center gap-2"
            >
              <Sparkles size={16} className="sv-accent" />
              Merhaba, ben Sini!
            </h2>
            <p className="sv-muted text-[12px] mt-1 leading-snug">
              Sinevia'yı adım adım tanıtmamı ister misin? Kısa turlar ve gerçek görevlerle
              her köşeyi birlikte keşfederiz.
            </p>
          </div>
        </div>

        <div className="relative px-5 sm:px-6 pb-5">
          <ul className="sv-panel rounded-2xl p-3.5 space-y-2 text-[11px] text-ink-300">
            <li className="flex items-start gap-2">
              <Check size={13} className="text-emerald-400 flex-shrink-0 mt-0.5" />
              Karşılama turu ve her sayfanın kısa tanıtımı
            </li>
            <li className="flex items-start gap-2">
              <Check size={13} className="text-emerald-400 flex-shrink-0 mt-0.5" />
              Sinevia Akademisi: 13 gerçek görevle yaparak öğrenme
            </li>
            <li className="flex items-start gap-2">
              <Check size={13} className="text-emerald-400 flex-shrink-0 mt-0.5" />
              İstediğin an atlayabilir, sonra Tutorial Merkezi'nden tekrar başlatabilirsin
            </li>
          </ul>

          <div className="mt-4 flex flex-col sm:flex-row gap-2.5">
            <button
              onClick={() => answerPermission(true)}
              className="sv-btn-accent min-h-11 flex-1 rounded-xl px-4 py-2.5 text-sm font-black transition-all active:scale-95"
            >
              Evet, göster
            </button>
            <button
              onClick={() => setDeclined(true)}
              className="sv-btn-ghost min-h-11 flex-1 rounded-xl px-4 py-2.5 text-sm font-black transition-colors active:scale-95"
            >
              Hayır, kendim keşfederim
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

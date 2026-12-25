import { useMemo, useState } from 'react';
import { AlertTriangle, Archive, Download, Star, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useDialogA11y } from '../hooks/useDialogA11y';
import { getArchivableHistoryPreview } from '../lib/historyArchive';
import { ratingBgClass } from '../lib/utils';

interface HistoryArchiveModalProps {
  /** 'snooze' = kullanıcı erteledi; 'done' = arşivleme tamamlandı. */
  onClose: (reason?: 'snooze' | 'done') => void;
}

/**
 * 1 yaşından eski geçmiş kayıtlarını özet arşive taşımadan önce onay ister.
 * Ayrıntılı kayıtlar silineceği için tam JSON yedeği indirmek zorunludur.
 */
export default function HistoryArchiveModal({ onClose }: HistoryArchiveModalProps) {
  const { data, exportData, archiveHistory } = useApp();
  const [backedUp, setBackedUp] = useState(false);
  const [busy, setBusy] = useState(false);
  const dialogRef = useDialogA11y<HTMLDivElement>(() => onClose('snooze'));

  const preview = useMemo(
    () => getArchivableHistoryPreview(data.history),
    [data.history],
  );

  const handleArchive = () => {
    if (!backedUp || busy) return;
    setBusy(true);
    const archived = archiveHistory();
    setBusy(false);
    if (archived > 0) onClose('done');
  };

  return (
    <div className="fixed inset-0 z-[450] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="history-archive-title"
        tabIndex={-1}
        className="w-full max-w-lg rounded-2xl border border-white/10 bg-[#12141c] p-6 shadow-2xl outline-none max-h-[90vh] overflow-y-auto"
      >
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-500/15 text-amber-300">
              <Archive size={22} />
            </span>
            <div>
              <h2 id="history-archive-title" className="text-lg font-semibold text-white">Geçmişi arşivle</h2>
              <p className="text-xs text-ink-400">Yıllık bakım · özet istatistikler korunur</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onClose('snooze')}
            className="rounded-lg p-1 text-ink-400 transition hover:bg-white/5 hover:text-white"
            aria-label="Kapat"
          >
            <X size={18} />
          </button>
        </div>

        <div className="mt-5 rounded-xl border border-white/10 bg-white/[0.03] p-4 text-sm text-ink-300">
          <p>
            <strong className="text-white">{preview.count}</strong> adet 1 yaşından eski kayıt
            özet arşive taşınacak. İstatistikler, tür/puan dağılımı, Wrapped yılları ve başarım
            ilerlemesi korunur; ancak eski kayıtların notları ve tek tek ayrıntıları geçmiş
            listesinde görünmez.
          </p>
          {preview.oldest && (
            <p className="mt-2 text-xs text-ink-400">
              En eski kayıt: {new Date(preview.oldest).toLocaleDateString('tr-TR')}
            </p>
          )}

          {preview.years.length > 0 && (
            <div className="mt-3 border-t border-white/10 pt-3">
              <p className="text-[10px] font-bold uppercase tracking-wider text-ink-500">
                Yıllara göre kayıtlar
              </p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {preview.years.map((entry) => (
                  <span
                    key={entry.year}
                    className="rounded-lg border border-white/10 bg-white/5 px-2 py-1 text-[11px] font-medium text-ink-200"
                  >
                    {entry.year} · {entry.count} kayıt
                  </span>
                ))}
              </div>
            </div>
          )}

          {preview.topRated.length > 0 && (
            <div className="mt-3 border-t border-white/10 pt-3">
              <p className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-ink-500">
                <Star size={10} /> En yüksek puanlılar
              </p>
              <ul className="mt-1.5 space-y-1.5">
                {preview.topRated.map((item) => (
                  <li key={item.id} className="flex items-center justify-between gap-2 text-xs">
                    <span className="truncate text-ink-200">{item.title}</span>
                    <span className="flex shrink-0 items-center gap-2">
                      <span className="text-[10px] text-ink-500">
                        {new Date(item.watchedAt).toLocaleDateString('tr-TR')}
                      </span>
                      <span className={`rounded-md px-1.5 py-0.5 text-[10px] font-black ${ratingBgClass(item.rating)}`}>
                        {item.rating}
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
              <p className="mt-2 text-[10px] text-ink-500">
                Toplam {preview.count} kayıt arşive taşınacak; {preview.topRated.length} yüksek puanlı kayıt önizlemede.
              </p>
            </div>
          )}
        </div>

        <div className="mt-4 flex items-start gap-3 rounded-xl border border-amber-500/25 bg-amber-500/10 p-4 text-xs text-amber-100/90">
          <AlertTriangle size={18} className="mt-0.5 shrink-0 text-amber-300" />
          <p>
            Bu işlem geri alınamaz. Devam etmeden önce tam yedeğinizi indirin. Tüm cihazların
            güncel sürümde olduğundan emin olun; eski sürümler arşivlenen kayıtları yeniden
            gönderebilir.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            exportData();
            setBackedUp(true);
          }}
          className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/5 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-white/10"
        >
          <Download size={16} />
          {backedUp ? 'Tam yedeği tekrar indir (JSON)' : 'Tam yedeği indir (JSON)'}
        </button>

        <p className="mt-3 text-[11px] leading-relaxed text-ink-400">
          Arşivleme yalnızca tam yedeği indirdikten sonra etkinleşir. Yedek dosyası tüm
          kütüphaneyi ve geçmiş ayrıntılarını içerir.
        </p>

        <div className="mt-5 flex gap-2">
          <button
            type="button"
            onClick={() => onClose('snooze')}
            className="flex-1 rounded-xl border border-white/10 px-4 py-2.5 text-sm font-medium text-ink-300 transition hover:bg-white/5 hover:text-white"
          >
            Şimdi değil
          </button>
          <button
            type="button"
            disabled={!backedUp || busy || preview.count === 0}
            onClick={handleArchive}
            className="flex-1 rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-black transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {busy ? 'Arşivleniyor…' : `${preview.count} kaydı arşivle`}
          </button>
        </div>

        <p className="mt-3 text-center text-[11px] text-ink-500">
          "Şimdi değil" seçerseniz bu pencere bir daha otomatik açılmaz. Ayarlar → Geçmiş
          Arşivi bölümünden dilediğiniz zaman ulaşabilirsiniz.
        </p>

        {preview.count === 0 && (
          <p className="mt-2 text-center text-xs text-ink-400">Arşivlenecek eski kayıt yok.</p>
        )}
      </div>
    </div>
  );
}

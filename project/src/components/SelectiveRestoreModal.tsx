import { useState } from 'react';
import { DatabaseBackup, ShieldCheck, X } from 'lucide-react';
import { useDialogA11y } from '../hooks/useDialogA11y';
import {
  BACKUP_RESTORE_SECTIONS,
  type BackupRestorePreview,
  type BackupRestoreSection,
} from '../lib/appBackup';

interface SelectiveRestoreModalProps {
  preview: BackupRestorePreview;
  fileName?: string;
  onConfirm: (sections: BackupRestoreSection[]) => void;
  onCancel: () => void;
}

/**
 * Yedekten seçici geri yükleme (v5.8).
 * Kullanıcı yalnızca istediği bölümleri seçer; mevcut kayıtlar silinmez,
 * seçilen bölümler güvenli biçimde birleştirilir.
 */
export default function SelectiveRestoreModal({
  preview,
  fileName,
  onConfirm,
  onCancel,
}: SelectiveRestoreModalProps) {
  const [selected, setSelected] = useState<Set<BackupRestoreSection>>(
    () => new Set(BACKUP_RESTORE_SECTIONS.filter((section) => {
      const item = preview.sections.find((entry) => entry.id === section.id);
      return (item?.count ?? 0) > 0;
    }).map((section) => section.id)),
  );
  const dialogRef = useDialogA11y<HTMLDivElement>(onCancel);

  const toggle = (id: BackupRestoreSection) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };

  const chosen = BACKUP_RESTORE_SECTIONS.filter((section) => selected.has(section.id));

  return (
    <div className="fixed inset-0 z-[460] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="selective-restore-title"
        tabIndex={-1}
        className="w-full max-w-lg rounded-2xl border border-white/10 bg-[#12141c] p-6 shadow-2xl outline-none"
      >
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-300">
              <DatabaseBackup size={22} />
            </span>
            <div>
              <h2 id="selective-restore-title" className="text-lg font-semibold text-white">
                Yedekten seçici geri yükle
              </h2>
              <p className="text-xs text-ink-400">
                {fileName ? `${fileName} · ` : ''}{preview.total} kayıt bulundu
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg p-1 text-ink-400 transition hover:bg-white/5 hover:text-white"
            aria-label="Kapat"
          >
            <X size={18} />
          </button>
        </div>

        <p className="mt-4 text-xs leading-relaxed text-ink-400">
          Geri yüklemek istediğiniz bölümleri seçin. Mevcut kayıtlarınız silinmez; yalnızca
          yedekte bulunup cihazınızda olmayan kayıtlar eklenir, aynı kimlikli kayıtlarda mevcut
          verileriniz korunur.
        </p>

        <div className="mt-4 space-y-2">
          {preview.sections.map((section) => {
            const disabled = section.count === 0;
            const checked = selected.has(section.id);
            return (
              <label
                key={section.id}
                className={`flex items-center justify-between gap-3 rounded-xl border p-3 text-sm transition ${
                  disabled
                    ? 'cursor-not-allowed border-white/5 opacity-40'
                    : 'cursor-pointer border-white/10 bg-white/[0.03] hover:bg-white/[0.06]'
                }`}
              >
                <span className="flex items-center gap-3">
                  <input
                    type="checkbox"
                    checked={checked}
                    disabled={disabled}
                    onChange={() => toggle(section.id)}
                    className="h-4 w-4 accent-emerald-500"
                  />
                  <span className="font-medium text-white">{section.label}</span>
                </span>
                <span className="text-xs text-ink-400">
                  {section.id === 'settings'
                    ? `${section.count} ayar alanı`
                    : `${section.count} kayıt`}
                </span>
              </label>
            );
          })}
        </div>

        <div className="mt-4 flex items-start gap-3 rounded-xl border border-emerald-500/25 bg-emerald-500/10 p-3 text-[11px] leading-relaxed text-emerald-100/90">
          <ShieldCheck size={16} className="mt-0.5 shrink-0 text-emerald-300" />
          <p>
            Güvenli birleştirme: filmler, diziler ve geçmiş yalnızca eklenir; hiçbir kayıt
            silinmez veya üzerine yazılmaz. Ayarlar seçildiyse yedekteki ayar değerleri uygulanır.
          </p>
        </div>

        <div className="mt-5 flex gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="flex-1 rounded-xl border border-white/10 px-4 py-2.5 text-sm font-medium text-ink-300 transition hover:bg-white/5 hover:text-white"
          >
            Vazgeç
          </button>
          <button
            type="button"
            disabled={chosen.length === 0}
            onClick={() => onConfirm(chosen.map((section) => section.id))}
            className="flex-1 rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-black transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {chosen.length > 0 ? `Seçilen ${chosen.length} bölümü birleştir` : 'Bölüm seçin'}
          </button>
        </div>
      </div>
    </div>
  );
}

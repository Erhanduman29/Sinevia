import { useEffect, useRef, useState } from 'react';
import { CloudOff, WifiOff, X } from 'lucide-react';
import { useNetworkAuth } from '../context/NetworkAuthContext';
import { useApp } from '../context/AppContext';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

const DISMISS_KEY = 'sinevia_local_strip_dismissed';

/**
 * Bağlantı ve yerel çalışma durumu için ince, tek satırlık şerit.
 * - Çevrimdışı: kalıcı uyarı (kapatılamaz)
 * - Çevrimiçi + yerel mod (ağ hesabı yok): kapatılabilir bilgi + bağlan CTA
 * - Ağ hesabı bağlı: gizli
 */
export default function ConnectionStatusStrip() {
  const online = useOnlineStatus();
  const { networkUser } = useNetworkAuth();
  const { showToast } = useApp();
  const [dismissed, setDismissed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(DISMISS_KEY) === '1';
    } catch {
      return false;
    }
  });
  const wasOfflineRef = useRef(!online);

  useEffect(() => {
    if (online && wasOfflineRef.current) {
      showToast('Bağlantı geri geldi.', 'success');
    }
    wasOfflineRef.current = !online;
  }, [online, showToast]);

  const showOffline = !online;
  const showLocal = online && !networkUser && !dismissed;
  if (!showOffline && !showLocal) return null;

  const dismiss = () => {
    setDismissed(true);
    try {
      localStorage.setItem(DISMISS_KEY, '1');
    } catch {
      // depolama kapalıysa sadece bu oturumda gizlenir
    }
  };

  return (
    <div
      role={showOffline ? 'alert' : 'status'}
      className={`shrink-0 flex items-center gap-2.5 px-3.5 py-2 text-[11px] sm:text-xs font-bold border-b ${
        showOffline
          ? 'bg-red-500/12 border-red-500/25 text-red-200'
          : 'bg-amber-500/10 border-amber-500/20 text-amber-200'
      }`}
    >
      {showOffline ? (
        <WifiOff size={14} className="shrink-0" aria-hidden="true" />
      ) : (
        <CloudOff size={14} className="shrink-0" aria-hidden="true" />
      )}
      <span className="min-w-0 flex-1 truncate">
        {showOffline
          ? 'Çevrimdışısın — değişiklikler bu cihazda saklanıyor.'
          : 'Yerel moddasın — verilerin bu cihazda saklanıyor.'}
      </span>
      {showLocal && (
        <>
          <button
            type="button"
            onClick={() => window.dispatchEvent(new CustomEvent('sinevia-open-network-auth'))}
            className="shrink-0 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-400/15 border border-amber-400/30 text-amber-100 hover:bg-amber-400/25 transition-colors"
          >
            Hesabını Bağla
          </button>
          <button
            type="button"
            onClick={dismiss}
            aria-label="Yerel mod bilgisini kapat"
            className="shrink-0 w-7 h-7 rounded-lg flex items-center justify-center text-amber-200/80 hover:text-amber-100 hover:bg-amber-400/15 transition-colors"
          >
            <X size={14} aria-hidden="true" />
          </button>
        </>
      )}
    </div>
  );
}

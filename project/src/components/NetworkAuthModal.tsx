import { useOverlayRegistration } from '../context/UiOverlayContext';
import { useState, useEffect, useCallback } from 'react';
import {
  Mail, Lock, Eye, EyeOff, ArrowLeft, LogOut, ShieldAlert, Users,
  Save, Type, User, CheckCircle2, AlertTriangle, Key, X
} from 'lucide-react';
import { useNetworkAuth } from '../context/NetworkAuthContext';
import { useApp } from '../context/AppContext';
import {
  networkRegister, networkLogin, networkLogout, getLocalSecretToken,
  networkClaimDevice,
} from '../lib/networkAuth';

// ---------------------------------------------------------------------------
// SİNEVİA AĞI — KAYIT / GİRİŞ MODALI
// Bu modal şu etkinlikle açılır: window.dispatchEvent(new CustomEvent('sinevia-open-network-auth'))
// Layout.tsx masaüstü topbar butonu ve mobil alt bar 'Hesabını Bağla' etiketinden tetiklenir.
//
// KAYIT = cihazdaki MEVCUT hesabı ağa bağlar (kütüphane silinmez/taşınmaz).
// GİRİŞ  = başka cihazda oluşturulmuş ağ hesabına girer (bulut yedeği çekilir).
// ---------------------------------------------------------------------------

export default function NetworkAuthModal({ onClose }: { onClose: () => void }) {
  useOverlayRegistration();
  const { networkUser, isNetworkLoading, refreshNetworkUser } = useNetworkAuth();
  const { data, adoptNetworkIdentity } = useApp();

  // Modal dışına tıklanırsa kapatmak için state
  const [isOpen, setIsOpen] = useState(false);
  const [mode, setMode] = useState<'register' | 'login'>('register');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [manualSupport, setManualSupport] = useState(false);
  const [success, setSuccess] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Modal dışarıya tıklama → kapat
  const handleBackdropClick = (e: React.MouseEvent) => {
    if (e.target === e.currentTarget) {
      setIsOpen(false);
      onClose();
    }
  };

  // Etkinlik dinleyicisi: dışarıdan açma talebi geldiğinde (örn. Layout'tan)
  useEffect(() => {
    const handleOpen = () => {
      setIsOpen(true);
      setMode('register');
    setError(null);
    setManualSupport(false);
    setSuccess(null);
    };
    window.addEventListener('sinevia-open-network-auth', handleOpen);
    return () => window.removeEventListener('sinevia-open-network-auth', handleOpen);
  }, []);

  // Kayıt işlemi
  const handleRegister = useCallback(async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setManualSupport(false);
    setSuccess(null);

    const u = username.trim();
    const p = password.trim();

    if (!u || !p) {
      setError('Kullanıcı adı ve şifre zorunludur.');
      return;
    }
    if (u.length < 3 || u.length > 20) {
      setError('Kullanıcı adı 3 ile 20 karakter arasında olmalıdır.');
      return;
    }
    if (!/^[a-z0-9_]+$/i.test(u)) {
      setError('Kullanıcı adı sadece harf, rakam ve alt çizgi içerebilir.');
      return;
    }
    if (p.length < 6) {
      setError('Şifre en az 6 karakter olmalıdır.');
      return;
    }
    if (mode === 'register' && p !== confirmPassword.trim()) {
      setError('Şifreler uyuşmuyor.');
      return;
    }

    setSubmitting(true);
    try {
      if (mode === 'register') {
        // Mevcut cihaz profilini ağa bağla: agent_id + gizli anahtar gönderilir.
        await networkRegister(u, p, data.agentId, getLocalSecretToken());
        await refreshNetworkUser();
        setIsOpen(false);
        onClose();
        window.location.reload();
      } else {
        const session = await networkLogin(u, p);

        // 1) Bu cihazı hesaba kaydet. Profilin gizli anahtarı EZİLMEZ;
        //    böylece aynı hesap diğer cihazlarda da açık kalır (005).
        try {
          await networkClaimDevice(p);
        } catch {
          // Sessiz geç: eşitleme bir sonraki denemede kendini toparlar.
        }

        // 2) Farklı bir cihazdan girildiyse kimliği ağ hesabına geçir
        //    (bulut yedeği çekilir; yedek yoksa giriş geri alınır).
        //    Ağ geçici olarak aksarsa 3 kez denenir.
        if (data.agentId && session.agent_id !== data.agentId) {
          let adopted = false;
          for (let attempt = 0; attempt < 3 && !adopted; attempt++) {
            if (attempt > 0) await new Promise((resolve) => setTimeout(resolve, 800));
            adopted = await adoptNetworkIdentity(session.agent_id, session.username);
          }
          if (!adopted) {
            await networkLogout();
            await refreshNetworkUser();
            setError(
              'Bu ağ hesabının bulut yedeği bulunamadı. Kütüphanen bu cihazda güvende; ' +
              'ağa bağlanmak için manuel destek gerekir.'
            );
            return;
          }
        }

        await refreshNetworkUser();

        setIsOpen(false);
        onClose();

        // Her başarılı girişte temiz açılış: kütüphane, arkadaşlar, mesajlar
        // ve akış aynı anda taze veriyle yüklenir.
        window.location.reload();
      }
    } catch (err: any) {
      const raw = String(err?.message || '');
      if (raw.includes('doğrulanamadı')) {
        setManualSupport(true);
        setError(
          'Bu tarayıcıdaki güvenlik anahtarı, sunucudaki hesapla eşleşmiyor. ' +
          'Bu durum hesabın başka bir cihazda oluşturulduğunda, taşıma koduyla ' +
          'bu cihaza getirildiğinde veya tarayıcı verilerinin bir kısmı silindiğinde olur. ' +
          'Kütüphanen bu cihazda güvende. Çözüm: hesabın daha önce ağa bağlandıysa ' +
          '"Zaten hesabın var mı? Giriş yap" ile gir; hiç bağlanmadıysa manuel destek gerekir.'
        );
      } else {
        setError(raw || 'Beklenmedik bir hata oluştu.');
      }
    } finally {
      setSubmitting(false);
    }
  }, [username, password, confirmPassword, mode, data.agentId, adoptNetworkIdentity, refreshNetworkUser]);

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-4 sv-modal-scrim animate-fade-in"
      onClick={handleBackdropClick}
    >
      <div
        className="sv-modal-surface relative w-full max-w-md animate-uvPop rounded-[22px] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sv-modal-hairline h-px w-full" />
        <button
          type="button"
          onClick={onClose}
          data-snd="close"
          aria-label="Kapat"
          className="sv-modal-close sv-tap absolute top-2.5 right-2.5 z-20 w-9 h-9 rounded-full flex items-center justify-center transition-colors"
        >
          <X size={16} />
        </button>
        {/* Modal başlığı */}
        <div className="p-4 pr-12 sm:p-6 sm:pr-14 border-b border-[color:var(--line-2)] bg-[color:var(--color-1)]/10">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-[color:var(--color-1)] shadow-[0_0_8px_var(--color-1)]" />
            <span className="sv-accent text-xs font-extrabold uppercase tracking-widest">
              {mode === 'register' ? 'Sinevia Ağı — Hesabını Bağla' : 'Sinevia Ağı — Giriş Yap'}
            </span>
          </div>
          <p className="sv-muted text-[11.5px] mt-2 leading-relaxed">
            {mode === 'register'
              ? 'Kullanıcı adı ve şifre belirle. Bu cihazdaki mevcut Sinevia hesabın ağa bağlanır; kütüphanen, geçmişin ve puanların olduğu gibi kalır.'
              : 'Daha önce başka bir cihazda oluşturduğun ağ hesabına gir. Kütüphanen buluttan geri yüklenir.'}
          </p>
        </div>

        <form onSubmit={handleRegister} className="p-4 sm:p-6 space-y-4 sm:space-y-5 max-h-[calc(100dvh-7rem)] overflow-y-auto custom-scrollbar">
          {/* Hata mesajı */}
          {error && (
            <div className="flex items-start gap-3 p-3 rounded-xl border border-red-500/30 bg-red-500/10 text-[11px] leading-relaxed">
              <AlertTriangle size={16} className="text-red-400 flex-shrink-0 mt-0.5" />
              <span className="text-red-300">{error}</span>
            </div>
          )}

          {/* Manuel destek paneli (güvenlik anahtarı eşleşmediğinde) */}
          {manualSupport && (
            <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 space-y-2">
              <p className="text-[10px] font-black uppercase tracking-wider text-amber-300">
                Manuel destek (tek seferlik)
              </p>
              <ol className="text-[10.5px] text-amber-200/90 space-y-1.5 list-decimal pl-4 leading-relaxed">
                <li>Supabase → SQL Editor → <code>supabase/manuel_baglama.sql</code> dosyasının tamamını bir kez çalıştır. (Veri silmez.)</li>
                <li>Aşağıdaki satırı çalıştır; kullanıcı adı ve şifreyi kendine göre değiştir.</li>
                <li>Çıkan <strong>kurtarma kodunu</strong> bir yere yaz, sonra "Zaten hesabın var mı? Giriş yap" ile gir.</li>
              </ol>
              <pre className="text-[10.5px] leading-relaxed text-amber-100 bg-black/40 border border-[color:var(--line-2)] rounded-lg p-2 overflow-x-auto select-all">{`select public.network_admin_link(
  '${data.agentId || 'SNV-XXXX-XXXX'}',
  'erhan',
  'enAz6Karakter'
) as kurtarma_kodu;`}</pre>
            </div>
          )}

          {/* Başarı mesajı (sadece kayıt modunda) */}
          {success && mode === 'register' && (
            <div className="flex items-start gap-3 p-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-[11px] leading-relaxed">
              <CheckCircle2 size={16} className="text-emerald-400 flex-shrink-0 mt-0.5" />
              <span className="text-emerald-300">{success}</span>
            </div>
          )}

          {/* Bu cihazdaki hesap bilgisi */}
          <div className="sv-panel rounded-xl px-3 py-2.5">
            <p className="text-[10.5px] font-black uppercase tracking-wider text-ink-500 mb-0.5">
              Bu cihazdaki hesap
            </p>
            <p className="text-[11.5px] text-ink-300 font-semibold">
              {data.nickname || 'Yeni Üye'}
              <span className="text-ink-500 font-normal"> · {data.agentId || 'kayıtsız'}</span>
            </p>
            <p className="text-[10.5px] mt-1 text-ink-500">
              Güvenlik anahtarı: {getLocalSecretToken() ? 'hazır' : 'YOK (manuel destek gerekir)'}
            </p>
          </div>

          {/* Kullanıcı adı */}
          <div>
            <label className="block text-[10.5px] font-black uppercase tracking-wider text-ink-500 mb-1.5">
              <User size={12} className="mr-1" /> Kullanıcı Adı
            </label>
            <input
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="örn. erhan"
              maxLength={20}
              disabled={submitting}
              className="w-full min-h-11 px-3 py-2.5 text-sm rounded-lg transition-colors focus:outline-none focus:border-[color:var(--red,var(--color-1,#e8384f))]"
              style={{ background: 'var(--bg-base, #0a0a0d)', border: '1px solid var(--line-2, rgba(244,244,242,.13))' }}
            />
            <p className="text-[10.5px] text-ink-500 mt-1">
              3–20 karakter · harf, rakam, alt çizgi
            </p>
          </div>

          {/* Şifre */}
          <div>
            <label className="block text-[10.5px] font-black uppercase tracking-wider text-ink-500 mb-1.5">
              <Lock size={12} className="mr-1" /> Şifre
            </label>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••"
                minLength={6}
                disabled={submitting}
                className="w-full min-h-11 px-3 py-2.5 pr-12 text-sm rounded-lg transition-colors focus:outline-none focus:border-[color:var(--red,var(--color-1,#e8384f))]"
                style={{ background: 'var(--bg-base, #0a0a0d)', border: '1px solid var(--line-2, rgba(244,244,242,.13))' }}
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                disabled={submitting}
                aria-label={showPassword ? 'Şifreyi gizle' : 'Şifreyi göster'}
                className="absolute right-0.5 top-1/2 -translate-y-1/2 w-10 h-10 flex items-center justify-center rounded-lg text-ink-500 hover:text-ink-200 transition-colors"
              >
                {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
            {mode === 'register' && (
              <div className="mt-2">
                <label className="block text-[10.5px] font-black uppercase tracking-wider text-ink-500 mb-1.5">
                  <Lock size={12} className="mr-1" /> Şifre (Tekrar)
                </label>
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="••••••"
                  disabled={submitting}
                  className="w-full min-h-11 px-3 py-2.5 text-sm rounded-lg transition-colors focus:outline-none focus:border-[color:var(--red,var(--color-1,#e8384f))]"
                  style={{ background: 'var(--bg-base, #0a0a0d)', border: '1px solid var(--line-2, rgba(244,244,242,.13))' }}
                />
              </div>
            )}
            <p className="text-[10.5px] text-ink-500 mt-1">
              En az 6 karakter · şifreni unutursan kurtarma koduyla sıfırlanabilir
            </p>
          </div>

          {/* Butonlar */}
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setMode(mode === 'register' ? 'login' : 'register')}
              disabled={submitting}
              className="sv-btn-ghost min-h-11 px-3 py-2.5 rounded-xl text-xs font-bold transition-colors"
            >
              {mode === 'register' ? 'Zaten hesabın var mı? Giriş yap' : 'Yeni hesap oluştur'}
            </button>
            <button
              type="submit"
              disabled={submitting}
              className={`sv-btn-accent font-extrabold uppercase tracking-wider min-h-11 px-4 py-2.5 rounded-xl transition-all hover:-translate-y-0.5 shrink-0 ${submitting ? 'opacity-50 pointer-events-none' : ''}`}
            >
              {submitting ? 'İşlem yapılıyor...' : mode === 'register' ? 'Hesabımı Bağla' : 'Giriş Yap'}
            </button>
          </div>

          {/* Moda göre alt ipucu */}
          {mode === 'login' && (
            <p className="text-[10px] text-ink-400 mt-3 text-center">
              Şifreni unuttuysan kurtarma kodunla sıfırlayabilirsin.
            </p>
          )}
        </form>

        <div className="p-3 border-t border-[color:var(--line-2)] text-center">
          <button
            onClick={() => { setIsOpen(false); onClose(); }}
            className="min-h-11 px-4 text-xs font-bold text-ink-400 hover:text-ink-200 transition-colors underline decoration-ink-500/30"
          >
            Kapat
          </button>
        </div>
      </div>
    </div>
  );
}

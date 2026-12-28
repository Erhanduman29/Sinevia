import { useState, useRef, useEffect, useCallback } from 'react';
import {
  Settings, Plus, Trash2, Tag, Boxes, Download, Upload, Edit2, Check, X,
  AlertTriangle, Wrench, SlidersHorizontal, PlayCircle, Palette,
  Sparkles, Moon, Sun, Award, ChevronDown, ThumbsUp, ThumbsDown,
  BellRing, BellOff, UserCircle, Key, Copy, MessageSquare, Gift, UserPlus, ShieldCheck,
  LogOut, Ghost, Snowflake, Coffee, Code, FileText, Terminal, Flame, Droplet, Zap, Eye, RefreshCw, Archive
} from 'lucide-react';
import { BookOpen, Keyboard, Gamepad2, Volume2, VolumeX, ExternalLink, ChevronUp, Star, Search, Info, Film, Play, MonitorPlay } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { DEFAULT_REVIEW_TAGS, isPositiveTag } from '../context/AppContext';
import { useActions, useLibrary, useSettings } from '../context/slices';
import { useNetworkAuth } from '../context/NetworkAuthContext';
import { useQuests } from '../context/QuestContext';
import { useTutorial } from '../context/TutorialContext';
import type { RatingCriterion, ExternalActionTemplate } from '../types';
import ConfirmDialog from '../components/ConfirmDialog';
import PageHeader from '../components/PageHeader';
import TabBar from '../components/TabBar';
import ShareImportModal from '../components/ShareImportModal';
import MigrationWizardModal from '../components/MigrationWizardModal';
import SelectiveRestoreModal from '../components/SelectiveRestoreModal';
import { parseBackupPayload, previewBackupSections, type BackupRestorePreview } from '../lib/appBackup';
import ShortcutsPanel from '../components/ShortcutsPanel';
import InstallAppCard from '../components/InstallAppCard';
import { useInstallSignal } from '../hooks/useInstallSignal';
import { uid } from '../lib/utils';
import { APP_VERSION } from '../lib/appVersion';
import { checkForUpdate, forceAppUpdate } from '../lib/pwaUpdate';
import { supabase } from '../lib/supabase';
import {
  ensurePushSubscription,
  removePushSubscription,
  getPushSupportStatus,
  getNotificationPermission,
  isIosDevice,
  isStandalonePwa,
  showAppNotification,
  resolveVapidPublicKey,
} from '../lib/notifications';
import { networkChangePassword, networkDeleteAccount, networkListDevices, networkRevokeDevice, describeCurrentDevice, type NetworkDevice } from '../lib/networkAuth';
import {
  isSoundEnabled, setSoundEnabled,
  // GEÇİCİ-SES-OYNATICI importları (kaldırılacak):
  playAchievementSound, playLevelUpSound, playLessonDoneSound, playQuestCompleteSound,
  playPickSpinSound, playPickRevealSound, playDuelSelectSound, playDnaSynthSound,
  playUiClickSound, playRatingArpSound,
} from '../lib/sound';
import { ACTION_BRIDGE_PRESETS, newActionId, resolveActionUrl, extractPlaceholders } from '../lib/actionBridge';
import { clearAllLocalAppData } from '../lib/storageService';
import { getArchivableHistoryPreview } from '../lib/historyArchive';
import { copyTextToClipboard } from '../lib/clipboard';
import { ALL_TUTORIALS, ACADEMY_QUESTS } from '../tutorial/texts';
import { isHistoryArchivePromptDisabled, enableHistoryArchivePrompt } from '../lib/historyArchivePrompt';

// ---------------------------------------------------------------------------
// PREMIUM YÜZEY & BUTON DİLİ — sinevia-premium.html ile aynı tokenlar.
// Tüm değerler tema CSS değişkenlerine bağlıdır; premium tokenı olmayan
// temalarda (plain-dark vb.) zincir fallback → tüm temalarda tanımlı
// --color-*/--bg-* değişkenleri → literal değer sırasıyla devreye girer.
// ---------------------------------------------------------------------------
const PREMIUM_CARD_BG = 'var(--glass, var(--bg-card, rgba(255, 255, 255, .04)))';
const PREMIUM_ROW_BG = 'var(--glass, var(--bg-surface, rgba(255, 255, 255, .03)))';
const PREMIUM_LINE = 'var(--line-2, var(--border-dim, rgba(244, 244, 242, .13)))';
const PREMIUM_LINE_SOFT = 'var(--line, var(--border-dim, rgba(244, 244, 242, .07)))';
const PREMIUM_RADIUS = 'var(--r, 16px)';
const PREMIUM_RADIUS_LG = 'var(--r-lg, 22px)';
const PREMIUM_RADIUS_SM = 'var(--r-sm, 10px)';
const PREMIUM_RED_GRAD =
  'linear-gradient(150deg, var(--red-hi, var(--color-2, #ff6b7a)) 0%, var(--red, var(--color-1, #e8384f)) 45%, var(--red-deep, var(--color-3, #8e1220)) 130%)';
const PREMIUM_RED_GLOW =
  '0 10px 28px -10px rgba(232, 56, 79, .75), inset 0 1px 0 rgba(255, 255, 255, .35), inset 0 -2px 6px rgba(0, 0, 0, .25)';

/** Cam yüzey kart stili (bölüm panelleri). */
const premiumCardStyle: React.CSSProperties = {
  background: PREMIUM_CARD_BG,
  border: `1px solid ${PREMIUM_LINE}`,
  borderRadius: PREMIUM_RADIUS_LG,
  boxShadow: 'var(--shadow, 0 18px 40px -22px rgba(0, 0, 0, .5)), inset 0 1px 0 rgba(255, 255, 255, .07)',
};

/** Cam satır / iç panel stili (kart içi ayar satırları). */
const premiumRowStyle: React.CSSProperties = {
  background: PREMIUM_ROW_BG,
  border: `1px solid ${PREMIUM_LINE_SOFT}`,
  borderRadius: PREMIUM_RADIUS,
  boxShadow: 'inset 0 1px 0 rgba(255, 255, 255, .06)',
};

/** Premium birincil buton (btn-p): kırmızı gradyan + iç parlaklık + derinlik. */
const BTN_P =
  'inline-flex items-center justify-center gap-2 font-extrabold uppercase tracking-wider transition-all duration-300 hover:-translate-y-0.5 active:translate-y-px disabled:opacity-40 disabled:pointer-events-none';
const BTN_P_STYLE: React.CSSProperties = {
  background: PREMIUM_RED_GRAD,
  borderRadius: PREMIUM_RADIUS_SM,
  color: '#fff',
  boxShadow: PREMIUM_RED_GLOW,
};

/** Premium ikincil buton (btn-s): cam yüzey + ince ayraç + blur. */
const BTN_S =
  'inline-flex items-center justify-center gap-2 font-bold uppercase tracking-wider transition-all duration-300 hover:-translate-y-0.5 active:translate-y-px disabled:opacity-40 disabled:pointer-events-none';
const BTN_S_STYLE: React.CSSProperties = {
  background: 'linear-gradient(150deg, rgba(255, 255, 255, .14), rgba(255, 255, 255, .05))',
  border: `1px solid ${PREMIUM_LINE}`,
  borderRadius: PREMIUM_RADIUS_SM,
  boxShadow: '0 8px 22px -12px rgba(0, 0, 0, .9), inset 0 1px 0 rgba(255, 255, 255, .16)',
  backdropFilter: 'blur(8px)',
};

/** Anahtar (switch) izi: açıkken kırmızı gradyan + parlama, kapalıyken cam. */
function switchTrackStyle(on: boolean): React.CSSProperties {
  return {
    background: on
      ? 'linear-gradient(90deg, var(--red-deep, var(--color-3, #8e1220)), var(--red, var(--color-1, #e8384f)) 60%, var(--red-hi, var(--color-2, #ff6b7a)))'
      : 'var(--surface2, rgba(127, 127, 140, .35))',
    boxShadow: on
      ? 'inset 0 2px 5px rgba(0, 0, 0, .4), 0 0 16px -4px rgba(232, 56, 79, .8)'
      : 'inset 0 2px 5px rgba(0, 0, 0, .35)',
  };
}

/** Switch tutamağı: fildişi gradyan + yumuşak gölge (premium parıltı). */
const SWITCH_KNOB_STYLE: React.CSSProperties = {
  background: 'linear-gradient(150deg, #fff, #d9d9dc)',
  boxShadow: '0 2px 6px rgba(0, 0, 0, .5)',
};

// ---------------------------------------------------------------------------
// AYAR SEKMELERİ — içerik aynıdır, yalnızca görsel gruplama yapılır.
// ---------------------------------------------------------------------------
type SettingsTabId = 'general' | 'appearance' | 'sound' | 'shortcuts' | 'library' | 'data';

const SETTINGS_TAB_STORAGE_KEY = 'sinevia_settings_tab';

const SETTINGS_TABS: { id: SettingsTabId; label: string; icon: LucideIcon }[] = [
  { id: 'general', label: 'Genel', icon: Settings },
  { id: 'appearance', label: 'Görünüm', icon: Palette },
  { id: 'sound', label: 'Ses & Bildirim', icon: BellRing },
  { id: 'shortcuts', label: 'Kısayollar', icon: Keyboard },
  { id: 'library', label: 'Kütüphane & Puanlama', icon: Gamepad2 },
  { id: 'data', label: 'Veri & Yedekleme', icon: Archive },
];

const SETTINGS_TAB_ALIASES: Record<string, SettingsTabId> = {
  general: 'general',
  appearance: 'appearance',
  visual: 'appearance',
  sound: 'sound',
  notifications: 'sound',
  shortcuts: 'shortcuts',
  library: 'library',
  game: 'library',
  data: 'data',
  backup: 'data',
  yedekleme: 'data',
};

function getInitialSettingsTab(): SettingsTabId {
  try {
    const stored = localStorage.getItem(SETTINGS_TAB_STORAGE_KEY);
    if (stored) {
      const mapped = SETTINGS_TAB_ALIASES[stored];
      if (mapped) {
        if (mapped !== stored) localStorage.setItem(SETTINGS_TAB_STORAGE_KEY, mapped);
        return mapped;
      }
    }
  } catch {}
  return 'general';
}

function CollapsibleSection({
  title, icon, desc, badge, defaultOpen = false, children,
}: {
  title: string;
  icon: React.ReactNode;
  desc?: string;
  badge?: React.ReactNode;
  defaultOpen?: boolean;
  children: React.ReactNode;
}) {
  const storageKey = `sinevia_settings_section_${title}`;
  const [open, setOpen] = useState(() => {
    try {
      const stored = localStorage.getItem(storageKey);
      if (stored !== null) return stored === 'true';
    } catch {}
    return defaultOpen;
  });
  const toggle = () => {
    const next = !open;
    setOpen(next);
    try { localStorage.setItem(storageKey, String(next)); } catch {}
  };
  return (
    <div className="overflow-hidden backdrop-blur-sm" style={premiumCardStyle}>
      <button
        onClick={toggle}
        aria-expanded={open}
        className="w-full flex items-center justify-between gap-2 p-4 sm:p-5 lg:p-6 hover:bg-white/[.04] transition-colors text-left"
      >
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <h2 className="text-base sm:text-lg lg:text-xl font-extrabold uppercase tracking-tight text-ink-100 flex items-center gap-2 truncate">
            {icon}
            <span className="truncate">{title}</span>
          </h2>
          {badge}
        </div>
        <ChevronDown
          size={20}
          className={`text-ink-400 flex-shrink-0 transition-transform duration-300 ${open ? 'rotate-180' : ''}`}
        />
      </button>
      {open && (
        <div
          className="px-4 sm:px-5 lg:px-6 pb-4 sm:pb-5 lg:pb-6 animate-fade-in"
          style={{ borderTop: `1px solid ${PREMIUM_LINE_SOFT}` }}
        >
          {desc && <p className="text-xs sm:text-sm lg:text-[15px] text-ink-400 mb-3.5 mt-3.5">{desc}</p>}
          {children}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// HIZLI AKSİYON KÖPRÜSÜ — harici şablon yönetimi
// (CRUD · yukarı/aşağı sıralama · hazır şablonlar · canlı önizleme)
// Tüm renkler tema token zincirlerine bağlıdır.
// ---------------------------------------------------------------------------
const BRIDGE_EMPTY_ACTIONS: ExternalActionTemplate[] = [];
/** Canlı önizleme örneği — Inception (2010) tüm placeholder alanlarını içerir. */
const BRIDGE_PREVIEW_MEDIA = { title: 'Inception', year: '2010', imdbId: 'tt1375666', tmdbId: 27205 };
const BRIDGE_KNOWN_PLACEHOLDERS = ['title', 'title_slug', 'title_plus', 'year', 'imdbId', 'tmdbId', 'imdb', 'slug'];
const BRIDGE_ICON_NAMES = ['ExternalLink', 'Play', 'Search', 'Info', 'Film', 'MessageSquare', 'MonitorPlay'];
const BRIDGE_ICONS: Record<string, LucideIcon> = { ExternalLink, Play, Search, Info, Film, MessageSquare, MonitorPlay };
const BRIDGE_SCOPE_LABELS: Record<ExternalActionTemplate['targetScope'], string> = { all: 'Tümü', movie: 'Film', series: 'Dizi' };
const BRIDGE_MONO: React.CSSProperties = { fontFamily: "'Archivo', ui-sans-serif, sans-serif", fontVariantNumeric: 'tabular-nums' };
const BRIDGE_ACCENT = 'var(--red, var(--color-1, #e8384f))';
const BRIDGE_TEXT = 'var(--text-main, #f4f4f2)';
const BRIDGE_MUTED = 'var(--muted, #9a9a96)';
const BRIDGE_LINE = 'var(--line-2, var(--border-dim, rgba(244, 244, 242, .13)))';
const BRIDGE_SURFACE = 'var(--bg-surface, #12121a)';
const BRIDGE_INPUT_CLS =
  'w-full px-3 py-2 text-xs sm:text-sm rounded-[10px] transition-colors focus:outline-none focus:border-[color:var(--red,var(--color-1,#e8384f))] ' +
  'bg-[color:var(--bg-surface,#12121a)] border border-[color:var(--line-2,var(--border-dim))] text-[color:var(--text-main,#f4f4f2)] placeholder:text-[color:var(--muted,#9a9a96)]';
const BRIDGE_MINI_BTN_CLS =
  'inline-flex items-center justify-center w-7 h-7 rounded-[9px] border transition-colors focus-visible:outline-none focus-visible:ring-2 ' +
  'focus-visible:ring-[color:var(--red,var(--color-1,#e8384f))] disabled:opacity-35 disabled:pointer-events-none';

/** Inception (2010) örneğiyle şablonun üreteceği URL'i gösterir; null ise eksik alan uyarısı. */
function ActionBridgePreview({ urlTemplate }: { urlTemplate: string }) {
  const url = resolveActionUrl(urlTemplate, BRIDGE_PREVIEW_MEDIA);
  const missing = extractPlaceholders(urlTemplate).filter((k) => !BRIDGE_KNOWN_PLACEHOLDERS.includes(k));
  if (url) {
    return (
      <p className="flex items-center gap-1.5 min-w-0 text-[11px]" style={{ color: BRIDGE_MUTED }}>
        <span className="text-[9px] font-black uppercase tracking-widest flex-shrink-0" style={{ color: BRIDGE_ACCENT }}>Önizleme</span>
        <span className="truncate" style={BRIDGE_MONO}>{url}</span>
      </p>
    );
  }
  return (
    <p className="flex items-start gap-1.5 min-w-0 text-[11px]" style={{ color: BRIDGE_MUTED }}>
      <AlertTriangle size={12} className="flex-shrink-0 mt-0.5" style={{ color: BRIDGE_ACCENT }} />
      <span className="min-w-0 break-words">
        {!urlTemplate.trim()
          ? 'Şablon metni boş — bu şablon için eksik alan var.'
          : missing.length > 0
            ? <>Bu şablon için eksik alan: <code style={BRIDGE_MONO}>{missing.map((k) => `{${k}}`).join(' ')}</code></>
            : 'Bu şablon için eksik alan — Inception (2010) örneğinde çözümlenemedi.'}
      </span>
    </p>
  );
}

function ActionBridgeSection({
  actions: persistedActions, onSave,
}: {
  actions?: ExternalActionTemplate[];
  onSave: (actions: ExternalActionTemplate[]) => void;
}) {
  const persisted = persistedActions ?? BRIDGE_EMPTY_ACTIONS;
  const [list, setList] = useState<ExternalActionTemplate[]>(persisted);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<ExternalActionTemplate | null>(null);

  // Dışarıdan güncellendiğinde (kaydet / içe aktarma) yerel listeyi senkronla.
  useEffect(() => {
    setList(persisted);
    setEditingId(null);
    setDraft(null);
  }, [persisted]);

  const dirty = JSON.stringify(list) !== JSON.stringify(persisted);
  const editing = editingId !== null;

  const addPreset = (p: Omit<ExternalActionTemplate, 'id'>) =>
    setList((prev) => (prev.some((a) => a.urlTemplate === p.urlTemplate) ? prev : [...prev, { ...p, id: newActionId() }]));

  const addCustom = () => {
    const created: ExternalActionTemplate = {
      id: newActionId(), label: 'Yeni Şablon', urlTemplate: 'https://example.com/search?q={title}',
      icon: 'ExternalLink', targetScope: 'all', isPrimary: false,
    };
    setList((prev) => [...prev, created]);
    setEditingId(created.id);
    setDraft(created);
  };

  const move = (idx: number, dir: -1 | 1) =>
    setList((prev) => {
      const j = idx + dir;
      if (j < 0 || j >= prev.length) return prev;
      const next = [...prev];
      const tmp = next[idx];
      next[idx] = next[j];
      next[j] = tmp;
      return next;
    });

  const removeAction = (id: string) => {
    setList((prev) => prev.filter((a) => a.id !== id));
    if (editingId === id) {
      setEditingId(null);
      setDraft(null);
    }
  };

  const togglePrimary = (id: string) =>
    setList((prev) => prev.map((a) => (a.id === id ? { ...a, isPrimary: !a.isPrimary } : a)));

  const startEdit = (a: ExternalActionTemplate) => {
    setEditingId(a.id);
    setDraft({ ...a });
  };

  const commitDraft = () => {
    if (!draft) return;
    setList((prev) => prev.map((a) => (a.id === draft.id ? draft : a)));
    setEditingId(null);
    setDraft(null);
  };

  return (
    <div className="space-y-3">
      {/* Hazır şablonlar — tek tıkla ekleme */}
      <div className="p-3 rounded-xl space-y-2" style={{ background: BRIDGE_SURFACE, border: `1px solid ${PREMIUM_LINE_SOFT}` }}>
        <div className="text-[10px] font-black uppercase tracking-widest" style={{ color: BRIDGE_MUTED }}>
          Hazır Şablonlar · tek tıkla ekle
        </div>
        <div className="flex flex-wrap gap-1.5">
          {ACTION_BRIDGE_PRESETS.map((p) => {
            const Ic = BRIDGE_ICONS[p.icon] || ExternalLink;
            const exists = list.some((a) => a.urlTemplate === p.urlTemplate);
            return (
              <button
                key={p.label}
                type="button"
                onClick={() => addPreset(p)}
                disabled={exists}
                title={exists ? 'Bu şablon zaten listede' : `${p.label} şablonunu ekle`}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-[11px] font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--red,var(--color-1,#e8384f))] disabled:opacity-40"
                style={{ borderColor: BRIDGE_LINE, background: 'var(--glass, rgba(255, 255, 255, .04))', color: exists ? BRIDGE_MUTED : BRIDGE_TEXT }}
              >
                <Ic size={12} style={{ color: exists ? BRIDGE_MUTED : BRIDGE_ACCENT }} />
                {exists ? 'Eklendi' : p.label}
              </button>
            );
          })}
          <button
            type="button"
            onClick={addCustom}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-dashed text-[11px] font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--red,var(--color-1,#e8384f))]"
            style={{ borderColor: BRIDGE_LINE, color: BRIDGE_MUTED }}
          >
            <Plus size={12} /> Özel Şablon
          </button>
        </div>
      </div>

      {/* Şablon listesi */}
      {list.length === 0 ? (
        <div className="text-xs p-4 rounded-xl text-center" style={{ color: BRIDGE_MUTED, border: `1px dashed ${BRIDGE_LINE}` }}>
          Henüz şablon yok. Yukarıdaki hazır şablonlardan birini ekleyerek başla.
        </div>
      ) : (
        <div className="space-y-2">
          {list.map((action, idx) => {
            const Ic = BRIDGE_ICONS[action.icon] || ExternalLink;
            const isEditing = editingId === action.id;
            return (
              <div key={action.id} className="p-2.5 sm:p-3 space-y-2" style={premiumRowStyle}>
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className="flex-shrink-0 w-8 h-8 rounded-[9px] grid place-items-center border"
                    style={{ borderColor: BRIDGE_LINE, background: BRIDGE_SURFACE, color: BRIDGE_ACCENT }}
                  >
                    <Ic size={14} />
                  </span>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-xs sm:text-sm font-extrabold truncate" style={{ color: BRIDGE_TEXT }}>
                        {action.label || 'İsimsiz Şablon'}
                      </span>
                      <span
                        className="text-[9px] font-black uppercase tracking-widest px-1.5 py-0.5 rounded-md border flex-shrink-0"
                        style={{ borderColor: BRIDGE_LINE, color: BRIDGE_MUTED }}
                      >
                        {BRIDGE_SCOPE_LABELS[action.targetScope]}
                      </span>
                      {action.isPrimary && (
                        <span
                          className="inline-flex items-center gap-1 text-[9px] font-black uppercase tracking-widest px-1.5 py-0.5 rounded-md flex-shrink-0"
                          style={{ color: BRIDGE_ACCENT, background: 'var(--blob-1, rgba(232, 56, 79, .14))' }}
                        >
                          <Star size={9} className="fill-current" /> Birincil
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] truncate" style={{ color: BRIDGE_MUTED, ...BRIDGE_MONO }}>
                      {action.urlTemplate || '—'}
                    </div>
                  </div>

                  <div className="flex items-center gap-1 flex-shrink-0">
                    <button
                      type="button"
                      title="Yukarı taşı"
                      onClick={() => move(idx, -1)}
                      disabled={idx === 0 || editing}
                      className={BRIDGE_MINI_BTN_CLS}
                      style={{ borderColor: BRIDGE_LINE, color: BRIDGE_MUTED, background: BRIDGE_SURFACE }}
                    >
                      <ChevronUp size={13} />
                    </button>
                    <button
                      type="button"
                      title="Aşağı taşı"
                      onClick={() => move(idx, 1)}
                      disabled={idx === list.length - 1 || editing}
                      className={BRIDGE_MINI_BTN_CLS}
                      style={{ borderColor: BRIDGE_LINE, color: BRIDGE_MUTED, background: BRIDGE_SURFACE }}
                    >
                      <ChevronDown size={13} />
                    </button>
                    <button
                      type="button"
                      title={action.isPrimary ? 'Birincilliği kaldır' : 'Kartta birincil buton yap'}
                      onClick={() => togglePrimary(action.id)}
                      disabled={editing}
                      className={BRIDGE_MINI_BTN_CLS}
                      style={{
                        borderColor: action.isPrimary ? BRIDGE_ACCENT : BRIDGE_LINE,
                        color: action.isPrimary ? BRIDGE_ACCENT : BRIDGE_MUTED,
                        background: action.isPrimary ? 'var(--blob-1, rgba(232, 56, 79, .14))' : BRIDGE_SURFACE,
                      }}
                    >
                      <Star size={13} className={action.isPrimary ? 'fill-current' : ''} />
                    </button>
                    <button
                      type="button"
                      title="Düzenle"
                      onClick={() => startEdit(action)}
                      disabled={editing}
                      className={BRIDGE_MINI_BTN_CLS}
                      style={{ borderColor: BRIDGE_LINE, color: BRIDGE_MUTED, background: BRIDGE_SURFACE }}
                    >
                      <Edit2 size={13} />
                    </button>
                    <button
                      type="button"
                      title="Şablonu sil"
                      onClick={() => removeAction(action.id)}
                      disabled={editing}
                      className={BRIDGE_MINI_BTN_CLS}
                      style={{ borderColor: BRIDGE_LINE, color: BRIDGE_MUTED, background: BRIDGE_SURFACE }}
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>

                {!isEditing && <ActionBridgePreview urlTemplate={action.urlTemplate} />}

                {isEditing && draft && (
                  <div className="space-y-2.5 p-2.5 rounded-xl" style={{ background: BRIDGE_SURFACE, border: `1px solid ${BRIDGE_LINE}` }}>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <label className="block space-y-1">
                        <span className="text-[10px] font-black uppercase tracking-widest block" style={{ color: BRIDGE_MUTED }}>Şablon Adı</span>
                        <input
                          type="text"
                          value={draft.label}
                          onChange={(e) => setDraft({ ...draft, label: e.target.value })}
                          placeholder="Örn: IMDb"
                          className={BRIDGE_INPUT_CLS}
                        />
                      </label>
                      <label className="block space-y-1">
                        <span className="text-[10px] font-black uppercase tracking-widest block" style={{ color: BRIDGE_MUTED }}>İkon</span>
                        <select
                          value={BRIDGE_ICON_NAMES.includes(draft.icon) ? draft.icon : 'ExternalLink'}
                          onChange={(e) => setDraft({ ...draft, icon: e.target.value })}
                          className={BRIDGE_INPUT_CLS}
                        >
                          {BRIDGE_ICON_NAMES.map((n) => (
                            <option key={n} value={n}>{n}</option>
                          ))}
                          {!BRIDGE_ICON_NAMES.includes(draft.icon) && (
                            <option value={draft.icon}>{draft.icon}</option>
                          )}
                        </select>
                      </label>
                      <label className="block space-y-1">
                        <span className="text-[10px] font-black uppercase tracking-widest block" style={{ color: BRIDGE_MUTED }}>Kapsam</span>
                        <select
                          value={draft.targetScope}
                          onChange={(e) => setDraft({ ...draft, targetScope: e.target.value as ExternalActionTemplate['targetScope'] })}
                          className={BRIDGE_INPUT_CLS}
                        >
                          <option value="all">Tümü (film + dizi)</option>
                          <option value="movie">Sadece Filmler</option>
                          <option value="series">Sadece Diziler</option>
                        </select>
                      </label>
                      <div className="space-y-1">
                        <span className="text-[10px] font-black uppercase tracking-widest block" style={{ color: BRIDGE_MUTED }}>Kartta Birincil</span>
                        <button
                          type="button"
                          onClick={() => setDraft({ ...draft, isPrimary: !draft.isPrimary })}
                          className={`${BRIDGE_INPUT_CLS} flex items-center gap-1.5 text-left font-bold`}
                          style={{ color: draft.isPrimary ? BRIDGE_ACCENT : BRIDGE_MUTED }}
                        >
                          <Star size={13} className={draft.isPrimary ? 'fill-current' : ''} />
                          {draft.isPrimary ? 'Birincil buton' : 'Kapalı'}
                        </button>
                      </div>
                    </div>

                    <label className="block space-y-1">
                      <span className="text-[10px] font-black uppercase tracking-widest block" style={{ color: BRIDGE_MUTED }}>URL Şablonu</span>
                      <input
                        type="text"
                        value={draft.urlTemplate}
                        onChange={(e) => setDraft({ ...draft, urlTemplate: e.target.value })}
                        placeholder="https://example.com/search?q={title}+{year}"
                        className={BRIDGE_INPUT_CLS}
                        style={BRIDGE_MONO}
                      />
                    </label>

                    <div className="text-[10px] leading-relaxed" style={{ color: BRIDGE_MUTED }}>
                      Placeholder'lar:{' '}
                      {['{title}', '{title_slug}', '{title_plus}', '{year}', '{imdbId}', '{tmdbId}'].map((ph) => (
                        <code key={ph} className="px-1 py-0.5 rounded mr-1" style={BRIDGE_MONO}>{ph}</code>
                      ))}
                    </div>

                    <ActionBridgePreview urlTemplate={draft.urlTemplate} />

                    <div className="flex gap-2 pt-0.5">
                      <button type="button" onClick={commitDraft} className={`${BTN_P} px-3.5 py-2 text-[11px]`} style={BTN_P_STYLE}>
                        <Check size={14} /> Uygula
                      </button>
                      <button
                        type="button"
                        onClick={() => { setEditingId(null); setDraft(null); }}
                        className={`${BTN_S} px-3.5 py-2 text-[11px]`}
                        style={BTN_S_STYLE}
                      >
                        <X size={14} /> Vazgeç
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Kaydet */}
      <div className="flex flex-wrap items-center gap-2.5 pt-1">
        <button
          type="button"
          onClick={() => onSave(list)}
          disabled={!dirty || editing}
          className={`${BTN_P} px-4 py-2.5 text-xs sm:text-sm`}
          style={BTN_P_STYLE}
        >
          <Check size={16} /> Kaydet
        </button>
        <span className="text-[11px]" style={{ color: BRIDGE_MUTED }}>
          {editing ? 'Açık şablonu uygula veya vazgeç.' : dirty ? 'Kaydedilmemiş değişiklikler var.' : 'Tüm şablonlar güncel.'}
        </span>
      </div>
    </div>
  );
}

// ── GEÇİCİ-SES-OYNATICI ── BAŞLANGIÇ ─────────────────────────────────────────
// Ses denemeleri için geçici önizleme paneli — sonraki turda TAMAMEN KALDIRILACAK.
// Kaldırırken şu üç nokta silinecek: (1) bu blok, (2) yukarıdaki import içindeki
// GEÇİCİ-SES-OYNATICI importları, (3) notifications sekmesindeki <TempSoundPlayer />.
type TempSoundPreview = {
  label: string;
  desc: string;
  run: () => void;
  variants?: { label: string; run: () => void }[];
};

const TEMP_SOUNDS: TempSoundPreview[] = [
  { label: 'Başarım / Kupa', desc: 'Başarım kazanma jinglesı (~4s)', run: () => playAchievementSound() },
  { label: 'Seviye Atlama', desc: 'Arma inişi + zafer akoru (~1.5s)', run: () => playLevelUpSound() },
  { label: 'Ders Tamamlandı', desc: '4 notalı yükselen çan arpeji', run: () => playLessonDoneSound() },
  {
    label: 'Görev Tamamlama',
    desc: '5 tier özel beste (ana buton = varsayılan Common)',
    run: () => playQuestCompleteSound(),
    variants: [
      { label: 'Common', run: () => playQuestCompleteSound('common') },
      { label: 'Rare', run: () => playQuestCompleteSound('rare') },
      { label: 'Epic', run: () => playQuestCompleteSound('epic') },
      { label: 'Legendary', run: () => playQuestCompleteSound('legendary') },
      { label: 'Mythic', run: () => playQuestCompleteSound('mythic') },
    ],
  },
  { label: 'Seçim Çarkı (Spin)', desc: 'PickModal dönme sesi (~2.2s)', run: () => playPickSpinSound() },
  { label: 'Seçim Açılışı (Reveal)', desc: 'Kazanan seçim reveal sesi', run: () => playPickRevealSound() },
  { label: 'Düello Seçimi', desc: 'Düello kartı seçilme vuruşu', run: () => playDuelSelectSound() },
  { label: 'DNA Sentezi', desc: 'Uzun sinematik sentez (~6.2s)', run: () => playDnaSynthSound() },
  {
    label: 'Arayüz Tıklama',
    desc: 'Micro-UI tıklama sesleri (ana buton = primary)',
    run: () => playUiClickSound('primary'),
    variants: [
      { label: 'Primary', run: () => playUiClickSound('primary') },
      { label: 'Secondary', run: () => playUiClickSound('secondary') },
      { label: 'Nav', run: () => playUiClickSound('nav') },
      { label: 'Rating', run: () => playUiClickSound('rating') },
    ],
  },
  { label: 'Puanlama Arpeji', desc: 'Yükselen E5→G5→B5→E6 Lydian arpeji', run: () => playRatingArpSound() },
];

/** Ses anahtarı kapalıyken de önizleme çalışsın diye çalma anında geçici açar,
 *  ses başladıktan (gate geçildikten) sonra anahtarı eski haline döndürür. */
function tempPreviewPlay(run: () => void) {
  const wasOn = isSoundEnabled();
  if (!wasOn) setSoundEnabled(true);
  try {
    run();
  } finally {
    if (!wasOn) setSoundEnabled(false);
  }
}

function TempSoundPlayer() {
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const flashTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => { if (flashTimer.current) clearTimeout(flashTimer.current); }, []);

  const play = (key: string, run: () => void) => {
    tempPreviewPlay(run);
    setActiveKey(key);
    if (flashTimer.current) clearTimeout(flashTimer.current);
    flashTimer.current = setTimeout(() => setActiveKey(null), 900);
  };

  return (
    <CollapsibleSection
      title="Geçici Ses Oynatıcı"
      defaultOpen={false}
      icon={<Play size={18} className="text-amber-400 flex-shrink-0" />}
      badge={
        <span className="text-[9px] sm:text-[10px] font-black uppercase tracking-widest px-2 py-0.5 sm:px-2.5 sm:py-1 rounded-full bg-amber-500/15 text-amber-400 border border-amber-500/30 flex items-center gap-1 flex-shrink-0">
          Geçici · Kaldırılacak
        </span>
      }
      desc="Sesleri denemek için geçici oynatıcı — sonraki turda tamamen kaldırılacak. Ses efektleri anahtarı kapalıyken bile önizleme çalışır; yanıp sönen buton çalan sesi gösterir."
    >
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        {TEMP_SOUNDS.map((s, i) => {
          const mainKey = `main-${i}`;
          return (
            <div key={s.label} className="p-3 space-y-2" style={premiumRowStyle}>
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="text-xs sm:text-sm font-extrabold text-white">{s.label}</div>
                  <div className="text-[11px] text-ink-400 truncate">{s.desc}</div>
                </div>
                <button
                  type="button"
                  onClick={() => play(mainKey, s.run)}
                  aria-label={`${s.label} sesini dinle`}
                  className={`${BTN_S} px-3 py-2 text-[11px] flex-shrink-0`}
                  style={
                    activeKey === mainKey
                      ? { ...BTN_S_STYLE, borderColor: 'var(--red-hi, #ff6b7a)', color: 'var(--red-hi, #ff6b7a)' }
                      : BTN_S_STYLE
                  }
                >
                  <Play size={13} /> Dinle
                </button>
              </div>

              {s.variants && (
                <div className="flex flex-wrap gap-1.5">
                  {s.variants.map((v) => {
                    const vKey = `${i}-${v.label}`;
                    const isActive = activeKey === vKey;
                    return (
                      <button
                        key={v.label}
                        type="button"
                        onClick={() => play(vKey, v.run)}
                        aria-label={`${s.label}: ${v.label} sürümünü dinle`}
                        className="px-2.5 py-1 rounded-lg border text-[10px] font-black uppercase tracking-wider transition-colors hover:bg-white/[.06]"
                        style={{
                          borderColor: isActive ? 'var(--red-hi, #ff6b7a)' : PREMIUM_LINE_SOFT,
                          color: isActive ? 'var(--red-hi, #ff6b7a)' : 'var(--muted, #9a9a96)',
                        }}
                      >
                        {v.label}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </CollapsibleSection>
  );
}
// ── GEÇİCİ-SES-OYNATICI ── BİTİŞ ───────────────────────────────────────────

/** Cihaz listesindeki "son görülme" için kısa göreli zaman. */
function formatDeviceSeen(iso: string | null | undefined): string {
  if (!iso) return 'Hiç';
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return 'Hiç';
  const minutes = Math.round((Date.now() - ts) / 60000);
  if (minutes < 1) return 'şimdi';
  if (minutes < 60) return `${minutes} dk önce`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} sa önce`;
  const days = Math.round(hours / 24);
  if (days < 30) return `${days} gün önce`;
  return new Date(ts).toLocaleDateString('tr-TR');
}

export default function SettingsPage() {
  const { movies, series, collections, genres, history, historyArchiveCutoff, lastHistoryArchiveAt } = useLibrary();
  const { criteria, reviewTags, tagSentiments, theme: activeTheme, altWatchTemplate, nickname, agentId, notificationsEnabled, notifyFriendRequests, notifyLists, notifyMessages, shareWatchedInFeed, sharePastWatchedInFeed, showLockedNames, showBadgeDetails, reducedMotion, fastCelebrations, externalActions, duelRounds } = useSettings();
  const {
    addGenre, deleteGenre, renameGenre, addReviewTag, deleteReviewTag, renameReviewTag, setTagSentiment,
    addCollection, deleteCollection, renameCollection, exportData, importData,
    toggleLockedNames, toggleBadgeDetails, toggleReducedMotion, toggleFastCelebrations, addCriterion, editCriterion,
    deleteCriterion, updateAltWatchTemplate, updateTheme, toggleNotifications, toggleShareWatched, toggleSharePastWatched, toggleSpecificNotification, showToast,
    setNickname, setExternalActions, forceCloudUpload, getCloudUploadOwnerWarning, forceCloudDownload, setDuelRounds,
    openHistoryArchive,
  } = useActions();
  const { setCenterOpen, progress, notifyEvent } = useTutorial();
  const { questState, togglePenalty } = useQuests();
  const { networkUser, logout: networkLogout } = useNetworkAuth();

  // Sekme durumu (localStorage'da saklanır); içerik blokları yalnızca bu
  // anahtara göre gruplanır, hiçbir state/handler değişmez.
  const [activeSettingsTab, setActiveSettingsTab] = useState<SettingsTabId>(getInitialSettingsTab);
  const [isMobileViewport, setIsMobileViewport] = useState(() => (
    typeof window !== 'undefined'
    && typeof window.matchMedia === 'function'
    && window.matchMedia('(max-width: 767px)').matches
  ));
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(max-width: 767px)');
    const sync = () => setIsMobileViewport(mq.matches);
    sync();
    mq.addEventListener?.('change', sync);
    return () => mq.removeEventListener?.('change', sync);
  }, []);
  // Kısayollar ayarları yalnızca masaüstüne özeldir; mobilde sekme gizlenir ve
  // kayıtlı sekme 'shortcuts' ise güvenli varsayılan 'general'a dönülür.
  const settingsTabs = isMobileViewport
    ? SETTINGS_TABS.filter((tab) => tab.id !== 'shortcuts')
    : SETTINGS_TABS;
  const effectiveSettingsTab: SettingsTabId =
    isMobileViewport && activeSettingsTab === 'shortcuts' ? 'general' : activeSettingsTab;
  const [soundOn, setSoundOn] = useState(() => isSoundEnabled());
  // PWA kurulum durumu: bölüm rozetini ve bölümün varsayılan açık/kapalı
  // hâlini belirler (yüklü değilse başlık açık gelir, yönergeler görünür).
  const installSignal = useInstallSignal();
  const [archivePromptDisabled, setArchivePromptDisabled] = useState(() => isHistoryArchivePromptDisabled());
  const archivePreview = getArchivableHistoryPreview(history);

  useEffect(() => {
    if (isMobileViewport && activeSettingsTab === 'shortcuts') {
      setActiveSettingsTab('general');
      return;
    }
    try { localStorage.setItem(SETTINGS_TAB_STORAGE_KEY, activeSettingsTab); } catch {}
  }, [activeSettingsTab, isMobileViewport]);

  const handleToggleSound = () => {
    const next = !soundOn;
    setSoundOn(next);
    setSoundEnabled(next);
  };

  // Sürüm/güncelleme bölümü: sunucudaki sürümü elle denetleme ve önbelleği
  // temizleyip uygulamayı zorla yenileme imkânı (mobil PWA'lar için kurtarma yolu).
  const [isCheckingVersion, setIsCheckingVersion] = useState(false);
  const handleVersionCheck = async () => {
    if (isCheckingVersion) return;
    setIsCheckingVersion(true);
    try {
      const result = await checkForUpdate({ force: true });
      if (result.updateApplied) return;
      if (!result.deployedVersion) {
        showToast('Sunucu sürümü okunamadı. İnternet bağlantını kontrol et.', 'error');
      } else if (result.deployedVersion === APP_VERSION) {
        showToast(`Uygulama güncel (v${APP_VERSION}).`, 'success');
      } else {
        showToast(`Yeni sürüm (v${result.deployedVersion}) hazır. "Yenile" ile yükle.`, 'info');
      }
    } finally {
      setIsCheckingVersion(false);
    }
  };

  const [editingNickname, setEditingNickname] = useState(false);
  const [tempNickname, setTempNickname] = useState(nickname || '');
  const [isCheckingName, setIsCheckingName] = useState(false);
  const [newGenre, setNewGenre] = useState('');
  const [newCollection, setNewCollection] = useState('');
  const [editingColl, setEditingColl] = useState<string | null>(null);
  const [editCollName, setEditCollName] = useState('');
  const [confirmDeleteColl, setConfirmDeleteColl] = useState<string | null>(null);
  
  const [confirmResetStage, setConfirmResetStage] = useState<0 | 1>(0);
  // Bulut silme başarısızsa modalda gösterilir (kullanıcı SQL kodunu girip tekrar denesin).
  const [resetCloudError, setResetCloudError] = useState<string | null>(null);
  
  // Hesap silme onay şifresi
  const [deletePassword, setDeletePassword] = useState('');

  // Ağ hesabı şifre değiştirme
  const [showChangePassword, setShowChangePassword] = useState(false);
  const [oldPw, setOldPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [newPw2, setNewPw2] = useState('');
  const [pwError, setPwError] = useState<string | null>(null);
  const [pwSaving, setPwSaving] = useState(false);

  // Yıkıcı işlem uyarıları
  const [showNetworkLogoutConfirm, setShowNetworkLogoutConfirm] = useState(false);
  const [showDeviceResetConfirm, setShowDeviceResetConfirm] = useState(false);
  const [showDeleteWarn1, setShowDeleteWarn1] = useState(false);
  const [showDeleteWarnFinal, setShowDeleteWarnFinal] = useState(false);

  // Bu Hesabın Cihazları: ağda hangi tarayıcı/cihazlar açık, uzaktan çıkış.
  const [networkDevices, setNetworkDevices] = useState<NetworkDevice[]>([]);
  const [deviceListLoading, setDeviceListLoading] = useState(false);
  const [deviceListError, setDeviceListError] = useState<string | null>(null);
  const [revokingDeviceId, setRevokingDeviceId] = useState<string | null>(null);
  const [deviceRevokeTarget, setDeviceRevokeTarget] = useState<NetworkDevice | null>(null);

  const refreshNetworkDevices = useCallback(async (silent = false) => {
    if (!networkUser) {
      setNetworkDevices([]);
      return;
    }
    if (!silent) setDeviceListLoading(true);
    try {
      const list = await networkListDevices();
      setNetworkDevices(list);
      setDeviceListError(null);
    } catch (error) {
      setDeviceListError(error instanceof Error ? error.message : 'Cihazlar listelenemedi.');
    } finally {
      setDeviceListLoading(false);
    }
  }, [networkUser]);

  useEffect(() => {
    refreshNetworkDevices();
  }, [refreshNetworkDevices]);

  /** Cihazı uzaktan kaldır. Kendi cihazımızsa bu tarayıcıda da çıkış yapar. */
  const handleRevokeDevice = useCallback(async (device: NetworkDevice) => {
    setRevokingDeviceId(device.device_id);
    try {
      await networkRevokeDevice(device.device_id);
      if (device.is_current) {
        // Kendisi: tarayıcıdan çık + sayfayı tazele (oturumlar sunucuda kapandı).
        await networkLogout();
        window.location.reload();
        return;
      }
      await refreshNetworkDevices(true);
    } catch (error) {
      setDeviceListError(error instanceof Error ? error.message : 'Cihaz kaldırılamadı.');
    } finally {
      setRevokingDeviceId(null);
    }
  }, [networkLogout, refreshNetworkDevices]);

  const [editingGenre, setEditingGenre] = useState<string | null>(null);
  const [editGenreName, setEditGenreName] = useState('');
  const [deleteGenreTarget, setDeleteGenreTarget] = useState<string | null>(null);
  const [cloudUploadConfirmOpen, setCloudUploadConfirmOpen] = useState(false);
  const [cloudDownloadConfirmOpen, setCloudDownloadConfirmOpen] = useState(false);
  const [cloudOwnerWarning, setCloudOwnerWarning] = useState<{ localOwner: string | null; agentId: string; message: string } | null>(null);

  const [newReviewTag, setNewReviewTag] = useState('');
  const [newTagSentiment, setNewTagSentiment] = useState<'positive' | 'negative'>('positive');
  const [editingReviewTag, setEditingReviewTag] = useState<string | null>(null);
  const [editReviewTagName, setEditReviewTagName] = useState('');
  const [editTagSentiment, setEditTagSentiment] = useState<'positive' | 'negative'>('positive');
  const [deleteReviewTagTarget, setDeleteReviewTagTarget] = useState<string | null>(null);

  const fileRef = useRef<HTMLInputElement>(null);
  const shareFileRef = useRef<HTMLInputElement>(null);
  const [shareImportJson, setShareImportJson] = useState<string | null>(null);
  const [showMigration, setShowMigration] = useState(false);
  const [selectiveRestore, setSelectiveRestore] = useState<{
    json: string;
    fileName: string;
    preview: BackupRestorePreview;
  } | null>(null);

  const [critName, setCritName] = useState('');
  const [critWeight, setCritWeight] = useState(5);
  const [critAppliesTo, setCritAppliesTo] = useState<'movie' | 'series' | 'both'>('both');
  const [critGenres, setCritGenres] = useState<string[]>([]);
  const [isAddingCrit, setIsAddingCrit] = useState(false);
  const [editingCritId, setEditingCritId] = useState<string | null>(null);
  const [deleteCritTarget, setDeleteCritTarget] = useState<string | null>(null);

  const [altTemplate, setAltTemplate] = useState(altWatchTemplate || '');
  const reviewTagsList = reviewTags && reviewTags.length > 0 ? reviewTags : DEFAULT_REVIEW_TAGS;
  const positiveTags = reviewTagsList.filter((t) => isPositiveTag(t, tagSentiments));
  const negativeTags = reviewTagsList.filter((t) => !isPositiveTag(t, tagSentiments));

  const THEMES = [
    { id: 'premium-dark', name: 'Premium Koyu', desc: 'Cam Yüzeyler & Kırmızı Vurgu', icon: Flame, previewBg: '#000000', textMode: 'dark', colors: ['#e8384f', '#ff6b7a', '#8e1220'] },
    { id: 'default', name: 'Karanlık (Orijinal)', desc: 'Kehribar, Safir & Mor', icon: Moon, previewBg: '#000000', textMode: 'dark', colors: ['#f59e0b', '#0ea5e9', '#8b5cf6'] },
    { id: 'light', name: 'Aydınlık (Ferah)', desc: 'Amber, Mavi & Pembe', icon: Sun, previewBg: '#f1f5f9', textMode: 'light', colors: ['#f59e0b', '#3b82f6', '#ec4899'] },
    { id: 'cyberpunk', name: 'Cyberpunk', desc: 'Neon Pembe, Mavi & Sarı', icon: Sparkles, previewBg: '#070312', textMode: 'dark', colors: ['#ec4899', '#06b6d4', '#eab308'] },
    { id: 'blood', name: 'Kızıl Gece', desc: 'Kızıl, Mor & Turuncu', icon: Moon, previewBg: '#0a0204', textMode: 'dark', colors: ['#e11d48', '#a855f7', '#f97316'] },
    { id: 'matrix', name: 'Matrix Terminal', desc: 'Zümrüt & Camgöbeği', icon: Sparkles, previewBg: '#020804', textMode: 'dark', colors: ['#10b981', '#84cc16', '#14b8a6'] },
    { id: 'ocean', name: 'Aurora', desc: 'Buz Mavisi & İndigo', icon: Sparkles, previewBg: '#020617', textMode: 'dark', colors: ['#38bdf8', '#4f46e5', '#2dd4bf'] },
    { id: 'dracula', name: 'Dracula Klasik', desc: 'Mor, Pembe & Camgöbeği', icon: Ghost, previewBg: '#1b1724', textMode: 'dark', colors: ['#bd93f9', '#ff79c6', '#8be9fd'] },
    { id: 'nord', name: 'Nord Buzul', desc: 'Buz Mavisi, Mor & Auroral', icon: Snowflake, previewBg: '#232733', textMode: 'dark', colors: ['#88c0d0', '#b48ead', '#bf616a'] },
    { id: 'solarized-dark', name: 'Solarized Koyu', desc: 'Hardal, Mazı & Turuncu', icon: Coffee, previewBg: '#001f27', textMode: 'dark', colors: ['#b58900', '#268bd2', '#cb4b16'] },
    { id: 'monokai', name: 'Monokai Neon', desc: 'Sıcak Yeşil, Pembe & Mavi', icon: Code, previewBg: '#1c1c16', textMode: 'dark', colors: ['#f92672', '#a6e22e', '#66d9ef'] },
    { id: 'paper-light', name: 'Kâğıt Sepya', desc: 'Sepya, Mürekkep Mavi & Bordo', icon: FileText, previewBg: '#efe9dc', textMode: 'light', colors: ['#b45309', '#1d4ed8', '#be123c'] },
    { id: 'retro-amber', name: 'Retro Amber CRT', desc: 'Amber, Turuncu & Soluk Sarı', icon: Terminal, previewBg: '#0d0801', textMode: 'dark', colors: ['#ffab00', '#ff7a00', '#ffe082'] },
    { id: 'plain-dark', name: 'Sade Koyu', desc: 'Simsiyah Zemin & Beyaz Vurgu', icon: Moon, previewBg: '#000000', textMode: 'dark', colors: ['#ffffff', '#fbfbfb', '#f3f3f4'] },
    { id: 'solo-crimson', name: 'Tek Renk Kızıl', desc: 'Tek Renk · Sadece Kızılın Tonları', icon: Droplet, previewBg: '#12060a', textMode: 'dark', colors: ['#ef4444', '#dc2626', '#b91c1c'] },
    { id: 'duo-sunset', name: 'Çift Renk Gün Batımı', desc: 'Çift Renk · Turuncu & Mor', icon: Palette, previewBg: '#16101d', textMode: 'dark', colors: ['#fb923c', '#a78bfa', '#7c3aed'] },
    { id: 'quad-festival', name: 'Dört Renk Festival', desc: '4 Renk · Pembe, Sarı, Mavi & Yeşil', icon: Zap, previewBg: '#100a16', textMode: 'dark', colors: ['#f472b6', '#fbbf24', '#38bdf8', '#a3e635'] },
  ];

  const handleSaveNickname = async () => {
    const newName = tempNickname.trim();
    if (!newName) {
      showToast('İsim boş bırakılamaz.', 'error');
      return;
    }
    
    if (newName.toLowerCase() === (nickname || '').toLowerCase()) {
      setEditingNickname(false);
      return;
    }

    setIsCheckingName(true);
    try {
      const { data: existingUser, error } = await supabase
        .from('profiles')
        .select('nickname')
        .ilike('nickname', newName)
        .neq('agent_id', agentId)
        .maybeSingle();

      if (error) throw error;

      if (existingUser) {
        showToast('Bu isim daha önce alınmış! Başka bir isim seçmelisin.', 'warning');
      } else {
        setNickname(newName);
        setEditingNickname(false);
      }
    } catch (err) {
      console.error(err);
      showToast('İsim kontrolü sırasında bir ağ hatası oluştu.', 'error');
    } finally {
      setIsCheckingName(false);
    }
  };

  const handleAddGenre = () => { if (!newGenre.trim()) return; addGenre(newGenre); setNewGenre(''); };
  const handleAddReviewTag = () => {
    if (!newReviewTag.trim()) return;
    addReviewTag(newReviewTag.trim(), newTagSentiment);
    setNewReviewTag('');
  };
  const handleAddCollection = () => { if (!newCollection.trim()) return; addCollection(newCollection); setNewCollection(''); };

  const handleFileImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]; if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const raw = String(reader.result ?? '');
      try {
        const parsed = JSON.parse(raw);
        const preview = previewBackupSections(parseBackupPayload(parsed));
        setSelectiveRestore({ json: raw, fileName: file.name, preview });
      } catch {
        showToast('Yedek dosyası okunamadı', 'error');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  /* --- Manuel Liste Paylaşımı (JSON) — izlenen/izlenmemiş film & dizi
         listesini hafif payload olarak indir; gelen listeyi ShareImportModal
         ile önizleyip aktar. --- */
  const handleShareExport = () => {
    const payload = {
      sineviaShare: 1,
      exportedAt: new Date().toISOString(),
      nickname: nickname || '',
      collections: (collections || []).map((c) => ({ id: c.id, name: c.name })),
      movies: (movies || []).map((m) => ({
        id: m.id, title: m.title, year: m.year, genres: m.genres, posterUrl: m.posterUrl,
        tmdbId: m.tmdbId, imdbId: m.imdbId, runtime: m.runtime,
        directors: m.directors, cast: m.cast, studios: m.studios,
        collectionId: m.collectionId, watched: m.watched, rating: m.rating,
        isPastWatch: Boolean(m.isPastWatch),
      })),
      series: (series || []).map((s) => ({
        id: s.id, title: s.title, year: s.year, genres: s.genres, posterUrl: s.posterUrl,
        tmdbId: s.tmdbId,
        episodes: (s.episodes || []).map((ep) => ({
          season: ep.season, episode: ep.episode, watched: ep.watched, rating: ep.rating,
        })),
      })),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sinevia-liste-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    const w = (movies || []).filter((m) => m.watched).length;
    showToast(`Liste indirildi: ${(movies || []).length} film (${w} izlendi), ${(series || []).length} dizi.`, 'success');
  };

  const handleShareImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]; if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result || '');
      try {
        const parsed = JSON.parse(text);
        if (!parsed || (!Array.isArray(parsed.movies) && !Array.isArray(parsed.series))) {
          showToast('Bu dosya Sinevia liste formatı değil.', 'error');
          return;
        }
        setShareImportJson(text);
      } catch {
        showToast('JSON okunamadı — dosya bozuk olabilir.', 'error');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleSaveCriterion = () => {
    if (!critName.trim()) return;
    const payload: RatingCriterion = { id: editingCritId || uid(), name: critName.trim(), weight: critWeight, appliesTo: critAppliesTo, genres: critGenres };
    if (editingCritId) editCriterion(editingCritId, payload);
    else addCriterion(payload);
    resetCritForm();
  };

  const handleEditCrit = (c: RatingCriterion) => {
    setCritName(c.name); setCritWeight(c.weight); setCritAppliesTo(c.appliesTo);
    setCritGenres(c.genres || []); setEditingCritId(c.id); setIsAddingCrit(true);
  };

  const resetCritForm = () => {
    setCritName(''); setCritWeight(5); setCritAppliesTo('both');
    setCritGenres([]); setIsAddingCrit(false); setEditingCritId(null);
  };

  const toggleCritGenre = (g: string) => {
    setCritGenres((prev) => (prev.includes(g) ? prev.filter((x) => x !== g) : [...prev, g]));
  };

  const applyReviewTagEdit = (oldTag: string) => {
    const newName = editReviewTagName.trim();
    if (!newName) return;
    renameReviewTag(oldTag, newName, editTagSentiment);
    setEditingReviewTag(null);
  };

  /** Cihazdaki TÜM yerel veriyi (kütüphane, görevler, tutorial, ayarlar,
   *  oturum/kimlik ve önceki hesap yedeği) siler. Çıkış artık eski yerel
   *  hesaba dönmez; bulut hesabı ayrı kalır ve kurtarma anahtarıyla taşınır. */
  const clearLocalDeviceData = async () => {
    await clearAllLocalAppData();
  };

  /** Ağ hesabı şifresini değiştir (mevcut şifre doğrulanır). */
  const handleChangePassword = async () => {
    setPwError(null);
    if (!oldPw || !newPw || !newPw2) { setPwError('Lütfen tüm alanları doldur.'); return; }
    if (newPw.length < 6) { setPwError('Yeni şifre en az 6 karakter olmalı.'); return; }
    if (newPw !== newPw2) { setPwError('Yeni şifreler birbiriyle aynı değil.'); return; }
    if (newPw === oldPw) { setPwError('Yeni şifre mevcut şifreyle aynı olamaz.'); return; }
    setPwSaving(true);
    try {
      await networkChangePassword(oldPw, newPw);
      showToast('Şifren değiştirildi. Diğer cihazlarda da geçerli.', 'success');
      setShowChangePassword(false);
      setOldPw(''); setNewPw(''); setNewPw2('');
    } catch (err: any) {
      setPwError(err?.message || 'Şifre değiştirilemedi.');
    } finally {
      setPwSaving(false);
    }
  };

  /** Ağdan çıkış — yalnızca oturum kapanır, yerel veri korunur. */
  const handleConfirmNetworkLogout = async () => {
    setShowNetworkLogoutConfirm(false);
    try {
      await networkLogout();
    } finally {
      window.location.reload();
    }
  };

  /** Cihazı sıfırla — yalnızca bu cihazdaki yerel veri silinir. */
  const handleConfirmDeviceReset = async () => {
    setShowDeviceResetConfirm(false);
    try {
      await clearLocalDeviceData();
    } finally {
      window.location.reload();
    }
  };

  /** Hesabı sil — son uyarıdan sonra şifreyle birlikte siler. */
  const handleConfirmDeleteAccount = async () => {
    setShowDeleteWarnFinal(false);
    try {
      await networkDeleteAccount(deletePassword);
      await clearLocalDeviceData();
      setDeletePassword('');
      setConfirmResetStage(0);
      setResetCloudError(null);
      window.location.reload();
    } catch (err: any) {
      setResetCloudError(err?.message || 'Hesap silinemedi.');
    }
  };

  const copyToClipboard = async (text: string, label: string) => {
    const ok = await copyTextToClipboard(text);
    showToast(ok ? `${label} kopyalandı!` : `${label} kopyalanamadı.`, ok ? 'success' : 'error');
  };

  const renderTagChip = (tag: string) => (
    <div key={tag} className="flex items-center gap-1.5 px-2.5 pr-2 py-1.5 transition-colors rounded-xl" style={{
      background: PREMIUM_ROW_BG,
      border: `1px solid ${isPositiveTag(tag, tagSentiments) ? 'rgba(16, 185, 129, .4)' : 'rgba(232, 56, 79, .4)'}`,
    }}>
      {editingReviewTag === tag ? (
        <>
          <input
            type="text"
            value={editReviewTagName}
            onChange={(e) => setEditReviewTagName(e.target.value)}
            className="px-2 py-0.5 text-xs sm:text-sm text-ink-100 focus:outline-none w-28 sm:w-36"
            style={{ background: 'var(--bg-base, #0a0a0d)', border: '1px solid var(--color-1, #f59e0b)', borderRadius: PREMIUM_RADIUS_SM }}
            onKeyDown={(e) => { if (e.key === 'Enter' && editReviewTagName.trim()) { applyReviewTagEdit(tag); } }}
          />
          <button
            onClick={() => setEditTagSentiment(editTagSentiment === 'positive' ? 'negative' : 'positive')}
            className={`p-1 rounded-lg transition-colors ${editTagSentiment === 'positive' ? 'text-emerald-400 hover:bg-emerald-500/20' : 'text-red-400 hover:bg-red-500/20'}`}
            title={editTagSentiment === 'positive' ? 'Övgü' : 'Eleştiri'}
            aria-label={editTagSentiment === 'positive' ? 'Etiketi eleştiri olarak işaretle' : 'Etiketi övgü olarak işaretle'}
          >
            {editTagSentiment === 'positive' ? <ThumbsUp size={13} /> : <ThumbsDown size={13} />}
          </button>
          <button onClick={() => { if (editReviewTagName.trim()) { applyReviewTagEdit(tag); } }} aria-label="Etiket düzenlemesini kaydet" className="text-green-400 hover:text-green-300 transition-colors p-0.5"><Check size={14} /></button>
          <button onClick={() => setEditingReviewTag(null)} aria-label="Etiket düzenlemesini iptal et" className="text-ink-400 hover:text-ink-200 transition-colors p-0.5"><X size={14} /></button>
        </>
      ) : (
        <>
          <span className="text-xs sm:text-sm font-medium text-ink-100">{tag}</span>
          <button
            onClick={() => { const newSent = isPositiveTag(tag, tagSentiments) ? 'negative' : 'positive'; setTagSentiment(tag, newSent); }}
            className={`p-0.5 rounded transition-colors ${isPositiveTag(tag, tagSentiments) ? 'text-emerald-500 hover:text-emerald-400' : 'text-red-500 hover:text-red-400'}`}
            title={isPositiveTag(tag, tagSentiments) ? 'Övgü (değiştirmek için tıkla)' : 'Eleştiri (değiştirmek için tıkla)'}
            aria-label={`${tag} etiketinin duygu durumunu değiştir`}
          >
            {isPositiveTag(tag, tagSentiments) ? <ThumbsUp size={12} /> : <ThumbsDown size={12} />}
          </button>
          <button onClick={() => { setEditingReviewTag(tag); setEditReviewTagName(tag); setEditTagSentiment(isPositiveTag(tag, tagSentiments) ? 'positive' : 'negative'); }} aria-label={`${tag} etiketini düzenle`} className="text-ink-400 hover:text-gold-400 transition-colors p-0.5"><Edit2 size={12} /></button>
          <button onClick={() => setDeleteReviewTagTarget(tag)} aria-label={`${tag} etiketini sil`} className="text-ink-400 hover:text-red-400 transition-colors p-0.5"><X size={13} /></button>
        </>
      )}
    </div>
  );

  return (
    <div className="sv-page animate-fade-in">
      <PageHeader
        icon={<Settings size={20} />}
        title="Ayarlar"
        subtitle="Hesabını, görünümünü ve verilerini tek yerden yönet."
        tone="red"
      />

      {/* TUTORIAL MERKEZİ GİRİŞİ */}
      <button
        onClick={() => setCenterOpen(true)}
        className="w-full flex items-center gap-2.5 sm:gap-5 p-3.5 sm:p-6 rounded-[var(--r-lg,22px)] border text-left transition duration-200 group backdrop-blur-sm hover:-translate-y-0.5"
        style={{ ...premiumCardStyle, borderRadius: 'var(--r-lg, 22px)' }}
      >
        <div
          className="w-10 h-10 sm:w-14 sm:h-14 flex items-center justify-center flex-shrink-0 text-white group-hover:scale-110 transition-transform"
          style={{ borderRadius: 'var(--r, 16px)', background: PREMIUM_RED_GRAD, boxShadow: '0 8px 22px -8px rgba(232, 56, 79, .75), inset 0 1px 0 rgba(255, 255, 255, .35)' }}
        >
          <BookOpen size={24} className="w-5 h-5 sm:w-6 sm:h-6" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-sm sm:text-base font-black text-white">Tutorial Merkezi</div>
          <div className="text-xs sm:text-sm text-ink-400">Uygulamayı adım adım öğren, istediğin turu tekrar izle.</div>
        </div>
        <div className="text-right flex-shrink-0">
          <div
            className="text-base sm:text-xl font-black leading-none"
            style={{ background: 'linear-gradient(100deg, var(--red-hi, #ff6b7a), #fff 70%)', WebkitBackgroundClip: 'text', backgroundClip: 'text', color: 'transparent' }}
          >
            {Math.min(
              progress.completed.length + progress.academyDone.length,
              ALL_TUTORIALS.length + ACADEMY_QUESTS.length
            )}/{ALL_TUTORIALS.length + ACADEMY_QUESTS.length}
          </div>
          <div className="text-[9px] font-black uppercase tracking-widest text-ink-500">Tamamlanan</div>
        </div>
      </button>

      {/* AYAR SEKMELERİ — içerik ve koruma mantığı aynıdır, yalnızca görsel gruplama. */}
      <TabBar
        accent="red"
        alignment="end"
        ariaLabel="Ayar sekmeleri"
        active={effectiveSettingsTab}
        onChange={(id) => setActiveSettingsTab(id as SettingsTabId)}
        items={settingsTabs.map((tab) => {
          const TabIcon = tab.icon;
          return { id: tab.id, label: tab.label, icon: <TabIcon size={15} /> };
        })}
      />

      {effectiveSettingsTab === 'general' && (
        <>
          <CollapsibleSection
            title="Sinevia Ağı Hesabı"
            icon={<UserCircle size={18} className="text-emerald-400 flex-shrink-0" />}
            badge={
              <span className="text-[9px] sm:text-[10px] font-bold uppercase tracking-widest px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 flex items-center gap-1">
                <Key size={10} /> Sinevia Ağı
              </span>
            }
            defaultOpen={true}
            desc="Kullanıcı adın ve şifrenle aynı hesaba istediğin cihazdan bağlan; tüm cihazlar aynı anda açık kalabilir."
          >
            <div className="space-y-4">
              <div className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3" style={premiumRowStyle}>
                <div>
                  <label className="block text-xs font-bold text-ink-400 mb-1 uppercase tracking-wider">Akışta Görünen Ad</label>
                  {editingNickname ? (
                    <div className="flex items-center gap-2">
                      <input 
                        type="text" 
                        value={tempNickname} 
                        onChange={(e) => setTempNickname(e.target.value)}
                        className="bg-ink-900 border border-emerald-500/50 rounded-lg px-3 py-1.5 text-sm text-white focus:outline-none w-48"
                        onKeyDown={(e) => e.key === 'Enter' && handleSaveNickname()}
                        disabled={isCheckingName}
                      />
                      <button onClick={handleSaveNickname} disabled={isCheckingName} aria-label="Takma adı kaydet" className={`text-emerald-400 hover:text-emerald-300 p-1 ${isCheckingName ? 'opacity-50' : ''}`}>
                        {isCheckingName ? <span className="animate-spin inline-block w-4 h-4 border-2 border-emerald-400 border-t-transparent rounded-full" /> : <Check size={18} />}
                      </button>
                      <button onClick={() => { setEditingNickname(false); setTempNickname(nickname || ''); }} disabled={isCheckingName} aria-label="Takma ad düzenlemesini iptal et" className="text-ink-400 hover:text-ink-200 p-1"><X size={18} /></button>
                    </div>
                  ) : (
                    <div className="flex items-center gap-3">
                      <span className="text-lg font-black text-white">{nickname}</span>
                      <button onClick={() => setEditingNickname(true)} className="text-ink-500 hover:text-emerald-400 transition-colors p-1" title="İsmini Değiştir" aria-label="Takma adı değiştir"><Edit2 size={16} /></button>
                    </div>
                  )}
                </div>
            
                <div className="flex flex-col gap-2">
                  <button onClick={() => copyToClipboard(agentId || '', 'Ağ Kodun')} className="flex items-center justify-between gap-3 px-3 py-1.5 transition-colors group" style={{ background: PREMIUM_ROW_BG, border: `1px solid ${PREMIUM_LINE}`, borderRadius: PREMIUM_RADIUS_SM }}>
                    <span className="text-[10px] text-ink-400 font-bold uppercase tracking-wider">Destek Kodun:</span>
                    <div className="flex items-center gap-2">
                      <span className="text-emerald-400 text-xs sm:text-sm font-bold">{agentId}</span>
                      <Copy size={12} className="text-ink-500 group-hover:text-emerald-400" />
                    </div>
                  </button>
                </div>
              </div>
              <div className="p-4 space-y-3" style={premiumRowStyle}>
                <div>
                  <label className="block text-xs font-bold text-ink-400 mb-1 uppercase tracking-wider">Sinevia Ağı Hesabın</label>
                  {networkUser ? (
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-lg font-black text-white">@{networkUser.username}</span>
                      <span className="text-[9px] font-bold uppercase tracking-widest px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">Bağlı</span>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-bold text-amber-400">Ağa bağlı değil</span>
                      <button
                        onClick={() => window.dispatchEvent(new CustomEvent('sinevia-open-network-auth'))}
                        className="text-[11px] font-bold text-emerald-400 hover:text-emerald-300 underline"
                      >
                        Hesabını Bağla
                      </button>
                    </div>
                  )}
                  <p className="text-[11px] text-ink-500 mt-1 leading-relaxed">
                    Kullanıcı adı + şifre ile istediğin cihazdan giriş yapabilirsin. Cihaz taşıma kodu veya kurtarma anahtarı artık gerekmiyor.
                  </p>
                </div>

                {networkUser && (
                  !showChangePassword ? (
                    <button
                      onClick={() => { setShowChangePassword(true); setPwError(null); }}
                      className={`${BTN_S} px-4 py-2 text-xs`}
                      style={BTN_S_STYLE}
                    >
                      <Key size={14} /> Şifre Değiştir
                    </button>
                  ) : (
                    <div className="space-y-2 animate-fade-in">
                      <input
                        type="password"
                        value={oldPw}
                        onChange={(e) => setOldPw(e.target.value)}
                        placeholder="Mevcut şifren"
                        className="w-full px-3 py-2 text-xs rounded-lg bg-ink-900 border border-ink-700 text-white focus:outline-none focus:border-emerald-500/60"
                      />
                      <input
                        type="password"
                        value={newPw}
                        onChange={(e) => setNewPw(e.target.value)}
                        placeholder="Yeni şifre (en az 6 karakter)"
                        className="w-full px-3 py-2 text-xs rounded-lg bg-ink-900 border border-ink-700 text-white focus:outline-none focus:border-emerald-500/60"
                      />
                      <input
                        type="password"
                        value={newPw2}
                        onChange={(e) => setNewPw2(e.target.value)}
                        placeholder="Yeni şifre (tekrar)"
                        className="w-full px-3 py-2 text-xs rounded-lg bg-ink-900 border border-ink-700 text-white focus:outline-none focus:border-emerald-500/60"
                      />
                      {pwError && <p className="text-[11px] text-red-400 font-bold">{pwError}</p>}
                      <div className="flex gap-2">
                        <button
                          onClick={handleChangePassword}
                          disabled={pwSaving}
                          className={`${BTN_P} px-4 py-2 text-xs ${pwSaving ? 'opacity-50 pointer-events-none' : ''}`}
                          style={BTN_P_STYLE}
                        >
                          {pwSaving ? 'Kaydediliyor...' : 'Şifreyi Kaydet'}
                        </button>
                        <button
                          onClick={() => { setShowChangePassword(false); setOldPw(''); setNewPw(''); setNewPw2(''); setPwError(null); }}
                          className={`${BTN_S} px-4 py-2 text-xs text-ink-200`}
                          style={BTN_S_STYLE}
                        >
                          İptal
                        </button>
                      </div>
                    </div>
                  )
                )}
              </div>
            </div>
          </CollapsibleSection>

          <CollapsibleSection
            title="Hesap ve Cihaz Yönetimi"
            icon={<AlertTriangle size={18} className="text-red-400 flex-shrink-0" />}
            defaultOpen={false}
            desc="Bu cihazdaki bağlantıyı kesebilir veya hesabını buluttan tamamen silebilirsin."
          >
            <div className="space-y-4">
              {/* Bu Hesabın Cihazları (yalnızca ağ oturumu) */}
              {networkUser && (
                <div className="bg-ink-950/50 border border-ink-800 hover:border-sky-500/50 transition-colors rounded-2xl p-4 sm:p-5">
                  <div className="flex items-start justify-between gap-3 mb-1.5">
                    <h3 className="text-sm sm:text-base font-bold text-sky-400 flex items-center gap-2">
                      <MonitorPlay size={18} /> Bu Hesabın Cihazları
                    </h3>
                    <button
                      onClick={() => refreshNetworkDevices()}
                      className={`${BTN_S} px-3 py-1.5 text-[11px]`}
                      style={BTN_S_STYLE}
                      title="Listeyi yenile"
                    >
                      Yenile
                    </button>
                  </div>
                  <p className="text-xs sm:text-sm text-ink-400 mb-4 leading-relaxed">
                    Bu hesabın açık olduğu tarayıcı ve cihazlar. Bir cihazı listeden kaldırırsan
                    o tarayıcı uzaktan çıkış yapmış olur; veri silinmez, sonraki açılışta
                    "Hesabını Bağla" ile tekrar girebilir.
                  </p>
                  {deviceListLoading && (
                    <p className="text-[11px] text-ink-500">Cihazlar yükleniyor…</p>
                  )}
                  {deviceListError && (
                    <p className="text-[11px] text-red-400 mb-2">{deviceListError}</p>
                  )}
                  {!deviceListLoading && networkDevices.length === 0 && !deviceListError && (
                    <p className="text-[11px] text-ink-500">Kayıtlı cihaz yok.</p>
                  )}
                  <div className="flex flex-col gap-2">
                    {networkDevices.map((device) => (
                      <div
                        key={device.device_id}
                        className="flex flex-wrap items-center justify-between gap-2 bg-ink-900/60 border border-ink-800 rounded-xl px-3.5 py-3"
                      >
                        <div className="min-w-0">
                          <p className="text-xs sm:text-sm font-semibold text-ink-200 flex items-center gap-2 flex-wrap">
                            <span className="truncate">{device.label || 'Bilinmeyen cihaz'}</span>
                            {device.is_current && (
                              <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-sky-500/15 text-sky-300 border border-sky-500/40">
                                Bu cihaz
                              </span>
                            )}
                          </p>
                          <p className="text-[11px] text-ink-500 mt-0.5">
                            Son görülme: {formatDeviceSeen(device.last_seen_at)}
                          </p>
                        </div>
                        <button
                          onClick={() => setDeviceRevokeTarget(device)}
                          disabled={revokingDeviceId === device.device_id}
                          className={`${BTN_S} px-3 py-1.5 text-[11px]`}
                          style={{ ...BTN_S_STYLE, color: '#fbbf24', border: '1px solid rgba(251, 191, 36, .45)' }}
                        >
                          {revokingDeviceId === device.device_id ? 'Çıkış yapılıyor…' : 'Bu tarayıcıdan çıkış'}
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
              {/* Çıkış Yap (Sadece Yerel Silme) */}
              {/* Ağdan Çıkış (yalnızca ağ oturumu) */}
              <div className="bg-ink-950/50 border border-ink-800 hover:border-gold-500/50 transition-colors rounded-2xl p-4 sm:p-5">
                <h3 className="text-sm sm:text-base font-bold text-gold-400 mb-1.5 flex items-center gap-2">
                  <LogOut size={18} /> Ağdan Çıkış Yap
                </h3>
                <p className="text-xs sm:text-sm text-ink-400 mb-4 leading-relaxed">
                  Sinevia Ağı oturumun kapatılır. Kütüphanenin, kayıtların ve ayarların bu cihazda <strong>korunur</strong>. Tekrar bağlanmak istersen "Hesabını Bağla" ile giriş yapabilirsin.
                </p>
                <button 
                  onClick={() => setShowNetworkLogoutConfirm(true)}
                  className={`${BTN_S} w-full sm:w-auto px-5 py-2.5 text-xs sm:text-sm tracking-wider`}
                  style={{ ...BTN_S_STYLE, color: '#fbbf24', border: '1px solid rgba(251, 191, 36, .45)' }}
                >
                  Ağdan Çıkış Yap
                </button>
              </div>

              {/* Bu Cihazı Sıfırla (yalnızca yerel veriler) */}
              <div className="bg-ink-950/50 border border-ink-800 hover:border-amber-500/50 transition-colors rounded-2xl p-4 sm:p-5">
                <h3 className="text-sm sm:text-base font-bold text-amber-400 mb-1.5 flex items-center gap-2">
                  <Trash2 size={18} /> Bu Cihazı Sıfırla
                </h3>
                <p className="text-xs sm:text-sm text-ink-400 mb-4 leading-relaxed">
                  Bu cihazdaki <strong>tüm yerel veriler</strong> (kütüphane, görevler, başarımlar, tutorial/akademi, ayarlar) silinir. Ağ hesabın ve bulutundaki verilerin silinmez; aynı kullanıcı adı ve şifreyle başka bir cihazdan giriş yapıp verilerini geri alabilirsin.
                </p>
                <button 
                  onClick={() => setShowDeviceResetConfirm(true)}
                  className={`${BTN_S} w-full sm:w-auto px-5 py-2.5 text-xs sm:text-sm tracking-wider`}
                  style={{ ...BTN_S_STYLE, color: '#fbbf24', border: '1px solid rgba(251, 191, 36, .45)' }}
                >
                  Cihazı Sıfırla
                </button>
              </div>

              {/* Hesabımı Sil (ağ + yerel tamamen) */}
              <div className="bg-red-950/20 border border-red-800/40 rounded-2xl p-4 sm:p-5 transition-all">
                <h3 className="text-sm sm:text-base font-bold text-red-400 mb-1.5 flex items-center gap-2">
                  <Trash2 size={18} /> Hesabımı Sil
                </h3>
                <p className="text-xs sm:text-sm text-red-400/70 mb-4 leading-relaxed">
                  Ağ hesabın, profilin ve tüm sosyal verilerin hem buluttan hem bu cihazdan <strong>tamamen</strong> silinir. Bu işlem geri alınamaz. Gerçek hesapla deneme yapmayın.
                </p>

                {confirmResetStage === 0 ? (
                  <button 
                    onClick={() => setShowDeleteWarn1(true)} 
                    className={`${BTN_S} w-full sm:w-auto px-5 py-2.5 text-xs sm:text-sm tracking-wider`}
                    style={{ ...BTN_S_STYLE, color: '#f87171', border: '1px solid rgba(248, 113, 113, .45)', background: 'rgba(248, 113, 113, .08)' }}
                  >
                    <Trash2 size={16} /> Hesabımı Sil
                  </button>
                ) : (
                  <div className="space-y-3 animate-fade-in">
                    <div className="flex items-center gap-2.5 flex-wrap p-3 rounded-[var(--r,16px)] bg-red-950/40 border border-red-800/60">
                      <span className="text-xs sm:text-sm text-red-400 font-bold w-full sm:w-auto mb-1 sm:mb-0">Onay için şifreni gir:</span>
                      <input
                        type="password"
                        value={deletePassword}
                        onChange={(e) => setDeletePassword(e.target.value)}
                        placeholder="Şifre"
                        className="flex-1 sm:w-40 px-3 py-1.5 text-xs sm:text-sm rounded border border-red-800/60 bg-red-950/30 focus:outline-none focus:border-red-500"
                      />
                      <button
                        onClick={() => {
                          if (!deletePassword) {
                            setResetCloudError('Devam etmek için şifreni gir.');
                            return;
                          }
                          setResetCloudError(null);
                          setShowDeleteWarnFinal(true);
                        }}
                        className={`${BTN_P} flex-1 sm:flex-none px-4 py-2.5 text-xs sm:text-sm`} style={BTN_P_STYLE}
                      >
                        <AlertTriangle size={14} /> Evet, Sil
                      </button>
                      <button onClick={() => { setConfirmResetStage(0); setDeletePassword(''); setResetCloudError(null); }} className={`${BTN_S} flex-1 sm:flex-none px-4 py-2.5 text-xs sm:text-sm text-ink-200`} style={BTN_S_STYLE}>
                        <X size={14} /> İptal Et
                      </button>
                    </div>
                    {resetCloudError && <p className="text-[11px] text-red-400 font-bold px-1">{resetCloudError}</p>}
                  </div>
                )}
              </div>
            </div>
          </CollapsibleSection>

          <CollapsibleSection
            title="Uygulamayı Yükle"
            icon={<Download size={18} className={installSignal.installed ? 'text-emerald-400 flex-shrink-0' : 'text-azure-400 flex-shrink-0'} />}
            badge={
              <span
                className={`text-[9px] sm:text-[10px] font-bold uppercase tracking-widest px-2 py-0.5 sm:px-2.5 sm:py-1 rounded-full border flex items-center gap-1 flex-shrink-0 ${
                  installSignal.installed
                    ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30'
                    : 'bg-azure-500/20 text-azure-400 border-azure-500/30'
                }`}
              >
                {installSignal.installed ? 'Yüklü' : 'Kurulabilir'}
              </span>
            }
            defaultOpen={!installSignal.installed}
            desc="Sinevia'yı telefonuna veya bilgisayarına uygulama olarak ekle; kendi penceresinde açılır, daha hızlı çalışır ve bildirimler için gereklidir."
          >
            <InstallAppCard />
          </CollapsibleSection>

          <CollapsibleSection
            title="Akış Görünürlüğü"
            icon={<Eye size={18} className="text-gold-400 flex-shrink-0" />}
            defaultOpen={false}
            desc="Paylaşımlarının Sinevia Ağı akışında nasıl göründüğünü belirle."
          >
            <div className="p-4 flex items-center justify-between gap-4" style={premiumRowStyle}>
              <div>
                <h3 className="text-sm font-bold text-white mb-1">İzlenenler Akışta Görünsün</h3>
                <p className="text-xs text-ink-400">Kapattığında yeni izlediklerin arkadaşlarının Sinevia Ağı akışına düşmez; geçmişin, notların ve puanların senin profilinde kalır.</p>
              </div>
              <button
                onClick={() => {
                  const next = shareWatchedInFeed === false;
                  toggleShareWatched(next);
                  showToast(next ? 'İzlenenlerin artık akışta görünüyor.' : 'İzlenenlerin akışta paylaşılmıyor.', 'info');
                }}
                role="switch"
                aria-checked={shareWatchedInFeed !== false}
                aria-label="İzlenenlerin akışta görünmesi"
                className="relative inline-flex h-6 w-11 flex-shrink-0 cursor-pointer rounded-full transition-all duration-300 ease-in-out focus:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--red-hi,#ff6b7a)] focus-visible:ring-offset-2"
                style={switchTrackStyle(shareWatchedInFeed !== false)}
              >
                <span
                  className={`pointer-events-none inline-block h-5 w-5 transform rounded-full transition duration-300 ease-in-out ${shareWatchedInFeed !== false ? 'translate-x-5' : 'translate-x-0'}`}
                  style={SWITCH_KNOB_STYLE}
                />
              </button>
            </div>

            <div className="p-4 flex items-center justify-between gap-4" style={premiumRowStyle}>
              <div>
                <h3 className="text-sm font-bold text-white mb-1">Önceden İzlenenler Akışta Görünsün</h3>
                <p className="text-xs text-ink-400">Kapattığında bu ayardan önce akışa düşen eski izleme kayıtların arkadaşlarının akışında ve profillerinde gizlenir; tekrar açtığında geri görünür.</p>
              </div>
              <button
                onClick={() => {
                  const next = sharePastWatchedInFeed === false;
                  toggleSharePastWatched(next);
                  showToast(next ? 'Önceden izlenenlerin yeniden akışta görünüyor.' : 'Önceden izlenenlerin akıştan gizlendi.', 'info');
                }}
                role="switch"
                aria-checked={sharePastWatchedInFeed !== false}
                aria-label="Önceden izlenenlerin akışta görünmesi"
                className="relative inline-flex h-6 w-11 flex-shrink-0 cursor-pointer rounded-full transition-all duration-300 ease-in-out focus:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--red-hi,#ff6b7a)] focus-visible:ring-offset-2"
                style={switchTrackStyle(sharePastWatchedInFeed !== false)}
              >
                <span
                  className={`pointer-events-none inline-block h-5 w-5 transform rounded-full transition duration-300 ease-in-out ${sharePastWatchedInFeed !== false ? 'translate-x-5' : 'translate-x-0'}`}
                  style={SWITCH_KNOB_STYLE}
                />
              </button>
            </div>
          </CollapsibleSection>

          <CollapsibleSection
            title="Uygulama Sürümü ve Güncelleme"
            icon={<RefreshCw size={18} className="text-sky-400 flex-shrink-0" />}
            defaultOpen={false}
            desc="Yeni sürüm yayınlandığında uygulama açılışta ve öne geldiğinde kendini günceller. Güncelleme takılırsa buradan zorlayabilirsin."
          >
            <div className="flex flex-col gap-2.5">
              <div className="flex items-center justify-between rounded-xl border border-white/10 bg-ink-950/50 px-3.5 py-3">
                <span className="text-xs text-ink-400">Yüklü sürüm</span>
                <span className="text-sm font-black text-white">v{APP_VERSION}</span>
              </div>
              <div className="flex flex-wrap gap-2.5">
                <button
                  onClick={handleVersionCheck}
                  disabled={isCheckingVersion}
                  className={`${BTN_P} px-4 py-2.5 text-xs sm:text-sm disabled:opacity-60`}
                  style={BTN_P_STYLE}
                >
                  <RefreshCw size={16} className={isCheckingVersion ? 'animate-spin' : ''} /> Güncellemeyi Denetle
                </button>
                <button
                  onClick={() => {
                    showToast('Uygulama yeniden yükleniyor…', 'info');
                    void forceAppUpdate();
                  }}
                  className={`${BTN_S} px-4 py-2.5 text-xs sm:text-sm text-ink-200`}
                  style={BTN_S_STYLE}
                >
                  <Download size={16} /> Yenile
                </button>
              </div>
              <p className="text-[11px] text-ink-500 leading-relaxed">
                "Yenile" yalnızca uygulama önbelleğini temizleyip en son sürümü indirir. Filmlerin,
                puanların, XP ve ayarların silinmez.
              </p>
            </div>
          </CollapsibleSection>
        </>
      )}

      {effectiveSettingsTab === 'appearance' && (
        <>
          <CollapsibleSection
            title="Görsel Atmosfer & Tema"
            icon={<Palette size={18} className="text-gold-400 flex-shrink-0" />}
            badge={
              <span className="text-[9px] sm:text-[10px] font-bold uppercase tracking-widest px-2 py-0.5 sm:px-2.5 sm:py-1 rounded-full bg-gold-500/20 text-gold-400 border border-gold-500/30 flex items-center gap-1 flex-shrink-0">
                <Sparkles size={10} /> Tam Dönüşüm
              </span>
            }
            desc="Seçtiğin tema arka planları, kartları, tüm buton renklerini ve ışık efektlerini anında dönüştürür."
          >
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 sm:gap-4">
              {THEMES.map((theme) => {
                const isSelected = (activeTheme || 'default') === theme.id;
                const ThemeIcon = theme.icon;
                return (
                  <button
                    key={theme.id}
                    onClick={() => updateTheme(theme.id)}
                    className={`relative flex flex-col justify-between p-3 sm:p-4 rounded-2xl border text-left transition-all duration-300 overflow-hidden group ${
                      isSelected ? 'border-gold-500 ring-2 ring-gold-500/30 scale-[1.02] shadow-2xl' : 'border-ink-700/60 hover:border-ink-500'
                    } ${theme.textMode === 'dark' ? 'theme-preview-dark' : 'theme-preview-light'}`}
                    style={{ backgroundColor: theme.previewBg }}
                  >
                    <div className="absolute -top-8 -right-8 w-24 h-24 rounded-full blur-2xl opacity-40 group-hover:opacity-70 transition-opacity" style={{ backgroundColor: theme.colors[0] }} />
                    <div className="absolute top-1/2 -left-8 w-20 h-20 rounded-full blur-2xl opacity-30 group-hover:opacity-60 transition-opacity" style={{ backgroundColor: theme.colors[1] }} />
                    <div className="absolute -bottom-8 right-10 w-24 h-24 rounded-full blur-2xl opacity-40 group-hover:opacity-70 transition-opacity" style={{ backgroundColor: theme.colors[2] }} />

                    <div className="relative z-10 flex items-center justify-between w-full mb-4 sm:mb-6">
                      <div className="flex items-center -space-x-1.5 sm:-space-x-2">
                        {theme.colors.map((color, i) => (
                          <span key={i} className="w-5 h-5 sm:w-6 sm:h-6 rounded-full border-2 border-black/40 shadow-sm" style={{ backgroundColor: color }} />
                        ))}
                      </div>
                      <ThemeIcon size={16} color={theme.colors[0]} className="opacity-80" />
                    </div>

                    <div className="relative z-10">
                      <div className={`font-black text-xs sm:text-sm tracking-wide truncate ${theme.textMode === 'light' ? 'text-slate-900' : 'text-white'}`}>{theme.name}</div>
                      <div className={`text-[10px] sm:text-[11px] font-medium mt-0.5 truncate ${theme.textMode === 'light' ? 'text-slate-600' : 'text-zinc-400'}`}>{theme.desc}</div>
                    </div>

                    {isSelected && <div className="absolute inset-0 border-2 border-gold-500 rounded-2xl pointer-events-none" />}
                  </button>
                );
              })}
            </div>
          </CollapsibleSection>

          <CollapsibleSection
            title="Animasyon ve Kutlama Temposu"
            icon={<Sparkles size={18} className="text-gold-400 flex-shrink-0" />}
            badge={
              (reducedMotion || fastCelebrations) && (
                <span className="text-[9px] sm:text-[10px] font-bold uppercase tracking-widest px-2 py-0.5 sm:px-2.5 sm:py-1 rounded-full bg-gold-500/20 text-gold-400 border border-gold-500/30 flex items-center gap-1 flex-shrink-0">
                  <Zap size={10} /> Aktif
                </span>
              )
            }
            desc="Süslemeleri sakinleştir veya ödül sahnelerini kısalt. Bu ayarlar sesleri değiştirmez."
          >
            <div className="space-y-2.5">
              <div className="p-4 flex items-center justify-between gap-4" style={premiumRowStyle}>
                <div>
                  <h3 className="text-sm font-bold text-white mb-1">Animasyonları azalt</h3>
                  <p className="text-xs text-ink-400">Dönen ışıklar, süsleme döngüleri ve geçişler sakinleşir. Yükleniyor göstergeleri çalışmaya devam eder.</p>
                </div>
                <button
                  onClick={toggleReducedMotion}
                  aria-pressed={!!reducedMotion}
                  role="switch"
                  aria-label="Animasyonları azalt"
                  className="relative inline-flex h-6 w-11 flex-shrink-0 cursor-pointer rounded-full transition-all duration-300 ease-in-out focus:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--red-hi,#ff6b7a)] focus-visible:ring-offset-2"
                  style={switchTrackStyle(!!reducedMotion)}
                >
                  <span
                    className={`pointer-events-none inline-block h-5 w-5 transform rounded-full transition duration-300 ease-in-out ${reducedMotion ? 'translate-x-5' : 'translate-x-0'}`}
                    style={SWITCH_KNOB_STYLE}
                  />
                </button>
              </div>

              <div className="p-4 flex items-center justify-between gap-4" style={premiumRowStyle}>
                <div>
                  <h3 className="text-sm font-bold text-white mb-1">Kutlamaları hızlı geç</h3>
                  <p className="text-xs text-ink-400">XP ve seviye atlama sahnelerini kısaltır. Görev, sözleşme ve coin ödülleri sesleriyle uyumlu kaldığı için aynı kalır.</p>
                </div>
                <button
                  onClick={toggleFastCelebrations}
                  aria-pressed={!!fastCelebrations}
                  role="switch"
                  aria-label="Kutlamaları hızlı geç"
                  className="relative inline-flex h-6 w-11 flex-shrink-0 cursor-pointer rounded-full transition-all duration-300 ease-in-out focus:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--red-hi,#ff6b7a)] focus-visible:ring-offset-2"
                  style={switchTrackStyle(!!fastCelebrations)}
                >
                  <span
                    className={`pointer-events-none inline-block h-5 w-5 transform rounded-full transition duration-300 ease-in-out ${fastCelebrations ? 'translate-x-5' : 'translate-x-0'}`}
                    style={SWITCH_KNOB_STYLE}
                  />
                </button>
              </div>
            </div>
          </CollapsibleSection>
        </>
      )}

      {effectiveSettingsTab === 'sound' && (
        <>
          <CollapsibleSection
            title="Ses Efektleri"
            icon={soundOn ? <Volume2 size={18} className="text-azure-400 flex-shrink-0" /> : <VolumeX size={18} className="text-ink-500 flex-shrink-0" />}
            badge={
              soundOn && (
                <span className="text-[9px] sm:text-[10px] font-bold uppercase tracking-widest px-2 py-0.5 sm:px-2.5 sm:py-1 rounded-full bg-azure-500/20 text-azure-400 border border-azure-500/30 flex items-center gap-1 flex-shrink-0">
                  Açık
                </span>
              )
            }
            desc="Seviye atlama, başarım ve görev tamamlama seslerini açıp kapat."
          >
            <div className="p-4 sm:p-5 flex items-center justify-between gap-4" style={premiumRowStyle}>
              <div>
                <h3 className="text-sm font-bold text-white mb-1">Ses Efektleri</h3>
                <p className="text-xs text-ink-400">Başarım, seviye atlama ve görev müziği gibi kısa efektler.</p>
              </div>
              <button
                onClick={handleToggleSound}
                aria-pressed={soundOn}
                role="switch"
                aria-label="Ses efektleri"
                className="relative inline-flex h-6 w-11 flex-shrink-0 cursor-pointer rounded-full transition-all duration-300 ease-in-out focus:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--red-hi,#ff6b7a)] focus-visible:ring-offset-2"
                style={switchTrackStyle(soundOn)}
              >
                <span
                  className={`pointer-events-none inline-block h-5 w-5 transform rounded-full transition duration-300 ease-in-out ${soundOn ? 'translate-x-5' : 'translate-x-0'}`}
                  style={SWITCH_KNOB_STYLE}
                />
              </button>
            </div>
          </CollapsibleSection>

          <CollapsibleSection
            title="Akıllı Cihaz Bildirimleri"
            icon={notificationsEnabled ? <BellRing size={18} className="text-emerald-400 flex-shrink-0 animate-pulse" /> : <BellOff size={18} className="text-ink-500 flex-shrink-0" />}
            badge={
              notificationsEnabled && (
                <span className="text-[9px] sm:text-[10px] font-bold uppercase tracking-widest px-2 py-0.5 sm:px-2.5 sm:py-1 rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 flex items-center gap-1 flex-shrink-0">
                  Aktif
                </span>
              )
            }
            desc="Film saatleri, canlı izleme sayaçları ve Sinevia Ağı'ndaki tüm mesaj ve arkadaşlık bildirimleri."
          >
            <div className="p-4 sm:p-5" style={premiumRowStyle}>
              <div className="flex items-center justify-between gap-4">
                <div>
                  <h3 className="text-sm font-bold text-white mb-1">Cihaz Bildirimleri (Push API)</h3>
                  <p className="text-xs text-ink-400">Tarayıcının sana bilgisayarında/telefonunda bildirim göndermesine izin ver.</p>
                </div>
                <button
                  onClick={async () => {
                    if (notificationsEnabled) {
                      toggleNotifications(false);
                      if (agentId) void removePushSubscription(agentId);
                      showToast('Ana bildirim sistemi kapatıldı.', 'info');
                      return;
                    }

                    if (!agentId) {
                      showToast('Bildirimler için önce Sinevia Ağı hesabına giriş yapmalısın.', 'warning');
                      return;
                    }

                    const support = getPushSupportStatus();
                    if (support === 'ios-install-required') {
                      showToast(
                        'iPhone/iPad\'de bildirim için siteyi Safari\'de açıp "Ana Ekrana Ekle" ile yükle, sonra uygulamayı ana ekrandan başlat.',
                        'warning',
                      );
                      return;
                    }
                    if (support === 'missing-key') {
                      showToast('Bildirim altyapısı henüz kurulmadı (VAPID anahtarı yok).', 'error');
                      return;
                    }
                    if (support === 'unsupported') {
                      showToast('Kullandığınız tarayıcı bildirimleri desteklemiyor.', 'error');
                      return;
                    }

                    const result = await ensurePushSubscription(agentId);
                    if (result.ok) {
                      toggleNotifications(true);
                      showToast('Harika! Bildirim izni alındı ve bu cihaz kaydedildi.', 'success');
                    } else if (result.reason === 'denied') {
                      showToast('Bildirim izni reddedildi. Tarayıcı ayarlarından izin vermelisin.', 'warning');
                    } else {
                      showToast(result.message, 'error');
                    }
                  }}
                  role="switch"
                  aria-checked={notificationsEnabled}
                  aria-label="Cihaz bildirimleri"
                  className="relative inline-flex h-6 w-11 flex-shrink-0 cursor-pointer rounded-full transition-all duration-300 ease-in-out focus:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--red-hi,#ff6b7a)] focus-visible:ring-offset-2"
                  style={switchTrackStyle(!!notificationsEnabled)}
                >
                  <span
                    className={`pointer-events-none inline-block h-5 w-5 transform rounded-full transition duration-300 ease-in-out ${notificationsEnabled ? 'translate-x-5' : 'translate-x-0'}`}
                    style={SWITCH_KNOB_STYLE}
                  />
                </button>
              </div>

              {notificationsEnabled && (
                <div className="mt-4 pt-4 border-t border-ink-800 space-y-3">
                  <h4 className="text-[10px] font-black text-ink-500 uppercase tracking-widest mb-3">Sosyal Ağ Bildirim Tercihleri</h4>
              
                  <div className="flex items-center justify-between p-2.5 bg-white/[.03] rounded-[var(--r-sm,10px)] border border-white/[.07]">
                    <div className="flex items-center gap-2.5">
                      <div className="w-7 h-7 rounded-lg bg-azure-500/10 text-azure-400 flex items-center justify-center"><MessageSquare size={13} /></div>
                      <div>
                        <span className="text-xs font-bold text-white block">Sohbet Mesajları</span>
                        <span className="text-[9px] text-ink-500 font-medium">Biri sana mesaj attığında</span>
                      </div>
                    </div>
                    <button
                      onClick={() => toggleSpecificNotification('notifyMessages', notifyMessages === false ? true : false)}
                      role="switch"
                      aria-checked={notifyMessages !== false}
                      aria-label="Sohbet mesajı bildirimleri"
                      className="relative inline-flex h-5 w-9 flex-shrink-0 cursor-pointer rounded-full transition-all duration-300 ease-in-out"
                      style={switchTrackStyle(notifyMessages !== false)}
                    >
                      <span
                        className={`pointer-events-none inline-block h-4 w-4 transform rounded-full transition duration-300 ease-in-out ${notifyMessages !== false ? 'translate-x-4' : 'translate-x-0'}`}
                        style={SWITCH_KNOB_STYLE}
                      />
                    </button>
                  </div>

                  <div className="flex items-center justify-between p-2.5 bg-white/[.03] rounded-[var(--r-sm,10px)] border border-white/[.07]">
                    <div className="flex items-center gap-2.5">
                      <div className="w-7 h-7 rounded-lg bg-emerald-500/10 text-emerald-400 flex items-center justify-center"><UserPlus size={13} /></div>
                      <div>
                        <span className="text-xs font-bold text-white block">Arkadaşlık İstekleri</span>
                        <span className="text-[9px] text-ink-500 font-medium">Ağına katılmak istediklerinde</span>
                      </div>
                    </div>
                    <button
                      onClick={() => toggleSpecificNotification('notifyFriendRequests', notifyFriendRequests === false ? true : false)}
                      role="switch"
                      aria-checked={notifyFriendRequests !== false}
                      aria-label="Arkadaşlık isteği bildirimleri"
                      className="relative inline-flex h-5 w-9 flex-shrink-0 cursor-pointer rounded-full transition-all duration-300 ease-in-out"
                      style={switchTrackStyle(notifyFriendRequests !== false)}
                    >
                      <span
                        className={`pointer-events-none inline-block h-4 w-4 transform rounded-full transition duration-300 ease-in-out ${notifyFriendRequests !== false ? 'translate-x-4' : 'translate-x-0'}`}
                        style={SWITCH_KNOB_STYLE}
                      />
                    </button>
                  </div>

                  <div className="flex items-center justify-between p-2.5 bg-white/[.03] rounded-[var(--r-sm,10px)] border border-white/[.07]">
                    <div className="flex items-center gap-2.5">
                      <div className="w-7 h-7 rounded-lg bg-violet-500/10 text-violet-400 flex items-center justify-center"><Gift size={13} /></div>
                      <div>
                        <span className="text-xs font-bold text-white block">Gelen Listeler</span>
                        <span className="text-[9px] text-ink-500 font-medium">Sana tavsiye gönderildiğinde</span>
                      </div>
                    </div>
                    <button
                      onClick={() => toggleSpecificNotification('notifyLists', notifyLists === false ? true : false)}
                      role="switch"
                      aria-checked={notifyLists !== false}
                      aria-label="Gelen liste bildirimleri"
                      className="relative inline-flex h-5 w-9 flex-shrink-0 cursor-pointer rounded-full transition-all duration-300 ease-in-out"
                      style={switchTrackStyle(notifyLists !== false)}
                    >
                      <span
                        className={`pointer-events-none inline-block h-4 w-4 transform rounded-full transition duration-300 ease-in-out ${notifyLists !== false ? 'translate-x-4' : 'translate-x-0'}`}
                        style={SWITCH_KNOB_STYLE}
                      />
                    </button>
                  </div>

                  <div className="pt-3 mt-1 border-t border-ink-800/70 flex flex-col gap-2">
                    <button
                      onClick={() => {
                        if (getNotificationPermission() !== 'granted') {
                          showToast('Önce bildirim izni vermelisin. Yukarıdaki ana anahtarı aç.', 'warning');
                          return;
                        }
                        showAppNotification('Sinevia', {
                          body: 'Bildirimler çalışıyor. Bu, uygulama açıkken gösterilen yerel testtir.',
                          tag: 'sinevia-local-test',
                        });
                        showToast('Yerel test bildirimi gönderildi.', 'success');
                      }}
                      className={`${BTN_P} px-3 py-2 text-[10px] rounded-[var(--r-sm,10px)] self-start`}
                      style={BTN_P_STYLE}
                    >
                      <BellRing size={13} /> Yerel Test Bildirimi
                    </button>

                    <button
                      onClick={async () => {
                        if (!agentId) return;
                        const result = await ensurePushSubscription(agentId);
                        if (!result.ok) {
                          showToast(result.message, 'error');
                          return;
                        }
                        const { data: testResult, error: testError } = await supabase.rpc('push_self_test');
                        if (testError) {
                          showToast('Test isteği gönderilemedi: ' + testError.message, 'error');
                          return;
                        }
                        if (!testResult?.ok) {
                          const reason = testResult?.reason;
                          const message =
                            reason === 'pg_net_missing'
                              ? 'Sunucuda pg_net eklentisi kapalı. Supabase > Database > Extensions bölümünden açın.'
                              : reason === 'no_identity'
                                ? 'Ağ hesabı kimliği bulunamadı. Çıkış yapıp tekrar giriş yapın.'
                                : reason === 'dispatch_failed'
                                  ? 'Sunucu isteği gönderemedi: ' + (testResult?.detail || 'bilinmeyen hata')
                                  : 'Test isteği gönderilemedi (' + (reason || testResult?.error || 'bilinmeyen') + ').';
                          showToast(message, 'error');
                          return;
                        }
                        showToast('Sunucuya test isteği iletildi. Şimdi uygulamayı kapatabilirsin; bildirim hemen gelir.', 'success');

                        // Bloklamadan kısa bir süre sonra sunucu cevabını incele:
                        // hatanın gerçek nedenini (VAPID uyuşmazlığı, push servisi reddi) göster.
                        window.setTimeout(async () => {
                          try {
                            const { data: status } = await supabase.rpc('push_pipeline_status');
                            const last = Array.isArray(status?.recent_responses) ? status.recent_responses[0] : null;
                            const httpCode = Number(last?.status_code || 0);
                            let body: any = null;
                            try {
                              body = JSON.parse(String(last?.body_preview || ''));
                            } catch {
                              body = null;
                            }
                            if (httpCode >= 300) {
                              showToast(`Sunucu bildirimi gönderemedi (HTTP ${httpCode}): ${String(last?.error_msg || '').slice(0, 120)}`, 'error');
                              return;
                            }
                            if (body?.vapidPublicKey) {
                              const expectedKey = await resolveVapidPublicKey();
                              if (expectedKey && body.vapidPublicKey !== expectedKey) {
                                showToast(
                                  'Sunucu ile abonelik anahtarı uyuşmuyor. Supabase Edge Function secret VAPID_PUBLIC_KEY, push_config tablosundaki anahtarla aynı olmalı.',
                                  'error',
                                );
                                return;
                              }
                            }
                            if (Array.isArray(body?.errors) && body.errors.length > 0) {
                              const first = body.errors[0];
                              const detail = first?.body || first?.message || `HTTP ${first?.statusCode || '?'}`;
                              showToast(
                                `Cihaza ulaşılamadı (${first?.statusCode || '?'}${first?.endpointHost ? ' · ' + first.endpointHost : ''}): ${String(detail).slice(0, 130)}`,
                                'error',
                              );
                              return;
                            }
                            if (Number(body?.sent) > 0) {
                              showToast('Sunucu bildirimi cihaza iletti. Gelmediyse sistem bildirim ayarlarını kontrol et.', 'info');
                            }
                          } catch {
                            /* teşhis başarısız olsa da test akışı bozulmasın */
                          }
                        }, 3000);
                      }}
                      className={`${BTN_P} px-3 py-2 text-[10px] rounded-[var(--r-sm,10px)] self-start`}
                      style={BTN_P_STYLE}
                    >
                      <BellRing size={13} /> Kapalıyken Bildirim Testi
                    </button>

                    {getNotificationPermission() !== 'granted' && (
                      <p className="text-[9px] text-amber-400 font-medium leading-relaxed">
                        Tarayıcı bildirim izni kapalı görünüyor. Telefon/tarayıcı ayarlarından Sinevia için
                        bildirimlere izin ver.
                      </p>
                    )}
                    <p className="text-[9px] text-ink-500 leading-relaxed">
                      Uygulama kapalıyken de bildirim almak için bu cihazın kayıtlı olması gerekir.
                      {isIosDevice() && !isStandalonePwa()
                        ? ' iPhone/iPad: siteyi Safari\'de "Ana Ekrana Ekle" ile yükleyip oradan açmalısın.'
                        : ''}
                    </p>

                    {!installSignal.installed && (
                      <button
                        onClick={() => {
                          // Kurulum bölümü kendi açık/kapalı durumunu localStorage'da tutuyor;
                          // sekmeyi değiştirmeden önce bölümü açık olarak işaretle.
                          try {
                            localStorage.setItem('sinevia_settings_section_Uygulamayı Yükle', 'true');
                          } catch {}
                          setActiveSettingsTab('general');
                          showToast('Genel sekmesinde "Uygulamayı Yükle" adımları açıldı.', 'info');
                        }}
                        className={`${BTN_S} px-3 py-2 text-[10px] rounded-[var(--r-sm,10px)] self-start`}
                        style={BTN_S_STYLE}
                      >
                        <Download size={13} /> Kurulum Adımlarını Göster
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          </CollapsibleSection>

          <TempSoundPlayer />
        </>
      )}

      {!isMobileViewport && effectiveSettingsTab === 'shortcuts' && (
        <ShortcutsPanel />
      )}

      {effectiveSettingsTab === 'library' && (
        <>
          <CollapsibleSection
            title="Puanlama Kriterleri"
            icon={<SlidersHorizontal size={18} className="text-gold-400 flex-shrink-0" />}
            defaultOpen={false}
            desc="Detaylı puanlama sisteminde kullanılacak alt kırılımları ve ağırlıklarını (1-10) belirle."
          >
            <div className="flex items-start sm:items-center justify-between gap-2 mb-4">
              <div className="hidden sm:block" />
              <button
                onClick={() => (isAddingCrit ? resetCritForm() : setIsAddingCrit(true))}
                className={`${isAddingCrit ? BTN_S : BTN_P} flex-shrink-0 px-3 py-2 text-xs`}
                style={isAddingCrit ? { ...BTN_S_STYLE, color: 'var(--text-main, #f4f4f2)' } : BTN_P_STYLE}
              >
                {isAddingCrit ? <X size={15} /> : <Plus size={15} />}
                <span>{isAddingCrit ? 'İptal' : 'Yeni Kriter'}</span>
              </button>
            </div>

            {isAddingCrit && (
              <div className="mb-5 p-3.5 sm:p-4 space-y-4 animate-fade-in" style={premiumRowStyle}>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-xs font-bold text-ink-400 mb-1.5 uppercase tracking-wider">Kriter Adı</label>
                    <input
                      type="text"
                      value={critName}
                      onChange={(e) => setCritName(e.target.value)}
                      placeholder="Örn: Senaryo, Müzik, Atmosfer..."
                      className="w-full px-3 py-2 text-xs sm:text-sm text-white focus:border-gold-500/50 outline-none"
                      style={{ background: 'var(--bg-base, #0a0a0d)', border: `1px solid ${PREMIUM_LINE}`, borderRadius: PREMIUM_RADIUS }}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-ink-400 mb-1.5 uppercase tracking-wider flex justify-between">
                      <span>Etki Ağırlığı</span>
                      <span className="text-gold-400">{critWeight} / 10</span>
                    </label>
                    <input type="range" min="1" max="10" value={critWeight} onChange={(e) => setCritWeight(Number(e.target.value))} className="w-full mt-2 accent-gold-500" />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-ink-400 mb-1.5 uppercase tracking-wider">Geçerli Olduğu Tip</label>
                    <div className="flex p-1" style={{ background: 'var(--bg-base, #0a0a0d)', border: `1px solid ${PREMIUM_LINE}`, borderRadius: PREMIUM_RADIUS }}>
                      <button onClick={() => setCritAppliesTo('both')} className={`flex-1 text-xs py-1.5 rounded-[var(--r-sm,10px)] font-bold transition-all ${critAppliesTo === 'both' ? 'bg-white/10 text-white' : 'text-ink-500 hover:text-ink-300'}`}>Tümü</button>
                      <button onClick={() => setCritAppliesTo('movie')} className={`flex-1 text-xs py-1.5 rounded-[var(--r-sm,10px)] font-bold transition-all ${critAppliesTo === 'movie' ? 'bg-white/10 text-white' : 'text-ink-500 hover:text-ink-300'}`}>Film</button>
                      <button onClick={() => setCritAppliesTo('series')} className={`flex-1 text-xs py-1.5 rounded-[var(--r-sm,10px)] font-bold transition-all ${critAppliesTo === 'series' ? 'bg-white/10 text-white' : 'text-ink-500 hover:text-ink-300'}`}>Dizi</button>
                    </div>
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-bold text-ink-400 mb-1.5 uppercase tracking-wider">
                    Özel Tür Filtresi <span className="text-[10px] text-ink-500 font-normal lowercase">(Boş bırakırsan her türde çıkar)</span>
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {genres.map((g) => (
                      <button
                        key={g}
                        onClick={() => toggleCritGenre(g)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors ${
                          critGenres.includes(g) ? 'bg-gold-500/20 text-gold-300 border-gold-500/40' : 'text-ink-500 border-ink-800 hover:border-ink-600'
                        }`}
                        style={{ background: critGenres.includes(g) ? 'var(--blob-1, rgba(245, 158, 11, 0.15))' : 'var(--bg-base, #0a0a0d)' }}
                      >
                        {g}
                      </button>
                    ))}
                  </div>
                </div>
                <button onClick={handleSaveCriterion} disabled={!critName.trim()} className={`${BTN_P} w-full py-2.5 text-xs sm:text-sm`} style={BTN_P_STYLE}>
                  {editingCritId ? 'Kriteri Güncelle' : 'Kriteri Kaydet'}
                </button>
              </div>
            )}

            {!criteria || criteria.length === 0 ? (
              <p className="text-sm text-ink-500">Henüz hiçbir kriter eklenmedi.</p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3">
                {criteria.map((c) => (
                  <div
                    key={c.id}
                    className="rounded-[var(--r-sm,10px)] p-3 flex flex-col gap-2 transition-all"
                    style={{
                      background: editingCritId === c.id ? 'rgba(255,255,255,.06)' : 'rgba(255,255,255,.03)',
                      border: `1px solid ${editingCritId === c.id ? 'rgba(255,255,255,.22)' : PREMIUM_LINE_SOFT}`,
                    }}
                  >
                    <div className="flex items-start justify-between">
                      <div>
                        <h4 className="text-xs sm:text-sm font-bold text-white">{c.name}</h4>
                        <div className="text-[10px] text-ink-400 mt-1 flex gap-1.5">
                          <span className="px-1.5 py-0.5 rounded border font-bold text-gold-400" style={{ background: 'var(--bg-base, #0a0a0d)', borderColor: PREMIUM_LINE }}>Ağırlık: {c.weight}</span>
                          <span className="px-1.5 py-0.5 rounded border" style={{ background: 'var(--bg-base, #0a0a0d)', borderColor: PREMIUM_LINE }}>{c.appliesTo === 'both' ? 'Film + Dizi' : c.appliesTo === 'movie' ? 'Sadece Film' : 'Sadece Dizi'}</span>
                        </div>
                      </div>
                      <div className="flex items-center gap-1">
                        <button onClick={() => handleEditCrit(c)} className="p-1.5 text-ink-400 hover:text-gold-400 transition-all" style={{ background: 'var(--bg-base, #0a0a0d)', border: `1px solid ${PREMIUM_LINE}`, borderRadius: PREMIUM_RADIUS }}><Edit2 size={13} /></button>
                        <button onClick={() => setDeleteCritTarget(c.id)} className="p-1.5 text-ink-400 hover:text-red-400 transition-all" style={{ background: 'var(--bg-base, #0a0a0d)', border: `1px solid ${PREMIUM_LINE}`, borderRadius: PREMIUM_RADIUS }}><Trash2 size={13} /></button>
                      </div>
                    </div>
                    {c.genres.length > 0 && <div className="text-[10px] text-ink-400 truncate mt-0.5">Sadece: {c.genres.join(', ')}</div>}
                  </div>
                ))}
              </div>
            )}
          </CollapsibleSection>

          <CollapsibleSection
            title="Değerlendirme Başlıkları"
            icon={<Award size={18} className="text-gold-400 flex-shrink-0" />}
            desc="Puanlama sırasında seçebileceğin hızlı değerlendirme rozetlerini ekle, düzenle veya sil."
          >
            <div className="flex flex-col sm:flex-row gap-2 mb-3">
              <div className="flex p-1 flex-shrink-0" style={{ background: 'var(--bg-base, #0a0a0d)', border: `1px solid ${PREMIUM_LINE}`, borderRadius: PREMIUM_RADIUS }}>
                <button onClick={() => setNewTagSentiment('positive')} className={`flex items-center gap-1 text-xs py-1.5 px-3 rounded-[var(--r-sm,10px)] font-bold transition-all ${newTagSentiment === 'positive' ? 'bg-emerald-500/20 text-emerald-400' : 'text-ink-500 hover:text-ink-300'}`}>
                  <ThumbsUp size={13} /> Övgü
                </button>
                <button onClick={() => setNewTagSentiment('negative')} className={`flex items-center gap-1 text-xs py-1.5 px-3 rounded-[var(--r-sm,10px)] font-bold transition-all ${newTagSentiment === 'negative' ? 'bg-red-500/20 text-red-400' : 'text-ink-500 hover:text-ink-300'}`}>
                  <ThumbsDown size={13} /> Eleştiri
                </button>
              </div>
              <input
                type="text"
                value={newReviewTag}
                onChange={(e) => setNewReviewTag(e.target.value)}
                placeholder="Yeni başlık adı..."
                className="flex-1 px-3.5 py-2 text-xs sm:text-sm text-ink-100 placeholder-ink-500 focus:outline-none focus:border-gold-500/50 transition-all"
                style={{ background: 'var(--bg-base, #0a0a0d)', border: `1px solid ${PREMIUM_LINE}`, borderRadius: PREMIUM_RADIUS }}
                onKeyDown={(e) => e.key === 'Enter' && handleAddReviewTag()}
              />
              <button onClick={handleAddReviewTag} disabled={!newReviewTag.trim()} className={`${BTN_P} px-3.5 py-2 text-xs sm:text-sm`} style={BTN_P_STYLE}>
                <Plus size={16} /> Ekle
              </button>
            </div>

            <div className="mb-4">
              <div className="flex items-center gap-2 mb-2">
                <ThumbsUp size={14} className="text-emerald-400" />
                <span className="text-xs font-black uppercase tracking-wider text-emerald-400">Övgü Yorumları</span>
                <span className="text-[10px] text-ink-500">{positiveTags.length}</span>
              </div>
              {positiveTags.length > 0 ? (
                <div className="flex flex-wrap gap-1.5 sm:gap-2">
                  {positiveTags.map(renderTagChip)}
                </div>
              ) : (
                <p className="text-xs text-ink-500 italic">Henüz övgü başlığı yok.</p>
              )}
            </div>

            <div>
              <div className="flex items-center gap-2 mb-2">
                <ThumbsDown size={14} className="text-red-400" />
                <span className="text-xs font-black uppercase tracking-wider text-red-400">Eleştiriler</span>
                <span className="text-[10px] text-ink-500">{negativeTags.length}</span>
              </div>
              {negativeTags.length > 0 ? (
                <div className="flex flex-wrap gap-1.5 sm:gap-2">
                  {negativeTags.map(renderTagChip)}
                </div>
              ) : (
                <p className="text-xs text-ink-500 italic">Henüz eleştiri başlığı yok.</p>
              )}
            </div>
          </CollapsibleSection>

          <CollapsibleSection
            title="Tür Yönetimi"
            icon={<Tag size={18} className="text-gold-400 flex-shrink-0" />}
            defaultOpen={false}
            desc="Film ve dizi eklerken seçilecek türleri ekle veya sil."
          >
            <div className="flex gap-2 mb-3.5">
              <input
                type="text"
                value={newGenre}
                onChange={(e) => setNewGenre(e.target.value)}
                placeholder="Yeni tür adı..."
                className="flex-1 bg-ink-800/80 border border-ink-700 rounded-xl px-3.5 py-2 text-xs sm:text-sm text-ink-100 placeholder-ink-500 focus:outline-none focus:border-gold-500/50 transition-all"
                onKeyDown={(e) => e.key === 'Enter' && handleAddGenre()}
              />
              <button onClick={handleAddGenre} disabled={!newGenre.trim()} className={`${BTN_P} px-3.5 py-2 text-xs sm:text-sm`} style={BTN_P_STYLE}>
                <Plus size={16} /> Ekle
              </button>
            </div>

            <div className="flex flex-wrap gap-1.5 sm:gap-2">
              {genres.map((g) => (
                <div key={g} className="flex items-center gap-1.5 bg-ink-800 border border-ink-700 rounded-full pl-3 pr-2 py-1 hover:border-gold-500/50 transition-colors">
                  {editingGenre === g ? (
                    <>
                      <input
                        type="text"
                        value={editGenreName}
                        onChange={(e) => setEditGenreName(e.target.value)}
                        className="bg-ink-950 border border-gold-500 rounded px-1.5 py-0.5 text-xs sm:text-sm text-ink-100 focus:outline-none w-24"
                        onKeyDown={(e) => { if (e.key === 'Enter' && editGenreName.trim()) { renameGenre(g, editGenreName); setEditingGenre(null); } }}
                      />
                      <button onClick={() => { if (editGenreName.trim()) { renameGenre(g, editGenreName); setEditingGenre(null); } }} className="text-green-400 hover:text-green-300 transition-colors"><Check size={13} /></button>
                      <button onClick={() => setEditingGenre(null)} className="text-ink-400 hover:text-ink-200 transition-colors"><X size={13} /></button>
                    </>
                  ) : (
                    <>
                      <span className="text-xs sm:text-sm text-ink-200">{g}</span>
                      <button onClick={() => { setEditingGenre(g); setEditGenreName(g); }} className="text-ink-400 hover:text-gold-400 transition-colors"><Edit2 size={12} /></button>
                      <button onClick={() => setDeleteGenreTarget(g)} className="text-ink-400 hover:text-red-400 transition-colors"><X size={13} /></button>
                    </>
                  )}
                </div>
              ))}
            </div>
          </CollapsibleSection>

          <CollapsibleSection
            title="Koleksiyon Yönetimi"
            icon={<Boxes size={18} className="text-azure-400 flex-shrink-0" />}
            defaultOpen={false}
            desc="Koleksiyonların (evren/seri) adını düzenle veya sil."
          >
            <div className="flex gap-2 mb-3.5">
              <input
                type="text"
                value={newCollection}
                onChange={(e) => setNewCollection(e.target.value)}
                placeholder="Yeni koleksiyon adı..."
                className="flex-1 bg-ink-800/80 border border-ink-700 rounded-xl px-3.5 py-2 text-xs sm:text-sm text-ink-100 placeholder-ink-500 focus:outline-none focus:border-azure-500/50 transition-all"
                onKeyDown={(e) => e.key === 'Enter' && handleAddCollection()}
              />
              <button onClick={handleAddCollection} disabled={!newCollection.trim()} className={`${BTN_P} px-3.5 py-2 text-xs sm:text-sm`} style={BTN_P_STYLE}>
                <Plus size={16} /> Ekle
              </button>
            </div>

            {collections.length === 0 ? (
              <p className="text-sm text-ink-500">Henüz koleksiyon yok.</p>
            ) : (
              <div className="space-y-2">
                {collections.map((c) => {
                  const movieCount = movies.filter((m) => m.collectionId === c.id).length;
                  return (
                    <div key={c.id} className="flex items-center gap-2 bg-ink-800/80 border border-ink-700 rounded-xl px-3 py-2.5 hover:border-azure-500/50 transition-colors">
                      {editingColl === c.id ? (
                        <>
                          <input
                            type="text"
                            value={editCollName}
                            onChange={(e) => setEditCollName(e.target.value)}
                            className="flex-1 bg-ink-950 border border-ink-600 rounded-lg px-2.5 py-1 text-xs sm:text-sm text-ink-100 focus:outline-none"
                            onKeyDown={(e) => { if (e.key === 'Enter') { renameCollection(c.id, editCollName); setEditingColl(null); } }}
                          />
                          <button onClick={() => { renameCollection(c.id, editCollName); setEditingColl(null); }} className="text-green-400 hover:text-green-300 transition-colors"><Check size={16} /></button>
                          <button onClick={() => setEditingColl(null)} className="text-ink-400 hover:text-ink-200 transition-colors"><X size={16} /></button>
                        </>
                      ) : (
                        <>
                          <Boxes size={15} className="text-azure-400 flex-shrink-0" />
                          <span className="flex-1 text-xs sm:text-sm font-medium text-ink-200 truncate">{c.name}</span>
                          <span className="text-[11px] text-ink-400 flex-shrink-0">{movieCount} film</span>
                          <button onClick={() => { setEditingColl(c.id); setEditCollName(c.name); }} className="text-ink-400 hover:text-ink-200 transition-colors p-1"><Edit2 size={14} /></button>
                          <button
                            onClick={() => {
                              if (confirmDeleteColl === c.id) { deleteCollection(c.id); setConfirmDeleteColl(null); }
                              else { setConfirmDeleteColl(c.id); setTimeout(() => setConfirmDeleteColl(null), 2000); }
                            }}
                            className="text-ink-400 hover:text-red-400 transition-colors p-1"
                          >
                            {confirmDeleteColl === c.id ? <span className="text-[11px] font-bold text-red-400">Sil?</span> : <Trash2 size={14} />}
                          </button>
                        </>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </CollapsibleSection>

          <CollapsibleSection
            title="Alternatif İzleme Kaynağı"
            icon={<PlayCircle size={18} className="text-azure-400 flex-shrink-0" />}
            defaultOpen={false}
            desc="Uygulama içinde filmleri alternatif sunuculardan izlemek istiyorsan bir şablon belirle."
          >
            <div className="text-xs p-3 bg-ink-950 rounded-xl border border-ink-800 space-y-2 mb-3.5">
              <div className="leading-relaxed">
                <span className="font-bold text-ink-300 block mb-1">Parametreler:</span>
                <span className="text-gold-400">{'{imdb}'}</span> : IMDB Kodu |{' '}
                <span className="text-gold-400">{'{title}'}</span> : Film Adı |{' '}
                <span className="text-gold-400">{'{year}'}</span> : Yıl
              </div>
              <div className="pt-2 border-t border-ink-800">
                <span className="text-emerald-400 font-bold block mb-1">Otomatik İlk Sonuca Gitme Örneği:</span>
                <code className="text-[11px] text-azure-300 bg-ink-900 px-2.5 py-1.5 rounded-lg block select-all border border-ink-800 overflow-x-auto whitespace-nowrap">
                  https://duckduckgo.com/?q=\site:hdfilmcehennemi.nl+{'{title}'}+{'{year}'}
                </code>
              </div>
            </div>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={altTemplate}
                onChange={(e) => setAltTemplate(e.target.value)}
                placeholder="Örn: https://duckduckgo.com/?q=\site:hdfilmcehennemi.nl+{title}+{year}"
                className="flex-1 bg-ink-800/80 border border-ink-700 rounded-xl px-3.5 py-2.5 text-ink-100 placeholder-ink-500 focus:outline-none focus:border-gold-500/50 transition-all text-xs sm:text-sm"
              />
              <button
                onClick={() => updateAltWatchTemplate(altTemplate)}
                className={`${BTN_P} px-4 py-2.5 text-xs sm:text-sm`}
                style={BTN_P_STYLE}
              >
                <Check size={16} /> Kaydet
              </button>
            </div>
          </CollapsibleSection>

          <CollapsibleSection
            title="Hızlı Aksiyon Köprüsü & Şablonlar"
            icon={<ExternalLink size={18} className="text-azure-400 flex-shrink-0" />}
            defaultOpen={false}
            desc="Kartlarda ve detay penceresinde tek tıkla dış sitelere açılan şablonlar. Placeholder'lar medya bilgisinden otomatik doldurulur."
          >
            <ActionBridgeSection
              actions={externalActions}
              onSave={(actions) => {
                setExternalActions(actions);
                showToast('Hızlı aksiyon köprüsü şablonları kaydedildi.');
              }}
            />
          </CollapsibleSection>

          <CollapsibleSection
            title="Düello Sayısı"
            icon={<Gamepad2 size={18} className="text-gold-400 flex-shrink-0" />}
            badge={
              <span className="text-[9px] sm:text-[10px] font-bold uppercase tracking-widest px-2 py-0.5 sm:px-2.5 sm:py-1 rounded-full bg-gold-500/20 text-gold-400 border border-gold-500/30 flex items-center gap-1 flex-shrink-0">
                <Zap size={10} /> {duelRounds || 10} Tur
              </span>
            }
            desc="Puan düellosunun tur sayısını seç. Daha çok tur, puanların daha isabetli kalibre edilmesini sağlar."
          >
            <div className="grid grid-cols-5 gap-2 sm:gap-3">
              {[10, 15, 20, 30, 50].map((rounds) => {
                const isSelected = (duelRounds || 10) === rounds;
                return (
                  <button
                    key={rounds}
                    type="button"
                    onClick={() => setDuelRounds(rounds)}
                    aria-pressed={isSelected}
                    className={`py-3 rounded-xl border font-black text-sm sm:text-base tabular-nums transition-all active:scale-[0.97] ${
                      isSelected
                        ? 'border-[color:var(--red,var(--color-1,#e8384f))] text-[color:var(--text-main,#f4f4f2)]'
                        : 'border-ink-700/60 text-ink-300 hover:border-ink-500'
                    }`}
                    style={{
                      background: isSelected
                        ? 'color-mix(in srgb, var(--red, var(--color-1, #e8384f)) 18%, transparent)'
                        : 'rgba(255,255,255,.03)',
                    }}
                  >
                    {rounds}
                  </button>
                );
              })}
            </div>
            <p className="text-[10px] sm:text-xs text-ink-400 mt-3 leading-relaxed">
              Yeni tur sayısı bir sonraki düello oturumundan itibaren geçerli olur.
            </p>
          </CollapsibleSection>
        </>
      )}

      {effectiveSettingsTab === 'data' && (
        <>
          <CollapsibleSection
            title="Dış Kaynak Aktarımı"
            icon={<FileText size={18} className="text-sky-400 flex-shrink-0" />}
            defaultOpen={false}
            desc="Letterboxd, Trakt veya IMDb CSV dosyalarını tarayıcında okuyup koleksiyonuna aktar. Tüm işlem cihazında yapılır; dosyalar sunucuya gönderilmez."
          >
            <div className="flex flex-col gap-2.5">
              <button
                onClick={() => setShowMigration(true)}
                className={`${BTN_P} px-4 py-2.5 text-xs sm:text-sm self-start`}
                style={BTN_P_STYLE}
              >
                <Upload size={16} /> CSV Aktarımını Başlat
              </button>
              <div className="rounded-xl px-3.5 py-3 text-[11px] text-ink-400 leading-relaxed" style={{ background: 'rgba(56,189,248,.06)', border: '1px solid rgba(56,189,248,.16)' }}>
                <b className="text-sky-200">İzlenen / izlenecek ayrımı:</b> Puanı olan izlenmiş kayıtlar <b>Önceden İzlenenler</b>’e, puanı olmayanlar ve izleme listesi kayıtları ise <b>Filmler / Diziler</b> listesine izlenecek olarak eklenir. Kütüphanede zaten olanlar çoğaltılmaz; izlenenler listeden çıkarılıp geçmişe taşınır. Uygun geçmiş izleme ve ekleme başarımları kazanılır; günlük/haftalık görevler ve sözleşmeler etkilenmez. <b className="text-amber-200">Büyük Göç</b> başarımı da açılır.
              </div>
              <p className="text-[10px] text-ink-500">
                Desteklenen dosyalar: Letterboxd <b>diary.csv / ratings.csv / watched.csv / watchlist.csv</b> · Trakt <b>history.csv / ratings.csv / watchlist.csv</b> · IMDb <b>ratings.csv / watchlist.csv</b>
              </p>
            </div>
          </CollapsibleSection>

          <CollapsibleSection
            title="Liste Paylaş (JSON)"
            icon={<Film size={18} className="text-violet-400 flex-shrink-0" />}
            defaultOpen={false}
            desc="Film ve dizi listeni (izlenen / izlenmemiş durumlarıyla) hafif bir JSON dosyası olarak indir; birinden gelen liste dosyasını da yükleyip eksikleri seçerek aktarabilirsin."
          >
            <div className="grid grid-cols-2 sm:flex gap-2.5">
              <button
                onClick={handleShareExport}
                className={`${BTN_P} px-4 py-2.5 text-xs sm:text-sm`}
                style={BTN_P_STYLE}
              >
                <Download size={16} /> Listeyi İndir
              </button>
              <button
                onClick={() => shareFileRef.current?.click()}
                className={`${BTN_S} px-4 py-2.5 text-xs sm:text-sm text-ink-200`}
                style={BTN_S_STYLE}
              >
                <Upload size={16} /> Liste Yükle
              </button>
              <input ref={shareFileRef} type="file" accept="application/json" onChange={handleShareImportFile} className="hidden" />
            </div>
            <p className="text-[11px] text-ink-500 mt-2.5">
              İndirilen dosya sadece liste verisini taşır (puanlar, izleme durumu, koleksiyonlar) — tam yedekten küçüktür.
            </p>
          </CollapsibleSection>

          <CollapsibleSection
            title="Bulut Eşitleme"
            icon={<Upload size={18} className="text-sky-400 flex-shrink-0" />}
            defaultOpen={false}
            desc="Cihazındaki veriler ile buluttaki kayıt arasında fark varsa buradan bu cihazdakini buluta gönderebilirsin."
          >
            <div className="flex flex-col gap-2.5">
              <button
                onClick={() => setCloudUploadConfirmOpen(true)}
                className={`${BTN_P} px-4 py-2.5 text-xs sm:text-sm self-start`}
                style={BTN_P_STYLE}
              >
                <Upload size={16} /> Bu Cihazı Buluta Yükle
              </button>
              <button
                onClick={() => setCloudDownloadConfirmOpen(true)}
                className={`${BTN_S} px-4 py-2.5 text-xs sm:text-sm self-start text-ink-200`}
                style={BTN_S_STYLE}
              >
                <Download size={16} /> Bulutu Bu Cihaza İndir
              </button>
              <p className="text-[11px] text-ink-500 leading-relaxed">
                Eşitleme normalde otomatik çalışır. İki cihazda farklı ilerleme görüyorsan "Bulutu Bu Cihaza İndir"
                bu cihazı bulutun birebir aynası yapar. "Bu Cihazı Buluta Yükle" ise bu cihazdaki veriyi buluta gönderir.
              </p>
            </div>
          </CollapsibleSection>

          <CollapsibleSection
            title="Geçmiş Arşivi"
            icon={<Archive size={18} className="text-amber-400 flex-shrink-0" />}
            defaultOpen={false}
            desc="365 günden eski geçmiş kayıtlarını özet istatistiklere taşır. Ayrıntılı kayıtlar geçmiş listesinden kaldırılır; puanlar, tür dağılımı, Wrapped ve başarımlar korunur."
          >
            <div className="flex flex-col gap-3">
              <div className="rounded-xl border border-white/10 bg-ink-950/50 px-3.5 py-3 text-xs text-ink-300">
                <div className="flex items-center justify-between gap-3">
                  <span>Arşivlenecek eski kayıt</span>
                  <span className="font-black text-white">{archivePreview.count}</span>
                </div>
                {archivePreview.oldest && (
                  <div className="mt-1.5 flex items-center justify-between gap-3">
                    <span>En eski kayıt</span>
                    <span className="text-ink-200">
                      {new Date(archivePreview.oldest).toLocaleDateString('tr-TR')}
                    </span>
                  </div>
                )}
                <div className="mt-1.5 flex items-center justify-between gap-3">
                  <span>Son arşiv</span>
                  <span className="text-ink-200">
                    {lastHistoryArchiveAt
                      ? new Date(lastHistoryArchiveAt).toLocaleDateString('tr-TR')
                      : 'Henüz arşivlenmedi'}
                  </span>
                </div>
                <div className="mt-1.5 flex items-center justify-between gap-3">
                  <span>Otomatik hatırlatma</span>
                  <span className={archivePromptDisabled ? 'text-amber-300' : 'text-emerald-300'}>
                    {archivePromptDisabled ? 'Kapalı' : 'Açık'}
                  </span>
                </div>
              </div>
              <div className="flex flex-wrap gap-2.5">
                <button
                  onClick={() => openHistoryArchive()}
                  disabled={archivePreview.count === 0}
                  className={`${BTN_P} px-4 py-2.5 text-xs sm:text-sm disabled:opacity-50`}
                  style={BTN_P_STYLE}
                >
                  <Archive size={16} /> Geçmişi Arşivle
                </button>
                {archivePromptDisabled && (
                  <button
                    onClick={() => {
                      enableHistoryArchivePrompt();
                      setArchivePromptDisabled(false);
                      showToast('Geçmiş arşivi hatırlatması yeniden açıldı.', 'success');
                    }}
                    className={`${BTN_S} px-4 py-2.5 text-xs sm:text-sm text-ink-200`}
                    style={BTN_S_STYLE}
                  >
                    <BellRing size={16} /> Hatırlatmayı Aç
                  </button>
                )}
              </div>
              {archivePreview.count === 0 && (
                <p className="text-[11px] text-ink-500">Arşivlenecek eski kayıt yok.</p>
              )}
              <p className="text-[11px] text-ink-500 leading-relaxed">
                Arşivleme geri alınamaz. İşlem öncesinde tam yedek indirmeniz istenir.
                {historyArchiveCutoff && (
                  <> Son kesim tarihi: {new Date(historyArchiveCutoff).toLocaleDateString('tr-TR')}.</>
                )}
              </p>
            </div>
          </CollapsibleSection>

          <CollapsibleSection
            title="Tam Yedekle / Geri Yükle"
            icon={<Download size={18} className="text-emerald-400 flex-shrink-0" />}
            defaultOpen={false}
            desc="Kütüphane, görevler, başarımlar, tutorial/akademi ilerlemesi ve ayarlar dahil tüm verilerini çevrimdışı JSON dosyası olarak indir."
          >
            <div className="grid grid-cols-2 sm:flex gap-2.5">
              <button
                onClick={() => {
                  exportData();
                  // Akademi dersi: "Verini Yedekle"
                  notifyEvent('backup_created');
                }}
                className={`${BTN_P} px-4 py-2.5 text-xs sm:text-sm`}
                style={BTN_P_STYLE}
              >
                <Download size={16} /> Yedek Al
              </button>
              <button onClick={() => fileRef.current?.click()} className={`${BTN_S} px-4 py-2.5 text-xs sm:text-sm text-ink-200`} style={BTN_S_STYLE}>
                <Upload size={16} /> Geri Yükle
              </button>
              <input ref={fileRef} type="file" accept="application/json" onChange={handleFileImport} className="hidden" />
            </div>
          </CollapsibleSection>

          <CollapsibleSection
            title="Geliştirici / Test Ayarları"
            icon={<Wrench size={18} className="text-gold-400 flex-shrink-0" />}
            defaultOpen={false}
            desc="Gizli başarımların görünümü, rozet vitrini detayları ve görev ceza sistemi şalterleri."
          >
            <div className="flex flex-col gap-3">
              <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                <span className="text-xs text-ink-400 font-semibold sm:flex-1">
                  Kilitli başarımlar isimleriyle mi görünsün?
                </span>
                <button
                  onClick={toggleLockedNames}
                  className={`${showLockedNames ? BTN_P : BTN_S} w-full sm:w-auto px-5 py-2.5 text-xs sm:text-sm`}
                  style={showLockedNames ? BTN_P_STYLE : { ...BTN_S_STYLE, color: 'var(--text-main, #f4f4f2)' }}
                >
                  {showLockedNames ? 'Açık — İsimler Görünür' : 'Kapalı — ??? Modu'}
                </button>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                <span className="text-xs text-ink-400 font-semibold sm:flex-1">
                  Rozet vitrininde isim/açıklama/XP detayları görünsün mü?
                </span>
                <button
                  onClick={toggleBadgeDetails}
                  className={`${showBadgeDetails ? BTN_P : BTN_S} w-full sm:w-auto px-5 py-2.5 text-xs sm:text-sm`}
                  style={showBadgeDetails ? BTN_P_STYLE : { ...BTN_S_STYLE, color: 'var(--text-main, #f4f4f2)' }}
                >
                  {showBadgeDetails ? 'Açık — İsim + XP Görünür' : 'Kapalı — Sadece İkonlar'}
                </button>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                <span className="text-xs text-ink-400 font-semibold sm:flex-1">
                  Üst üste 3 görev reddi 24 saatlik kilit (ceza) uygulasın mı?
                </span>
                <button
                  onClick={togglePenalty}
                  className={`${questState.isPenaltyEnabled ? BTN_P : BTN_S} w-full sm:w-auto px-5 py-2.5 text-xs sm:text-sm`}
                  style={questState.isPenaltyEnabled ? { ...BTN_P_STYLE, background: 'linear-gradient(135deg, #e8384f, #8e1220)' } : { ...BTN_S_STYLE, color: 'var(--text-main, #f4f4f2)' }}
                >
                  {questState.isPenaltyEnabled ? 'Açık — Ceza Aktif' : 'Kapalı — Serbest Pas'}
                </button>
              </div>
            </div>
          </CollapsibleSection>
        </>
      )}
      {/* MODALLAR */}

      {deleteCritTarget && (
        <ConfirmDialog
          title="Kriteri Sil"
          message="Bu kriteri silmek istediğine emin misin? Önceki yapıtlara verdiğin detaylı puanlar geçmişte kalır ancak yeni puanlamalarda bu kriteri kullanamazsın."
          confirmLabel="Kriteri Sil"
          onConfirm={() => { deleteCriterion(deleteCritTarget); setDeleteCritTarget(null); }}
          onCancel={() => setDeleteCritTarget(null)}
        />
      )}

      {deleteGenreTarget && (
        <ConfirmDialog
          title="Türü Sil"
          message={`"${deleteGenreTarget}" türü kütüphaneden kaldırılacak. Emin misin?`}
          confirmLabel="Türü Sil"
          onConfirm={() => { deleteGenre(deleteGenreTarget); setDeleteGenreTarget(null); }}
          onCancel={() => setDeleteGenreTarget(null)}
        />
      )}

      {cloudUploadConfirmOpen && (
        <ConfirmDialog
          title="Bu Cihazı Buluta Yükle"
          message="Bu cihazdaki kütüphane, başarımlar ve görevler buluttaki kaydın üzerine yazılacak. Diğer cihazların bir sonraki açılışta bu verileri alacak. Devam edilsin mi?"
          confirmLabel="Evet, Yükle"
          cancelLabel="Vazgeç"
          onConfirm={() => {
            setCloudUploadConfirmOpen(false);
            const warning = getCloudUploadOwnerWarning();
            if (warning) {
              setCloudOwnerWarning(warning);
              return;
            }
            forceCloudUpload();
          }}
          onCancel={() => setCloudUploadConfirmOpen(false)}
        />
      )}

      {cloudOwnerWarning && (
        <ConfirmDialog
          title="Hesap Uyuşmazlığı"
          message={cloudOwnerWarning.message}
          confirmLabel="Yine de Yükle"
          cancelLabel="Vazgeç"
          onConfirm={() => {
            setCloudOwnerWarning(null);
            forceCloudUpload({ confirmedOwnerMismatch: true });
          }}
          onCancel={() => {
            setCloudOwnerWarning(null);
            showToast('Yükleme iptal edildi; hiçbir bulut kaydı değiştirilmedi.', 'info');
          }}
        />
      )}

      {cloudDownloadConfirmOpen && (
        <ConfirmDialog
          title="Bulutu Bu Cihaza İndir"
          message="DİKKAT: Bu cihazdaki filmler, diziler, izleme geçmişi, başarımlar, görevler ve XP; buluttaki kayıtla BİREBİR değiştirilecek. Bu cihazda bulutta olmayan yeni veriler varsa kaybolur. Devam edilsin mi?"
          confirmLabel="Evet, İndir"
          cancelLabel="Vazgeç"
          onConfirm={() => { setCloudDownloadConfirmOpen(false); void forceCloudDownload(); }}
          onCancel={() => setCloudDownloadConfirmOpen(false)}
        />
      )}

      {deviceRevokeTarget && (
        <ConfirmDialog
          title="Bu Tarayıcıdan Çıkış"
          message={`"${deviceRevokeTarget.label || 'Bilinmeyen cihaz'}" tarayıcısındaki Sinevia Ağı oturumu kapatılacak. Tarayıcıdaki yedekler ve yerel veriler silinmez; tekrar giriş yapabilir.${
            deviceRevokeTarget.is_current ? ' Bu liste bildirdiğin kendi cihazın; çıkış yaptıktan sonra sayfa yenilenecek.' : ''
          } Devam edilsin mi?`}
          confirmLabel="Çıkış Yap"
          cancelLabel="Vazgeç"
          onConfirm={() => { const target = deviceRevokeTarget; setDeviceRevokeTarget(null); handleRevokeDevice(target); }}
          onCancel={() => setDeviceRevokeTarget(null)}
        />
      )}

      {deleteReviewTagTarget && (
        <ConfirmDialog
          title="Değerlendirme Başlığını Sil"
          message={`"${deleteReviewTagTarget}" başlığı seçim listesinden kaldırılacak. Emin misin?`}
          confirmLabel="Başlığı Sil"
          cancelLabel="Vazgeç"
          onConfirm={() => { deleteReviewTag(deleteReviewTagTarget); setDeleteReviewTagTarget(null); }}
          onCancel={() => setDeleteReviewTagTarget(null)}
        />
      )}

      {showNetworkLogoutConfirm && (
        <ConfirmDialog
          title="Ağdan Çıkış Yap"
          message="Sinevia Ağı oturumun kapatılacak. Kütüphanen, kayıtların ve ayarların bu cihazda KORUNUR. Devam etmek istiyor musun?"
          confirmLabel="Evet, Çıkış Yap"
          cancelLabel="Vazgeç"
          onConfirm={handleConfirmNetworkLogout}
          onCancel={() => setShowNetworkLogoutConfirm(false)}
        />
      )}

      {showDeviceResetConfirm && (
        <ConfirmDialog
          title="Bu Cihazı Sıfırla"
          message="Bu cihazdaki TÜM yerel veriler (kütüphane, görevler, başarımlar, ayarlar) silinecek. Ağ hesabın ve bulut yedeğin SİLİNMEZ; aynı kullanıcı adı ve şifreyle tekrar giriş yapabilirsin. Devam etmek istiyor musun?"
          confirmLabel="Evet, Bu Cihazı Sıfırla"
          cancelLabel="Vazgeç"
          onConfirm={handleConfirmDeviceReset}
          onCancel={() => setShowDeviceResetConfirm(false)}
        />
      )}

      {showDeleteWarn1 && (
        <ConfirmDialog
          title="Hesabımı Sil — 1. Uyarı"
          message="Ağ hesabın, profilin ve tüm sosyal verilerin hem buluttan hem bu cihazdan tamamen silinecek. Bu işlem GERİ ALINAMAZ. Devam etmek istiyor musun?"
          confirmLabel="Devam Et"
          cancelLabel="Vazgeç"
          onConfirm={() => { setShowDeleteWarn1(false); setConfirmResetStage(1); }}
          onCancel={() => setShowDeleteWarn1(false)}
        />
      )}

      {showDeleteWarnFinal && (
        <ConfirmDialog
          title="Hesabımı Sil — Son Uyarı"
          message="SON ONAY: Hesabın ve tüm verilerin kalıcı olarak silinecek. Bu işlem geri alınamaz ve hiçbir cihazdan geri getirilemez. Gerçekten silmek istiyor musun?"
          confirmLabel="Evet, Hesabımı Kalıcı Olarak Sil"
          cancelLabel="Vazgeç"
          onConfirm={handleConfirmDeleteAccount}
          onCancel={() => setShowDeleteWarnFinal(false)}
        />
      )}

      {showMigration && (
        <MigrationWizardModal onClose={() => setShowMigration(false)} />
      )}

      {shareImportJson && (
        <ShareImportModal rawJson={shareImportJson} onClose={() => setShareImportJson(null)} />
      )}

      {selectiveRestore && (
        <SelectiveRestoreModal
          preview={selectiveRestore.preview}
          fileName={selectiveRestore.fileName}
          onCancel={() => setSelectiveRestore(null)}
          onConfirm={(sections) => {
            const current = selectiveRestore;
            setSelectiveRestore(null);
            if (current) importData(current.json, sections);
          }}
        />
      )}

    </div>
  );
}
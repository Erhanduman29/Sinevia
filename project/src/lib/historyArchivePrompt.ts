/**
 * "Geçmişi arşivle" penceresinin otomatik açılmasını cihaz bazında kapatır.
 *
 * Kullanıcı "Şimdi değil" dediğinde bu bayrak yazılır ve pencere bir daha
 * kendiliğinden açılmaz. Ayarlar → Geçmiş Arşivi bölümünden istenirse
 * hatırlatma yeniden açılabilir. Bayrak bilerek senkronize edilmez; her cihaz
 * kendi tercihini taşır.
 */

export const HISTORY_ARCHIVE_PROMPT_STORAGE_KEY = 'sinevia_history_archive_prompt_disabled';

export function isHistoryArchivePromptDisabled(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return localStorage.getItem(HISTORY_ARCHIVE_PROMPT_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function disableHistoryArchivePrompt(): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(HISTORY_ARCHIVE_PROMPT_STORAGE_KEY, '1');
  } catch {
    /* kota / gizli mod */
  }
}

export function enableHistoryArchivePrompt(): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem(HISTORY_ARCHIVE_PROMPT_STORAGE_KEY);
  } catch {
    /* kota / gizli mod */
  }
}

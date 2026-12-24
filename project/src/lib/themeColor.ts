/**
 * Kurulu PWA / tarayıcı çubuğunun `theme-color` değerini aktif temaya göre seçer.
 * Açık temalarda koyu sistem çubuğu okunaksız kaldığı için açık zemin rengi döner.
 */
export function getThemeColor(theme: string | undefined | null): string {
  if (theme === 'light') return '#f1f5f9';
  if (theme === 'paper-light') return '#efe9dc';
  return '#090a0f';
}

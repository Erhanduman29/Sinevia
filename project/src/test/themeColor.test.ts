import { describe, test, expect } from 'vitest';
import { getThemeColor } from '../lib/themeColor';

describe('getThemeColor', () => {
  test('açık temalarda açık zemin rengi döner', () => {
    expect(getThemeColor('light')).toBe('#f1f5f9');
    expect(getThemeColor('paper-light')).toBe('#efe9dc');
  });

  test('koyu ve bilinmeyen temalarda varsayılan koyu renk döner', () => {
    expect(getThemeColor('default')).toBe('#090a0f');
    expect(getThemeColor('premium-dark')).toBe('#090a0f');
    expect(getThemeColor(undefined)).toBe('#090a0f');
  });
});

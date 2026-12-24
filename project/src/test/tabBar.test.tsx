import { describe, test, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import TabBar, { getTabIndexForKey } from '../components/TabBar';

// ============================================================================
// ALT SEKME ÇUBUĞU — klavye gezintisi yardımcısı + SSR işaretleme kontrolleri
// ============================================================================

const ITEMS = [
  { id: 'trophies', label: 'Kupalar' },
  { id: 'quests', label: 'Görev Panosu' },
  { id: 'titles', label: 'Unvanlar' },
];

describe('TabBar klavye gezintisi', () => {
  test('ok tuşları sarmalı ilerler, Home/End uçlara gider', () => {
    expect(getTabIndexForKey('ArrowRight', 0, 3)).toBe(1);
    expect(getTabIndexForKey('ArrowRight', 2, 3)).toBe(0);
    expect(getTabIndexForKey('ArrowLeft', 0, 3)).toBe(2);
    expect(getTabIndexForKey('ArrowLeft', 2, 3)).toBe(1);
    expect(getTabIndexForKey('Home', 1, 3)).toBe(0);
    expect(getTabIndexForKey('End', 1, 3)).toBe(2);
    expect(getTabIndexForKey('Enter', 1, 3)).toBeNull();
    expect(getTabIndexForKey('ArrowRight', 0, 0)).toBeNull();
  });

  test('roving tabIndex: yalnızca seçili sekme Tab sırasına girer', () => {
    const html = renderToStaticMarkup(
      <TabBar items={ITEMS} active="quests" onChange={() => {}} ariaLabel="Test sekmeleri" />
    );
    const buttons = html.match(/<button[^>]*class="sv-tab"[^>]*>/g) || [];
    expect(buttons).toHaveLength(3);
    expect(buttons[0]).toContain('tabindex="-1"');
    expect(buttons[1]).toContain('tabindex="0"');
    expect(buttons[1]).toContain('aria-selected="true"');
    expect(buttons[2]).toContain('tabindex="-1"');
  });
});

import { describe, test, expect } from 'vitest';
import { ACTION_BRIDGE_PRESETS, resolveActionUrl } from '../lib/actionBridge';

describe('actionBridge başlık yer tutucuları', () => {
  test('başlık boşlukları title_plus içinde + ile kodlanır', () => {
    const url = resolveActionUrl('https://example.com/?q={title_plus}', { title: 'Yüzüklerin Efendisi', year: '2001' });
    expect(url).toBe('https://example.com/?q=Y%C3%BCz%C3%BCklerin+Efendisi');
  });

  test('YouTube Fragman ön ayarı aranabilir başlık + yıl + trailer üretir', () => {
    const preset = ACTION_BRIDGE_PRESETS.find((item) => item.label === 'YouTube Fragman');
    expect(preset).toBeDefined();
    const url = resolveActionUrl(preset!.urlTemplate, { title: 'Inception', year: '2010' });
    expect(url).toBe('https://www.youtube.com/results?search_query=Inception+2010+trailer');
  });
});

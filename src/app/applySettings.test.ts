// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { applySettingsToDocument } from './applySettings';

describe('applySettingsToDocument', () => {
  it('nakłada lang, skalę tekstu i spokojny widok', () => {
    const lang = applySettingsToDocument(
      { language: 'system', textScale: 'xlarge', calmView: true },
      document,
      ['pl-PL'],
    );
    expect(lang).toBe('pl');
    expect(document.documentElement.lang).toBe('pl');
    expect(document.documentElement.dataset['textScale']).toBe('xlarge');
    expect(document.documentElement.dataset['calm']).toBe('true');
  });

  it('jawny język wygrywa z przeglądarką', () => {
    expect(
      applySettingsToDocument({ language: 'en', textScale: 'normal', calmView: false }, document, [
        'pl-PL',
      ]),
    ).toBe('en');
    expect(document.documentElement.dataset['calm']).toBe('false');
  });
});

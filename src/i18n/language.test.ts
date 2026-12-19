import { describe, expect, it } from 'vitest';
import { resolveLanguage } from './language';

describe('resolveLanguage', () => {
  it('system + pl-PL → pl', () => {
    expect(resolveLanguage('system', ['pl-PL'])).toBe('pl');
  });
  it('system + en-GB → en', () => {
    expect(resolveLanguage('system', ['en-GB'])).toBe('en');
  });
  it('system: pierwszy obsługiwany z listy', () => {
    expect(resolveLanguage('system', ['de-DE', 'pl'])).toBe('pl');
  });
  it('system + nieobsługiwany → en', () => {
    expect(resolveLanguage('system', ['de-DE'])).toBe('en');
  });
  it('system + pusta lista → en', () => {
    expect(resolveLanguage('system', [])).toBe('en');
  });
  it('wielkie litery w tagu', () => {
    expect(resolveLanguage('system', ['PL'])).toBe('pl');
  });
  it('jawny wybór wygrywa z przeglądarką', () => {
    expect(resolveLanguage('pl', ['en-US'])).toBe('pl');
  });
});

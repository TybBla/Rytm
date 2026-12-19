import { describe, expect, it } from 'vitest';
import { FocusSearchSchema, focusHref, parseSearch, TodaySearchSchema } from './routes';

describe('parseSearch', () => {
  it('TodaySearchSchema: nieznana wartość → dzis, tydzien przechodzi', () => {
    expect(parseSearch(TodaySearchSchema, new URLSearchParams('widok=xyz')).widok).toBe('dzis');
    expect(parseSearch(TodaySearchSchema, new URLSearchParams('widok=tydzien')).widok).toBe(
      'tydzien',
    );
    expect(parseSearch(TodaySearchSchema, new URLSearchParams('')).widok).toBe('dzis');
  });

  it('nieznane klucze są ignorowane, nic nie rzuca', () => {
    expect(parseSearch(TodaySearchSchema, new URLSearchParams('a=1&widok=tydzien&b')).widok).toBe(
      'tydzien',
    );
  });

  it('FocusSearchSchema: puste/niepoprawne wartości odrzucone bez wyjątku', () => {
    expect(parseSearch(FocusSearchSchema, new URLSearchParams('zadanie=&czas=x'))).toEqual({});
    expect(parseSearch(FocusSearchSchema, new URLSearchParams('zadanie=abc&czas=zmien'))).toEqual({
      zadanie: 'abc',
      czas: 'zmien',
    });
  });
});

describe('focusHref', () => {
  it('buduje adres z opcją zmiany czasu', () => {
    expect(focusHref('abc')).toBe('/fokus?zadanie=abc');
    expect(focusHref('abc', { changeTime: true })).toBe('/fokus?zadanie=abc&czas=zmien');
  });
  it('koduje id', () => {
    expect(focusHref('a b&c')).toBe('/fokus?zadanie=a%20b%26c');
  });
});

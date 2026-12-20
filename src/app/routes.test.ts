import type { DayKey } from '@/domain/day';
import { describe, expect, it } from 'vitest';
import {
  FocusSearchSchema,
  focusHref,
  focusSummaryHref,
  newNoteHref,
  noteHref,
  NoteParamsSchema,
  NoteSearchSchema,
  notePrintHref,
  NotesSearchSchema,
  parseSearch,
  statsHref,
  statsWeekFromParam,
  statusFromParam,
  TodaySearchSchema,
} from './routes';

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

  it('FocusSearchSchema: sesja', () => {
    expect(parseSearch(FocusSearchSchema, new URLSearchParams('sesja=abc')).sesja).toBe('abc');
    expect(parseSearch(FocusSearchSchema, new URLSearchParams('sesja='))).toEqual({});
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

describe('focusSummaryHref', () => {
  it('buduje adres podsumowania z zakodowanym id', () => {
    expect(focusSummaryHref('a b')).toBe('/fokus?sesja=a%20b');
  });
});

describe('trasy notatek', () => {
  it('noteHref koduje id, warianty nowej notatki i druku', () => {
    expect(noteHref('a b')).toBe('/notatki/a%20b');
    expect(noteHref('a/b')).toBe('/notatki/a%2Fb');
    expect(newNoteHref('x')).toBe('/notatki/x?nowa=1');
    expect(notePrintHref('a b')).toBe('/notatki/a%20b/druk');
  });

  it('NotesSearchSchema: błędny status → undefined, poprawne wartości przechodzą', () => {
    const parse = (q: string) => parseSearch(NotesSearchSchema, new URLSearchParams(q));
    expect(parse('status=xyz').status).toBeUndefined();
    expect(parse('status=krzew&q=lodz')).toEqual({ status: 'krzew', q: 'lodz' });
    expect(parse('q=' + 'a'.repeat(201)).q).toBeUndefined();
  });

  it('NoteSearchSchema: tylko nowa=1', () => {
    expect(parseSearch(NoteSearchSchema, new URLSearchParams('nowa=1')).nowa).toBe('1');
    expect(parseSearch(NoteSearchSchema, new URLSearchParams('nowa=2')).nowa).toBeUndefined();
  });

  it('NoteParamsSchema: odrzuca puste i zbyt długie id', () => {
    expect(NoteParamsSchema.safeParse({ id: 'abc' }).success).toBe(true);
    expect(NoteParamsSchema.safeParse({ id: '' }).success).toBe(false);
    expect(NoteParamsSchema.safeParse({ id: 'a'.repeat(65) }).success).toBe(false);
  });

  it('statusFromParam mapuje parametr na status', () => {
    expect(statusFromParam('krzew')).toBe('shrub');
    expect(statusFromParam('nasiono')).toBe('seedling');
    expect(statusFromParam('drzewo')).toBe('tree');
    expect(statusFromParam(undefined)).toBeNull();
  });
});

describe('statsWeekFromParam', () => {
  const today = '2026-12-16' as DayKey; // cast: literał testowy (środa)
  it('niedziela → poniedziałek tego tygodnia', () => {
    expect(statsWeekFromParam('2026-12-13', today)).toBe('2026-12-07');
  });
  it('przyszłość, śmieci i brak → bieżący tydzień', () => {
    expect(statsWeekFromParam('2027-03-01', today)).toBe('2026-12-14');
    expect(statsWeekFromParam('xyz', today)).toBe('2026-12-14');
    expect(statsWeekFromParam('2026-02-30', today)).toBe('2026-12-14');
    expect(statsWeekFromParam(undefined, today)).toBe('2026-12-14');
  });
  it('dzień bieżącego tygodnia w przyszłości → bieżący poniedziałek', () => {
    expect(statsWeekFromParam('2026-12-18', today)).toBe('2026-12-14');
  });
  it('statsHref', () => {
    expect(statsHref()).toBe('/statystyki');
    expect(statsHref('2026-12-07' as DayKey)).toBe('/statystyki?tydzien=2026-12-07'); // cast: literał
  });
});

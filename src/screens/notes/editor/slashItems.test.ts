import { describe, expect, it } from 'vitest';
import { en } from '@/i18n/en';
import { pl } from '@/i18n/pl';
import { filterSlashItems, SLASH_ITEMS } from './slashItems';

function labelsFrom(dict: typeof pl | typeof en): (key: string) => string {
  return (key) => {
    const id = key.replace('notes.slash.', '');
    const v: unknown = (dict.notes.slash as Record<string, unknown>)[id]; // cast: odczyt słownika po dynamicznym kluczu
    return typeof v === 'string' ? v : key;
  };
}

describe('filterSlashItems', () => {
  it.each([
    ['PL', pl],
    ['EN', en],
  ] as const)('puste zapytanie → wszystkie 13 (%s)', (_n, dict) => {
    expect(filterSlashItems('', labelsFrom(dict))).toHaveLength(13);
    expect(SLASH_ITEMS).toHaveLength(13);
  });

  it('„nag” → trzy nagłówki', () => {
    expect(filterSlashItems('nag', labelsFrom(pl))).toEqual(['h1', 'h2', 'h3']);
  });

  it('„tab” → tabela (PL i EN)', () => {
    expect(filterSlashItems('tab', labelsFrom(pl))).toEqual(['table']);
    expect(filterSlashItems('tab', labelsFrom(en))).toEqual(['table']);
  });

  it('ignoruje wielkość liter i polskie znaki', () => {
    expect(filterSlashItems('NAGŁ', labelsFrom(pl))).toEqual(['h1', 'h2', 'h3']);
  });

  it('brak trafień → pusta lista', () => {
    expect(filterSlashItems('zzzz', labelsFrom(pl))).toEqual([]);
  });
});

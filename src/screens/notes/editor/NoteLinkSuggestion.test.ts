import { describe, expect, it } from 'vitest';
import { foldForSearch } from '@/domain/noteSearch';
import { normalizeHref } from './LinkDialog';
import { noteLinkItems } from './NoteLinkSuggestion';

function entry(id: string, title: string, updatedAt: number) {
  return { id, title, foldedTitle: foldForSearch(title), updatedAt } as const;
}

const LIST = [entry('a', 'Notatka A', 3), entry('b', 'Notatka B', 2), entry('c', 'Zadanie A', 1)];

describe('noteLinkItems', () => {
  it('pusta fraza: najnowsze notatki bez bieżącej, bez „utwórz”', () => {
    const items = noteLinkItems(LIST, '', 'a');
    expect(items.map((i) => i.kind)).toEqual(['note', 'note']);
    expect(items[0]).toMatchObject({ id: 'b' });
  });

  it('fraza bez trafień → tylko „utwórz” z przyciętym tytułem', () => {
    expect(noteLinkItems(LIST, '  Nowa  ', 'a')).toEqual([{ kind: 'create', title: 'Nowa' }]);
  });

  it('tytuł równy frazie (bez wielkości liter) → bez „utwórz”', () => {
    const items = noteLinkItems(LIST, 'notatka b', 'a');
    expect(items).toEqual([{ kind: 'note', id: 'b', title: 'Notatka B' }]);
  });

  it('nie podpowiada bieżącej notatki nawet przy dokładnym tytule', () => {
    const items = noteLinkItems(LIST, 'Notatka A', 'a');
    expect(items.some((i) => i.kind === 'note' && i.id === 'a')).toBe(false);
  });

  it('ogranicza listę do 8 trafień', () => {
    const many = Array.from({ length: 30 }, (_, i) =>
      entry(`n${String(i)}`, `Notatka ${String(i)}`, i),
    );
    const items = noteLinkItems(many, 'Notatka', 'x');
    expect(items.filter((i) => i.kind === 'note')).toHaveLength(8);
  });
});

describe('normalizeHref', () => {
  it('dokłada schemat', () => {
    expect(normalizeHref('example.com')).toBe('https://example.com');
    expect(normalizeHref('a@b.pl')).toBe('mailto:a@b.pl');
    expect(normalizeHref(' https://x.pl ')).toBe('https://x.pl');
    expect(normalizeHref('javascript:alert(1)')).toBe('javascript:alert(1)');
  });
});

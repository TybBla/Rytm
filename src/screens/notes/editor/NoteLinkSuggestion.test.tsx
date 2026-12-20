import { Editor } from '@tiptap/core';
import { describe, expect, it } from 'vitest';
import { buildExtensions } from './extensions';
import { foldForSearch } from '@/domain/noteSearch';
import { normalizeHref } from './LinkDialog';
import { createNoteLinkActivator, noteLinkItems } from './NoteLinkSuggestion';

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

describe('createNoteLinkActivator', () => {
  function setup() {
    const editor = new Editor({
      extensions: buildExtensions({ mode: 'edit' }),
      content: '<p>Zobacz [[Nowa</p>',
    });
    const created: string[] = [];
    const repos = {
      notes: {
        get: () => Promise.resolve(undefined),
        create: async (input: { title: string }) => {
          await Promise.resolve();
          created.push(input.title);
          return { id: `id-${String(created.length)}`, title: input.title };
        },
      },
    };
    return { editor, created, repos };
  }
  const countLinks = (editor: Editor): number => {
    let n = 0;
    editor.state.doc.descendants((node) => {
      if (node.type.name === 'wikiLink') n += 1;
    });
    return n;
  };

  it('podwójna aktywacja „Utwórz” → jedna notatka i jeden link, tekst zapytania usunięty', async () => {
    const { editor, created, repos } = setup();
    const activate = createNoteLinkActivator(repos as never); // cast: atrapa repozytorium z polami używanymi przez aktywator
    const range = { from: 8, to: 14 };
    const item = { kind: 'create', title: 'Nowa' } as const;
    await Promise.all([activate(editor, range, item), activate(editor, range, item)]);
    expect(created).toEqual(['Nowa']);
    expect(countLinks(editor)).toBe(1);
    expect(editor.getText()).not.toContain('[[');
    editor.destroy();
  });

  it('link trafia we właściwe miejsce mimo pisania w trakcie oczekiwania', async () => {
    const { editor, repos } = setup();
    const activate = createNoteLinkActivator(repos as never); // cast: atrapa repozytorium z polami używanymi przez aktywator
    const p = activate(editor, { from: 8, to: 14 }, { kind: 'create', title: 'Nowa' });
    editor.commands.insertContentAt(1, 'AB');
    await p;
    const json = JSON.stringify(editor.getJSON());
    expect(json.indexOf('ABZobacz')).toBeGreaterThan(-1);
    expect(json.indexOf('wikiLink')).toBeGreaterThan(json.indexOf('ABZobacz'));
    expect(countLinks(editor)).toBe(1);
    editor.destroy();
  });

  it('po błędzie tworzenia wpisany tekst wraca, po ponowieniu działa', async () => {
    const { editor, repos } = setup();
    let fail = true;
    const flaky = {
      notes: {
        get: repos.notes.get,
        create: (input: { title: string }) =>
          fail ? Promise.reject(new Error('x')) : repos.notes.create(input),
      },
    };
    const activate = createNoteLinkActivator(flaky as never); // cast: atrapa repozytorium z polami używanymi przez aktywator
    await activate(editor, { from: 8, to: 14 }, { kind: 'create', title: 'Nowa' });
    expect(editor.getText()).toContain('[[Nowa');
    fail = false;
    await activate(editor, { from: 8, to: 14 }, { kind: 'create', title: 'Nowa' });
    expect(countLinks(editor)).toBe(1);
    editor.destroy();
  });

  it('po błędzie tekst wpisany w trakcie oczekiwania zostaje za przywróconym', async () => {
    const { editor } = setup();
    let rejectCreate: (e: Error) => void = () => undefined;
    const repos = {
      notes: {
        get: () => Promise.resolve(undefined),
        create: () =>
          new Promise<never>((_, rej) => {
            rejectCreate = rej;
          }),
      },
    };
    const activate = createNoteLinkActivator(repos as never); // cast: atrapa repozytorium z polami używanymi przez aktywator
    const p = activate(editor, { from: 8, to: 14 }, { kind: 'create', title: 'Nowa' });
    editor.commands.insertContentAt(8, 'ZZ');
    rejectCreate(new Error('x'));
    await p;
    expect(editor.getText()).toContain('[[NowaZZ');
    editor.destroy();
  });

  it('po zniszczeniu edytora błąd nie kończy się nieobsłużonym odrzuceniem', async () => {
    const { editor, repos } = setup();
    const failing = {
      notes: { get: repos.notes.get, create: () => Promise.reject(new Error('x')) },
    };
    const activate = createNoteLinkActivator(failing as never); // cast: atrapa repozytorium z polami używanymi przez aktywator
    const p = activate(editor, { from: 8, to: 14 }, { kind: 'create', title: 'Nowa' });
    editor.destroy();
    await expect(p).resolves.toBeUndefined();
  });
});

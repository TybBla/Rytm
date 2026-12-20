import { FilePlus2, FileText } from 'lucide-react';
import { toast } from 'sonner';
import type { Editor, Range } from '@tiptap/core';
import type { Repositories } from '@/data/repositories';
import {
  buildNoteList,
  foldForSearch,
  suggestNoteTitles,
  type NoteListItem,
} from '@/domain/noteSearch';
import { i18n } from '@/i18n';
import type { NoteSuggestionOptions } from './extensions';
import { createSuggestionRender } from './suggestionRender';

/** Pozycja wyszukiwarki `[[`: istniejąca notatka albo „Utwórz notatkę „X”” (Ruling 7a). */
export type NoteLinkItem =
  { kind: 'note'; id: string; title: string } | { kind: 'create'; title: string };

export const NOTE_LINK_LIMIT = 8;

/** Czysta część `items`: do 8 trafień (bez bieżącej notatki) + „utwórz”, gdy nie ma tytułu równego zapytaniu. */
export function noteLinkItems(
  list: readonly Pick<NoteListItem, 'id' | 'title' | 'foldedTitle' | 'updatedAt'>[],
  query: string,
  excludeId: string,
): NoteLinkItem[] {
  const { matches, exact } = suggestNoteTitles(list, query, {
    excludeId,
    limit: NOTE_LINK_LIMIT,
  });
  const items: NoteLinkItem[] = matches.map((m) => ({ kind: 'note', id: m.id, title: m.title }));
  const title = query.trim();
  if (!exact && foldForSearch(title) !== '') items.push({ kind: 'create', title });
  return items;
}

/** Wstawia link w miejsce `[[zapytanie`; gdy tekst się zmienił w trakcie (async), w kursorze. */
function insertLink(
  editor: Editor,
  range: Range,
  expected: string,
  attrs: { noteId: string; label: string },
): void {
  if (editor.isDestroyed) return;
  const doc = editor.state.doc;
  const intact = range.to <= doc.content.size && doc.textBetween(range.from, range.to) === expected;
  const chain = editor.chain().focus();
  if (intact) chain.deleteRange(range);
  chain.insertWikiLink(attrs).run();
}

export interface NoteLinkDeps {
  repos: Repositories;
  currentId: string;
}

/**
 * Wyszukiwarka `[[` (Ruling 23): `char: '[['`, spacje dozwolone, w dowolnym miejscu linii,
 * nie w bloku kodu. Lista notatek czytana **raz przy otwarciu** (cache czyszczony w `onExit`);
 * przed wstawieniem wybranej notatki sprawdzamy, czy nie została usunięta w międzyczasie.
 */
export function createNoteLinkSuggestion({
  repos,
  currentId,
}: NoteLinkDeps): NoteSuggestionOptions {
  let cache: Promise<NoteListItem[]> | null = null;
  const load = (): Promise<NoteListItem[]> => {
    cache ??= repos.notes.all().then(buildNoteList);
    return cache;
  };
  const baseRender = createSuggestionRender<NoteLinkItem>({
    label: () => i18n.t('notes.link.suggestLabel'),
    emptyText: () => i18n.t('notes.link.suggestEmpty'),
    toOption: (item) =>
      item.kind === 'create'
        ? {
            key: 'create',
            text: i18n.t('notes.createNote', { title: item.title }),
            icon: <FilePlus2 className="size-4" />,
          }
        : {
            key: item.id,
            text: item.title === '' ? i18n.t('notes.untitled') : item.title,
            icon: <FileText className="size-4" />,
          },
  });

  return {
    char: '[[',
    allowSpaces: true,
    allowedPrefixes: null,
    allow: ({ state, range }) => !state.doc.resolve(range.from).parent.type.spec.code,
    items: async ({ query }) => {
      try {
        return noteLinkItems(await load(), query, currentId);
      } catch {
        cache = null;
        return [];
      }
    },
    command: ({ editor, range, props }) => {
      const item = props as NoteLinkItem; // cast: `items` zwraca wyłącznie NoteLinkItem
      const expected = editor.state.doc.textBetween(range.from, range.to);
      if (item.kind === 'note') {
        void repos.notes.get(item.id).then(
          (live) => {
            if (live === undefined) {
              toast(i18n.t('notes.link.goneMeanwhile'));
              cache = null;
              return;
            }
            insertLink(editor, range, expected, { noteId: live.id, label: live.title });
          },
          () => {
            toast.error(i18n.t('notes.link.createFailed'));
          },
        );
        return;
      }
      void repos.notes.create({ title: item.title }, Date.now()).then(
        (created) => {
          insertLink(editor, range, expected, { noteId: created.id, label: created.title });
        },
        () => {
          toast.error(i18n.t('notes.link.createFailed'));
        },
      );
    },
    render: () => {
      const r = baseRender();
      return {
        ...r,
        onExit: () => {
          cache = null;
          r.onExit();
        },
      };
    },
  };
}

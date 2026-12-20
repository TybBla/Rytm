import { FilePlus2, FileText } from 'lucide-react';
import { toast } from 'sonner';
import type { Editor, Range } from '@tiptap/core';
import { WIKI_LINK } from '@/domain/noteDoc';
import { trackMapping } from './trackMapping';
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

/** Osobna funkcja: TS nie zawęża `isDestroyed` po wcześniejszym sprawdzeniu (stan zmienia się w `await`). */
function isGone(editor: Editor): boolean {
  return editor.isDestroyed;
}

/**
 * Aktywacja pozycji `[[` (wspólna dla Enter/Tab/kliknięcia). Strażnik `pending`: kolejne
 * wywołania do czasu zakończenia są ignorowane (podwójny Enter nie tworzy drugiej notatki
 * ani drugiego linku). Wpisany `[[zapytanie` jest usuwany **synchronicznie** (Suggestion
 * się kończy); link trafia w to miejsce po `await`, z pozycją przeliczoną przez zmiany
 * dokumentu. Przy błędzie wpisany tekst wraca.
 */
export function createNoteLinkActivator(
  repos: Pick<Repositories, 'notes'>,
  onSettled: () => void = () => undefined,
): (editor: Editor, range: Range, item: NoteLinkItem) => Promise<void> {
  let pending = false;
  return async (editor, range, item) => {
    if (pending || editor.isDestroyed) return;
    pending = true;
    const expected = editor.state.doc.textBetween(range.from, range.to);
    const tracker = trackMapping(editor);
    editor.chain().focus().deleteRange(range).run();
    const restore = (message: string, error: boolean): void => {
      try {
        if (!isGone(editor) && editor.isEditable && expected !== '') {
          // assoc -1: tekst wpisany w trakcie oczekiwania zostaje za przywróconym
          editor
            .chain()
            .insertContentAt(tracker.map(range.from, -1), { type: 'text', text: expected })
            .run();
        }
      } catch {
        // nieaktualna pozycja: tekstu nie da się już przywrócić, komunikat poniżej i tak wyjdzie
      }
      if (error) toast.error(message);
      else toast(message);
    };
    try {
      let attrs: { noteId: string; label: string };
      if (item.kind === 'note') {
        const live = await repos.notes.get(item.id);
        if (live === undefined) {
          onSettled();
          restore(i18n.t('notes.link.goneMeanwhile'), false);
          return;
        }
        attrs = { noteId: live.id, label: live.title };
      } else {
        const created = await repos.notes.create({ title: item.title }, Date.now());
        attrs = { noteId: created.id, label: created.title };
      }
      if (isGone(editor)) return;
      if (!editor.isEditable) {
        toast(i18n.t('notes.link.readOnlyNow'));
        return;
      }
      editor
        .chain()
        .focus()
        .insertContentAt(tracker.map(range.from, -1), { type: WIKI_LINK, attrs })
        .run();
    } catch {
      restore(i18n.t('notes.link.createFailed'), true);
    } finally {
      tracker.stop();
      pending = false;
    }
  };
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
  const activate = createNoteLinkActivator(repos, () => {
    cache = null;
  });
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
      // cast: `items` zwraca wyłącznie NoteLinkItem
      void activate(editor, range, props as NoteLinkItem);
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

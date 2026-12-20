import type { Editor, Range } from '@tiptap/core';
import { foldForSearch } from '@/domain/noteSearch';

/** Menu `/` (Ruling 22c): 13 poleceń; słowa kluczowe PL+EN są stałe, etykiety z i18n. */
export type SlashItemId =
  | 'text'
  | 'h1'
  | 'h2'
  | 'h3'
  | 'bullet'
  | 'ordered'
  | 'task'
  | 'quote'
  | 'callout'
  | 'table'
  | 'code'
  | 'rule'
  | 'noteLink';

export interface SlashItem {
  id: SlashItemId;
  labelKey: string;
  keywords: readonly string[];
}

export const SLASH_ITEMS: readonly SlashItem[] = [
  { id: 'text', labelKey: 'notes.slash.text', keywords: ['tekst', 'akapit', 'text', 'paragraph'] },
  { id: 'h1', labelKey: 'notes.slash.h1', keywords: ['naglowek', 'tytul', 'heading', 'h1'] },
  { id: 'h2', labelKey: 'notes.slash.h2', keywords: ['naglowek', 'heading', 'h2'] },
  { id: 'h3', labelKey: 'notes.slash.h3', keywords: ['naglowek', 'heading', 'h3'] },
  {
    id: 'bullet',
    labelKey: 'notes.slash.bullet',
    keywords: ['lista', 'punkty', 'wypunktowana', 'bullet', 'list'],
  },
  {
    id: 'ordered',
    labelKey: 'notes.slash.ordered',
    keywords: ['lista', 'numerowana', 'numbered', 'ordered', 'list'],
  },
  {
    id: 'task',
    labelKey: 'notes.slash.task',
    keywords: ['zadania', 'checklista', 'todo', 'checkbox', 'task'],
  },
  { id: 'quote', labelKey: 'notes.slash.quote', keywords: ['cytat', 'quote', 'blockquote'] },
  {
    id: 'callout',
    labelKey: 'notes.slash.callout',
    keywords: ['callout', 'ramka', 'wyroznienie', 'uwaga', 'note'],
  },
  { id: 'table', labelKey: 'notes.slash.table', keywords: ['tabela', 'table', 'siatka', 'grid'] },
  { id: 'code', labelKey: 'notes.slash.code', keywords: ['kod', 'code', 'snippet'] },
  {
    id: 'rule',
    labelKey: 'notes.slash.rule',
    keywords: ['linia', 'separator', 'rule', 'divider', 'line'],
  },
  {
    id: 'noteLink',
    labelKey: 'notes.slash.noteLink',
    keywords: ['notatka', 'odnosnik', 'wiki', 'note', 'link'],
  },
];

/**
 * Pozycje pasujące do `query` (bez wielkości liter i polskich znaków): etykieta lub słowo
 * kluczowe zawiera zapytanie. Puste zapytanie → wszystkie, w stałej kolejności.
 */
export function filterSlashItems(query: string, labels: (key: string) => string): SlashItemId[] {
  const q = foldForSearch(query.trim());
  return SLASH_ITEMS.filter((item) => {
    if (q === '') return true;
    if (foldForSearch(labels(item.labelKey)).includes(q)) return true;
    return item.keywords.some((k) => foldForSearch(k).includes(q));
  }).map((item) => item.id);
}

/** Usuwa wpisane `/zapytanie` i wykonuje polecenie. Wywoływane z `command` Suggestion. */
export function runSlashItem(editor: Editor, range: Range, id: SlashItemId): void {
  const chain = editor.chain().focus().deleteRange(range);
  switch (id) {
    case 'text':
      chain.setParagraph().run();
      return;
    case 'h1':
      chain.setHeading({ level: 1 }).run();
      return;
    case 'h2':
      chain.setHeading({ level: 2 }).run();
      return;
    case 'h3':
      chain.setHeading({ level: 3 }).run();
      return;
    case 'bullet':
      chain.toggleBulletList().run();
      return;
    case 'ordered':
      chain.toggleOrderedList().run();
      return;
    case 'task':
      chain.toggleTaskList().run();
      return;
    case 'quote':
      chain.toggleBlockquote().run();
      return;
    case 'callout':
      chain.setCallout().run();
      return;
    case 'table':
      chain.insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run();
      return;
    case 'code':
      chain.setCodeBlock().run();
      return;
    case 'rule':
      chain.setHorizontalRule().run();
      return;
    case 'noteLink':
      // `[[` otwiera wyszukiwarkę linków (Suggestion reaguje na każdą transakcję)
      chain.insertContent('[[').run();
      return;
  }
}

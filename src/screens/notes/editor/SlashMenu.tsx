import {
  Code,
  FileText,
  Heading1,
  Heading2,
  Heading3,
  Lightbulb,
  List,
  ListChecks,
  ListOrdered,
  Minus,
  Quote,
  Table2,
  Type,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { i18n } from '@/i18n';
import type { NoteSuggestionOptions } from './extensions';
import { filterSlashItems, runSlashItem, SLASH_ITEMS, type SlashItemId } from './slashItems';
import { createSuggestionRender } from './suggestionRender';

const ICONS: Readonly<Record<SlashItemId, ReactNode>> = {
  text: <Type className="size-4" />,
  h1: <Heading1 className="size-4" />,
  h2: <Heading2 className="size-4" />,
  h3: <Heading3 className="size-4" />,
  bullet: <List className="size-4" />,
  ordered: <ListOrdered className="size-4" />,
  task: <ListChecks className="size-4" />,
  quote: <Quote className="size-4" />,
  callout: <Lightbulb className="size-4" />,
  table: <Table2 className="size-4" />,
  code: <Code className="size-4" />,
  rule: <Minus className="size-4" />,
  noteLink: <FileText className="size-4" />,
};

function labelOf(id: SlashItemId): string {
  const item = SLASH_ITEMS.find((i) => i.id === id);
  return item === undefined ? id : i18n.t(`notes.slash.${id}`);
}

/**
 * Menu `/` (Ruling 22c): `char: '/'`, tylko po spacji lub na początku akapitu (adresy
 * `http://…` go nie otwierają), nie w bloku kodu, bez spacji w zapytaniu.
 */
export function createSlashSuggestion(): NoteSuggestionOptions {
  return {
    char: '/',
    startOfLine: false,
    allowSpaces: false,
    allow: ({ state, range }) => !state.doc.resolve(range.from).parent.type.spec.code,
    items: ({ query }) =>
      // cast: klucze pochodzą z SLASH_ITEMS
      filterSlashItems(query, (key) => i18n.t(key as `notes.slash.${SlashItemId}`)),
    command: ({ editor, range, props }) => {
      runSlashItem(editor, range, props as SlashItemId); // cast: `items` zwraca wyłącznie SlashItemId
    },
    render: createSuggestionRender<SlashItemId>({
      label: () => i18n.t('notes.slash.label'),
      toOption: (id) => ({ key: id, text: labelOf(id), icon: ICONS[id] }),
    }),
  };
}

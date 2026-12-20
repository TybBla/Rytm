import { Extension, type Editor, type Extensions } from '@tiptap/core';
import { CodeBlock } from '@tiptap/extension-code-block';
import { Link } from '@tiptap/extension-link';
import { OrderedList, TaskItem, TaskList } from '@tiptap/extension-list';
import { TableCell, TableHeader, TableKit } from '@tiptap/extension-table';
import { TextAlign } from '@tiptap/extension-text-align';
import { Placeholder } from '@tiptap/extensions';
import { StarterKit } from '@tiptap/starter-kit';
import { Suggestion, type SuggestionOptions } from '@tiptap/suggestion';
import { PluginKey } from '@tiptap/pm/state';
import {
  isAllowedHref,
  MAX_CODE_LANGUAGE_CHARS,
  orderedListType,
  TEXT_ALIGNS,
} from '@/domain/noteDoc';
import { Callout } from './callout';
import { NoteColor, NoteHighlight } from './marks';
import { pasteGuard } from './pasteGuard';
import { WikiLink } from './wikiLink';

/**
 * Schemat edytora = biała lista `normalizeDoc` (Ruling 1): te same nazwy węzłów, znaczników
 * i **atrybutów**. Rozszerzenia, które w TipTapie mają atrybuty spoza listy (link: `target`,
 * `rel`, `class`, `title`; komórka: `align`), są zawężone, a parsowanie wartości spoza
 * dziedziny daje wartość domyślną — dzięki temu wklejka nie wnosi do dokumentu niczego,
 * co `normalizeDoc` by zmienił (test w `extensions.test.tsx`).
 */

const NoteLink = Link.extend({
  addAttributes() {
    // Tylko `href`; `target`/`rel` dokłada `renderHTML` z `HTMLAttributes` opcji.
    return { href: { default: null, parseHTML: (el) => el.getAttribute('href') } };
  },
});

const NoteOrderedList = OrderedList.extend({
  addAttributes() {
    const parent = this.parent?.();
    const parentType = parent !== undefined && 'type' in parent ? parent.type.parseHTML : undefined;
    return {
      start: {
        default: 1,
        parseHTML: (el) => {
          const n = Number.parseInt(el.getAttribute('start') ?? '', 10);
          return Number.isSafeInteger(n) && n >= 1 ? n : 1;
        },
      },
      type: {
        default: null,
        // Rodzic czyta `type` i `list-style-type` (Google Docs); wynik zawężony do palety
        // typów, `'1'` = brak (postać kanoniczna jak w `normalizeDoc`).
        parseHTML: (el) => orderedListType(parentType?.(el) ?? el.getAttribute('type')) ?? null,
      },
    };
  },
});

const NoteCodeBlock = CodeBlock.extend({
  addAttributes() {
    return {
      language: {
        default: null,
        parseHTML: (el) => {
          const prefix = 'language-';
          const cls = [...(el.firstElementChild?.classList ?? [])].find((c) =>
            c.startsWith(prefix),
          );
          const lang = cls?.slice(prefix.length) ?? '';
          return lang !== '' && lang.length <= MAX_CODE_LANGUAGE_CHARS ? lang : null;
        },
        rendered: false,
      },
    };
  },
});

function parseSpan(v: string | null): number {
  const n = Number.parseInt(v ?? '', 10);
  return Number.isSafeInteger(n) && n >= 1 ? n : 1;
}

/** `colwidth` tylko jako dodatnie liczby całkowite (domena odrzuca 0 i ułamki). */
function parseColwidth(el: HTMLElement): number[] | null {
  const raw = el.getAttribute('colwidth');
  if (raw === null || raw === '') return null;
  const widths = raw.split(',').map((w) => Number(w.trim()));
  return widths.every((w) => Number.isSafeInteger(w) && w >= 1) ? widths : null;
}

const cellAttributes = {
  colspan: { default: 1, parseHTML: (el: HTMLElement) => parseSpan(el.getAttribute('colspan')) },
  rowspan: { default: 1, parseHTML: (el: HTMLElement) => parseSpan(el.getAttribute('rowspan')) },
  colwidth: {
    default: null,
    parseHTML: parseColwidth,
    renderHTML: (attrs: Record<string, unknown>) => {
      const w: unknown = attrs.colwidth;
      return Array.isArray(w) ? { colwidth: w.join(',') } : {};
    },
  },
};

const NoteTableCell = TableCell.extend({ addAttributes: () => cellAttributes });
const NoteTableHeader = TableHeader.extend({ addAttributes: () => cellAttributes });

/** Opcje Suggestion bez `editor` (dokładany przy podpięciu). */
export type NoteSuggestionOptions = Omit<SuggestionOptions, 'editor'>;

function suggestionExtension(name: string, opts: NoteSuggestionOptions): Extension {
  return Extension.create({
    name,
    addProseMirrorPlugins() {
      return [Suggestion({ pluginKey: new PluginKey(name), ...opts, editor: this.editor })];
    },
  });
}

export interface BuildExtensionsOptions {
  mode: 'edit' | 'read' | 'export';
  placeholder?: string;
  resolveTitle?: (id: string) => string | undefined;
  onTooLongPaste?: () => void;
  onCreateFromDead?: (label: string, pos: number, editor: Editor) => void;
  slash?: NoteSuggestionOptions;
  noteLink?: NoteSuggestionOptions;
}

export function buildExtensions(opts: BuildExtensionsOptions): Extensions {
  const edit = opts.mode === 'edit';
  const exts: Extensions = [
    StarterKit.configure({
      heading: { levels: [1, 2, 3] },
      link: false,
      orderedList: false,
      codeBlock: false,
      // Historia cofania i pomoce kursora tylko w edytorze (druk/eksport ich nie potrzebują).
      ...(edit
        ? {}
        : { undoRedo: false, dropcursor: false, gapcursor: false, trailingNode: false }),
    }),
    NoteLink.configure({
      openOnClick: false,
      autolink: true,
      protocols: ['http', 'https', 'mailto'],
      isAllowedUri: (url, ctx) => ctx.defaultValidate(url) && isAllowedHref(url),
      HTMLAttributes: { rel: 'noopener noreferrer nofollow', target: '_blank' },
    }),
    NoteOrderedList,
    NoteCodeBlock,
    TextAlign.configure({ types: ['heading', 'paragraph'], alignments: [...TEXT_ALIGNS] }),
    TableKit.configure({ table: { resizable: false }, tableCell: false, tableHeader: false }),
    NoteTableCell,
    NoteTableHeader,
    TaskList,
    TaskItem.configure({ nested: true }),
    NoteColor,
    NoteHighlight,
    Callout,
    WikiLink.configure({
      resolveTitle: opts.resolveTitle,
      onCreateFromDead: edit ? opts.onCreateFromDead : undefined,
      nodeView: opts.mode !== 'export',
    }),
  ];
  if (edit) {
    if (opts.placeholder !== undefined) {
      exts.push(Placeholder.configure({ placeholder: opts.placeholder }));
    }
    exts.push(pasteGuard(opts.onTooLongPaste ?? (() => undefined)));
    if (opts.slash !== undefined) exts.push(suggestionExtension('slashSuggestion', opts.slash));
    if (opts.noteLink !== undefined) {
      exts.push(suggestionExtension('noteLinkSuggestion', opts.noteLink));
    }
  }
  return exts;
}

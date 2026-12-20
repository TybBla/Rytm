import type { Editor } from '@tiptap/core';
import { useEditorState } from '@tiptap/react';
import {
  CALLOUT_COLORS,
  CALLOUT_EMOJI,
  NOTE_HIGHLIGHTS,
  NOTE_TEXT_COLORS,
  TEXT_ALIGNS,
  type CalloutColor,
  type CalloutEmoji,
  type NoteHighlight,
  type NoteTextColor,
  type TextAlign,
} from '@/domain/noteDoc';

export type BlockKind = 'text' | 'h1' | 'h2' | 'h3' | 'other';

export interface FormatState {
  editable: boolean;
  /** Kursor w bloku kodu: znaczniki niedozwolone. */
  inCode: boolean;
  /** Kursor/zaznaczenie w znaczniku `code` (inline) — inne znaczniki są wykluczone. */
  inlineCode: boolean;
  bold: boolean;
  italic: boolean;
  underline: boolean;
  strike: boolean;
  link: boolean;
  href: string;
  color: NoteTextColor | null;
  highlight: NoteHighlight | null;
  canUndo: boolean;
  canRedo: boolean;
  block: BlockKind;
  bullet: boolean;
  task: boolean;
  align: TextAlign | null;
  inTable: boolean;
  callout: { emoji: CalloutEmoji; color: CalloutColor } | null;
}

function pickOf<T extends string>(list: readonly T[], v: unknown): T | null {
  return list.find((x) => x === v) ?? null;
}

function blockOf(editor: Editor): BlockKind {
  if (editor.isActive('heading', { level: 1 })) return 'h1';
  if (editor.isActive('heading', { level: 2 })) return 'h2';
  if (editor.isActive('heading', { level: 3 })) return 'h3';
  return editor.isActive('paragraph') ? 'text' : 'other';
}

export function readFormatState(editor: Editor): FormatState {
  const attrsOf = (name: string): Record<string, unknown> => editor.getAttributes(name);
  const attrs = attrsOf('callout');
  const inCallout = editor.isActive('callout');
  const alignable = editor.isActive('paragraph') || editor.isActive('heading');
  const alignAttr: unknown = alignable
    ? (attrsOf('heading').textAlign ?? attrsOf('paragraph').textAlign)
    : null;
  const hrefAttr = attrsOf('link').href;
  return {
    editable: editor.isEditable,
    inCode: editor.isActive('codeBlock'),
    inlineCode: editor.isActive('code'),
    bold: editor.isActive('bold'),
    italic: editor.isActive('italic'),
    underline: editor.isActive('underline'),
    strike: editor.isActive('strike'),
    link: editor.isActive('link'),
    href: typeof hrefAttr === 'string' ? hrefAttr : '',
    color: pickOf(NOTE_TEXT_COLORS, attrsOf('noteColor').color),
    highlight: pickOf(NOTE_HIGHLIGHTS, attrsOf('noteHighlight').color),
    canUndo: editor.can().undo(),
    canRedo: editor.can().redo(),
    block: blockOf(editor),
    bullet: editor.isActive('bulletList'),
    task: editor.isActive('taskList'),
    align: alignable ? (pickOf(TEXT_ALIGNS, alignAttr) ?? 'left') : null,
    inTable: editor.isActive('table'),
    callout: inCallout
      ? {
          emoji: pickOf(CALLOUT_EMOJI, attrs.emoji) ?? '💡',
          color: pickOf(CALLOUT_COLORS, attrs.color) ?? 'sage',
        }
      : null,
  };
}

/**
 * Stan formatowania pod kursorem. Subskrybuje zdarzenie `transaction` edytora — `useNoteSession`
 * emituje je także po `updateState` (wczytanie notatki, odświeżenie czytelnika), które
 * samo żadnej transakcji nie wysyła.
 */
export function useFormatState(editor: Editor): FormatState {
  return useEditorState({ editor, selector: ({ editor: ed }) => readFormatState(ed) });
}

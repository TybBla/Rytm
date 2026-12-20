import { Mark, mergeAttributes } from '@tiptap/core';
import {
  NOTE_HIGHLIGHTS,
  NOTE_TEXT_COLORS,
  type NoteHighlight as NoteHighlightKey,
  type NoteTextColor,
} from '@/domain/noteDoc';

/**
 * Kolor tekstu i zakreślacz jako znaczniki z **kluczem palety** (Ruling 2): `data-color`
 * + klasa `note-c-<k>` / `note-hl-<k>` (wartości w `theme.css`). Wklejone `style="color:…"`
 * i `<mark>` bez `data-color` z palety nie tworzą znacznika.
 */

/** Pełne nazwy klas (bez składania ciągów — Tailwind/CSS widzą je dosłownie). */
export const NOTE_COLOR_CLASS: Readonly<Record<NoteTextColor, string>> = {
  gray: 'note-c-gray',
  brown: 'note-c-brown',
  red: 'note-c-red',
  orange: 'note-c-orange',
  yellow: 'note-c-yellow',
  green: 'note-c-green',
  blue: 'note-c-blue',
  purple: 'note-c-purple',
};

export const NOTE_HIGHLIGHT_CLASS: Readonly<Record<NoteHighlightKey, string>> = {
  yellow: 'note-hl-yellow',
  green: 'note-hl-green',
  blue: 'note-hl-blue',
  pink: 'note-hl-pink',
  orange: 'note-hl-orange',
  purple: 'note-hl-purple',
};

function pick<T extends string>(list: readonly T[], v: unknown): T | null {
  return list.find((x) => x === v) ?? null;
}

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    noteColor: {
      setNoteColor: (color: NoteTextColor) => ReturnType;
      unsetNoteColor: () => ReturnType;
    };
    noteHighlight: {
      setNoteHighlight: (color: NoteHighlightKey) => ReturnType;
      toggleNoteHighlight: (color: NoteHighlightKey) => ReturnType;
      unsetNoteHighlight: () => ReturnType;
    };
  }
}

export const NoteColor = Mark.create({
  name: 'noteColor',

  addAttributes() {
    return {
      color: {
        default: null,
        parseHTML: (el) => pick(NOTE_TEXT_COLORS, el.getAttribute('data-color')),
        renderHTML: () => ({}),
      },
    };
  },

  parseHTML() {
    return [
      {
        tag: 'span[data-color]',
        getAttrs: (el) =>
          pick(NOTE_TEXT_COLORS, el.getAttribute('data-color')) === null ? false : null,
      },
    ];
  },

  renderHTML({ mark, HTMLAttributes }) {
    const color = pick(NOTE_TEXT_COLORS, mark.attrs.color);
    if (color === null) return ['span', HTMLAttributes, 0];
    return [
      'span',
      mergeAttributes(HTMLAttributes, { 'data-color': color, class: NOTE_COLOR_CLASS[color] }),
      0,
    ];
  },

  addCommands() {
    return {
      setNoteColor:
        (color) =>
        ({ commands }) =>
          commands.setMark(this.name, { color }),
      unsetNoteColor:
        () =>
        ({ commands }) =>
          commands.unsetMark(this.name),
    };
  },
});

export const NoteHighlight = Mark.create({
  name: 'noteHighlight',

  addAttributes() {
    return {
      color: {
        default: null,
        parseHTML: (el) => pick(NOTE_HIGHLIGHTS, el.getAttribute('data-color')),
        renderHTML: () => ({}),
      },
    };
  },

  parseHTML() {
    return [
      {
        tag: 'mark[data-color]',
        getAttrs: (el) =>
          pick(NOTE_HIGHLIGHTS, el.getAttribute('data-color')) === null ? false : null,
      },
    ];
  },

  renderHTML({ mark, HTMLAttributes }) {
    const color = pick(NOTE_HIGHLIGHTS, mark.attrs.color);
    if (color === null) return ['mark', HTMLAttributes, 0];
    return [
      'mark',
      mergeAttributes(HTMLAttributes, { 'data-color': color, class: NOTE_HIGHLIGHT_CLASS[color] }),
      0,
    ];
  },

  addCommands() {
    return {
      setNoteHighlight:
        (color) =>
        ({ commands }) =>
          commands.setMark(this.name, { color }),
      toggleNoteHighlight:
        (color) =>
        ({ commands, editor }) =>
          editor.isActive(this.name, { color })
            ? commands.unsetMark(this.name)
            : commands.setMark(this.name, { color }),
      unsetNoteHighlight:
        () =>
        ({ commands }) =>
          commands.unsetMark(this.name),
    };
  },
});

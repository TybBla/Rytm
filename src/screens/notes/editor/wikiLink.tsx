import {
  useEffect,
  useRef,
  useState,
  type FocusEvent,
  type KeyboardEvent,
  type MouseEvent,
} from 'react';
import { mergeAttributes, Node, type Editor } from '@tiptap/core';
import { NodeViewWrapper, ReactNodeViewRenderer, type ReactNodeViewProps } from '@tiptap/react';
import { Unlink } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { noteHref } from '@/app/routes';
import { MAX_LABEL_CHARS, MAX_NOTE_ID_CHARS, WIKI_LINK } from '@/domain/noteDoc';
import { useNoteTitlesContext } from '../noteTitles';

/**
 * Ruling 5: `wikiLink { noteId, label }` — inline atom. `label` = tytuł w chwili wstawienia;
 * wyświetlany jest bieżący tytuł celu (NodeView z `NoteTitlesContext`, eksport z `resolveTitle`).
 * Brak reguł wklejania/wpisywania: tekst `[[X]]` zostaje tekstem (Ruling 17).
 */

export interface WikiLinkOptions {
  /** Tytuł celu w eksporcie (`renderHTML`); `undefined` → `label`. */
  resolveTitle: ((noteId: string) => string | undefined) | undefined;
  /** Klik „Utwórz notatkę” na martwym linku (tylko tryb edycji). */
  onCreateFromDead: ((label: string, pos: number, editor: Editor) => void) | undefined;
  /** `false` w trybie eksportu: czysty `renderHTML` bez Reacta. */
  nodeView: boolean;
}

export interface WikiLinkAttrs {
  noteId: string;
  label: string;
}

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    wikiLink: {
      insertWikiLink: (attrs: WikiLinkAttrs) => ReturnType;
    };
  }
}

export function isNoteId(v: unknown): v is string {
  return typeof v === 'string' && v.trim() !== '' && v.length <= MAX_NOTE_ID_CHARS;
}

/** Przycina etykietę do `MAX_LABEL_CHARS` punktów kodowych (jak `normalizeDoc`). */
export function clipLabel(s: string): string {
  const chars = Array.from(s);
  return chars.length <= MAX_LABEL_CHARS ? s : chars.slice(0, MAX_LABEL_CHARS).join('');
}

function attrString(v: unknown): string {
  return typeof v === 'string' ? v : '';
}

function parseLink(el: HTMLElement): WikiLinkAttrs | false {
  const noteId = el.getAttribute('data-note-id');
  if (!isNoteId(noteId)) return false;
  return { noteId, label: clipLabel(el.getAttribute('data-label') ?? el.textContent) };
}

export const WikiLink = Node.create<WikiLinkOptions>({
  name: WIKI_LINK,
  group: 'inline',
  inline: true,
  atom: true,
  selectable: true,

  addOptions() {
    return { resolveTitle: undefined, onCreateFromDead: undefined, nodeView: true };
  },

  addAttributes() {
    return {
      noteId: {
        default: null,
        parseHTML: (el) => el.getAttribute('data-note-id'),
        renderHTML: () => ({}),
      },
      label: {
        default: '',
        parseHTML: (el) => clipLabel(el.getAttribute('data-label') ?? el.textContent),
        renderHTML: () => ({}),
      },
    };
  },

  parseHTML() {
    return [
      { tag: 'span[data-note-id]', getAttrs: parseLink },
      { tag: 'a[data-note-id]', getAttrs: parseLink },
    ];
  },

  renderHTML({ node, HTMLAttributes }) {
    const noteId = attrString(node.attrs.noteId);
    const label = attrString(node.attrs.label);
    const title = this.options.resolveTitle?.(noteId) ?? label;
    return [
      'span',
      mergeAttributes(HTMLAttributes, {
        class: 'note-link',
        'data-note-id': noteId,
        'data-label': label,
      }),
      title,
    ];
  },

  renderText({ node }) {
    return (
      this.options.resolveTitle?.(attrString(node.attrs.noteId)) ?? attrString(node.attrs.label)
    );
  },

  addCommands() {
    return {
      insertWikiLink:
        ({ noteId, label }) =>
        ({ commands }) =>
          isNoteId(noteId) &&
          commands.insertContent({ type: this.name, attrs: { noteId, label: clipLabel(label) } }),
    };
  },

  addNodeView() {
    if (!this.options.nodeView) return null;
    const onCreateFromDead = this.options.onCreateFromDead;
    function View(props: ReactNodeViewProps) {
      return <WikiLinkView {...props} onCreateFromDead={onCreateFromDead} />;
    }
    return ReactNodeViewRenderer(View, { as: 'span' });
  },
});

function WikiLinkView({
  node,
  getPos,
  editor,
  onCreateFromDead,
}: ReactNodeViewProps & { onCreateFromDead: WikiLinkOptions['onCreateFromDead'] }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const titles = useNoteTitlesContext();
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLSpanElement | null>(null);
  const triggerRef = useRef<HTMLSpanElement | null>(null);
  const actionRef = useRef<HTMLButtonElement | null>(null);
  const noteId = attrString(node.attrs.noteId);
  const label = attrString(node.attrs.label);
  const entry = titles?.get(noteId);

  // Dostępność popovera (Enter/Spacja otwierają, fokus wchodzi do środka; blur, klik poza
  // i Escape zamykają). Efekt przed wczesnym `return` — kolejność hooków stała.
  useEffect(() => {
    if (!open) return;
    actionRef.current?.focus();
    const onDown = (e: Event): void => {
      if (e.target instanceof Element && wrapRef.current?.contains(e.target) === true) return;
      setOpen(false);
    };
    document.addEventListener('pointerdown', onDown, true);
    return () => {
      document.removeEventListener('pointerdown', onDown, true);
    };
  }, [open]);

  const onTriggerKey = (e: KeyboardEvent<HTMLSpanElement>): void => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      e.stopPropagation();
      setOpen((o) => !o);
    } else if (e.key === 'Escape') {
      setOpen(false);
    }
  };

  // Martwy dopiero, gdy tytuły są wczytane i cel nie żyje (wczytywanie ≠ usunięcie).
  if (entry !== undefined && !entry.live) {
    const canCreate = onCreateFromDead !== undefined && editor.isEditable;
    return (
      <NodeViewWrapper
        as="span"
        className="note-link-wrap"
        ref={wrapRef}
        onBlur={(e: FocusEvent<HTMLSpanElement>) => {
          const next = e.relatedTarget;
          if (open && !(next instanceof Element && wrapRef.current?.contains(next) === true)) {
            setOpen(false);
          }
        }}
      >
        <span
          ref={triggerRef}
          className="note-link-dead"
          title={t('notes.deadLink')}
          role={canCreate ? 'button' : undefined}
          tabIndex={canCreate ? 0 : undefined}
          aria-expanded={canCreate ? open : undefined}
          onClick={
            canCreate
              ? () => {
                  setOpen((o) => !o);
                }
              : undefined
          }
          onKeyDown={canCreate ? onTriggerKey : undefined}
        >
          <Unlink aria-hidden className="note-link-icon" />
          {label === '' ? t('notes.untitled') : label}
        </span>
        {open && canCreate && (
          <span
            className="note-link-popover"
            contentEditable={false}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                e.preventDefault();
                e.stopPropagation();
                setOpen(false);
                triggerRef.current?.focus();
              }
            }}
          >
            <button
              ref={actionRef}
              type="button"
              className="note-link-popover-btn"
              onClick={() => {
                setOpen(false);
                const pos = getPos();
                if (pos !== undefined) onCreateFromDead(label, pos, editor);
              }}
            >
              {t('notes.createNote', { title: label === '' ? t('notes.untitled') : label })}
            </button>
          </span>
        )}
      </NodeViewWrapper>
    );
  }

  const title = entry?.title ?? label;
  const href = noteHref(noteId);
  return (
    <NodeViewWrapper as="span" className="note-link-wrap">
      <a
        href={href}
        className="note-link"
        onClick={(e: MouseEvent<HTMLAnchorElement>) => {
          if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
          e.preventDefault();
          void navigate(href);
        }}
      >
        {title === '' ? t('notes.untitled') : title}
      </a>
    </NodeViewWrapper>
  );
}

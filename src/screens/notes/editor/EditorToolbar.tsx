import { useEffect, useRef, useState } from 'react';
import type { Editor } from '@tiptap/core';
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  ChevronDown,
  FileText,
  List,
  ListChecks,
  Plus,
  Redo2,
  Undo2,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { TEXT_ALIGNS, type TextAlign } from '@/domain/noteDoc';
import { cn } from '@/lib/utils';
import { BlockControls } from './BlockControls';
import { ToolbarButton } from './ToolbarButton';
import { useFormatState, type BlockKind } from './useFormatState';
import { useKeyboardInset } from './useKeyboardInset';
import { useRovingToolbar } from './useRovingToolbar';

/** Wysokość miejsca, które treść rezerwuje pod stałym paskiem na dotyku (px, z zapasem). */
export const TOOLBAR_RESERVE_PX = 112;

const ALIGN_ICONS: Readonly<Record<TextAlign, typeof AlignLeft>> = {
  left: AlignLeft,
  center: AlignCenter,
  right: AlignRight,
  justify: AlignJustify,
};

const BLOCK_KEYS = {
  text: 'notes.toolbar.blockText',
  h1: 'notes.toolbar.blockH1',
  h2: 'notes.toolbar.blockH2',
  h3: 'notes.toolbar.blockH3',
  other: 'notes.toolbar.blockType',
} as const satisfies Record<BlockKind, string>;

const ALIGN_KEYS = {
  left: 'notes.toolbar.align.left',
  center: 'notes.toolbar.align.center',
  right: 'notes.toolbar.align.right',
  justify: 'notes.toolbar.align.justify',
} as const satisfies Record<TextAlign, string>;

/** Wstawia `/` (z odstępem, gdy kursor stoi tuż za znakiem), co otwiera menu poleceń. */
export function openSlashMenu(editor: Editor): void {
  const { from } = editor.state.selection;
  const before = editor.state.doc.textBetween(Math.max(0, from - 1), from, '\n', '\n');
  const text = before === '' || /\s/.test(before) ? '/' : ' /';
  editor.chain().focus().insertContent(text).run();
}

/**
 * Pasek stały (Ruling 22b): cofnij, ponów, typ bloku (z wyrównaniem), lista punktowana,
 * lista zadań, `[[`, „+” (menu `/`). Na dotyku (`coarse`) pojawia się tylko przy fokusie
 * w treści i przykleja do dolnej krawędzi widocznego obszaru (nad klawiaturą ekranową);
 * na myszy jest przyklejony u góry edytora. Przewija się poziomo wewnątrz siebie.
 */
export function EditorToolbar({ editor, coarse }: { editor: Editor; coarse: boolean }) {
  const { t } = useTranslation();
  const fmt = useFormatState(editor);
  const inset = useKeyboardInset();
  const rootRef = useRef<HTMLDivElement | null>(null);
  const rowRef = useRef<HTMLDivElement | null>(null);
  const roving = useRovingToolbar(rowRef);
  const [focused, setFocused] = useState(editor.isFocused);
  const [blockOpen, setBlockOpen] = useState(false);

  useEffect(() => {
    const recheck = (): void => {
      setFocused(editor.isFocused || rootRef.current?.contains(document.activeElement) === true);
    };
    const onFocus = (): void => {
      setFocused(true);
    };
    const onBlur = (): void => {
      // fokus przenosi się w następnym kroku — wtedy `activeElement` jest już docelowy
      window.setTimeout(recheck, 0);
    };
    editor.on('focus', onFocus);
    editor.on('blur', onBlur);
    return () => {
      editor.off('focus', onFocus);
      editor.off('blur', onBlur);
    };
  }, [editor]);

  // Zmienne CSS stałego paska (React nie typuje własnych właściwości `--*`): klawiatura
  // otwarta → tuż nad nią; zamknięta → nad dolną nawigacją (wąski ekran). Od 840 px nawigacja
  // jest pionowa po lewej (`left-32`), więc dolny odstęp to tylko klawiatura.
  useEffect(() => {
    const el = rootRef.current;
    if (el === null) return;
    el.style.setProperty(
      '--tb-bottom',
      inset > 0 ? `${String(inset)}px` : 'calc(4.75rem + env(safe-area-inset-bottom))',
    );
    el.style.setProperty('--tb-bottom-wide', `${String(inset)}px`);
  });

  const blockPanel = blockOpen && focused;
  if (!fmt.editable) return null;
  if (coarse && !focused) return null;

  const chain = () => editor.chain().focus();
  const alignable = fmt.align !== null;

  return (
    <div
      ref={rootRef}
      data-testid="editor-toolbar"
      className={cn(
        'z-20 bg-surface',
        coarse
          ? 'fixed right-0 bottom-[var(--tb-bottom)] left-0 border-t border-hairline shadow-[0_-2px_8px_rgb(0_0_0/0.06)] min-[840px]:bottom-[var(--tb-bottom-wide)] min-[840px]:left-32'
          : 'sticky top-0 rounded-[14px] border border-hairline',
      )}
      onKeyDown={(e) => {
        if (e.key === 'Escape' && blockOpen) {
          e.preventDefault();
          setBlockOpen(false);
        }
      }}
      onBlur={(e) => {
        const next = e.relatedTarget;
        if (next instanceof Node && rootRef.current?.contains(next) === true) return;
        window.setTimeout(() => {
          setFocused(
            editor.isFocused || rootRef.current?.contains(document.activeElement) === true,
          );
        }, 0);
      }}
    >
      <BlockControls editor={editor} fmt={fmt} />
      <div
        ref={rowRef}
        role="toolbar"
        aria-label={t('notes.toolbar.label')}
        data-no-swipe
        className="flex items-center overflow-x-auto px-1 py-0.5"
        onKeyDown={roving.onKeyDown}
      >
        <ToolbarButton
          label={t('notes.toolbar.undo')}
          disabled={!fmt.canUndo}
          onClick={() => chain().undo().run()}
        >
          <Undo2 aria-hidden className="size-5" />
        </ToolbarButton>
        <ToolbarButton
          label={t('notes.toolbar.redo')}
          disabled={!fmt.canRedo}
          onClick={() => chain().redo().run()}
        >
          <Redo2 aria-hidden className="size-5" />
        </ToolbarButton>
        <button
          type="button"
          aria-label={t('notes.toolbar.blockType')}
          aria-expanded={blockPanel}
          aria-haspopup="true"
          className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-[10px] px-3 text-sm font-semibold whitespace-nowrap text-ink hover:bg-sunk aria-expanded:bg-field-tint focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-field-deep"
          onMouseDown={(e) => {
            e.preventDefault();
          }}
          onClick={() => {
            setBlockOpen((o) => !o);
          }}
        >
          {t(BLOCK_KEYS[fmt.block])}
          <ChevronDown aria-hidden className="size-4" />
        </button>
        <ToolbarButton
          label={t('notes.toolbar.bullet')}
          pressed={fmt.bullet}
          onClick={() => chain().toggleBulletList().run()}
        >
          <List aria-hidden className="size-5" />
        </ToolbarButton>
        <ToolbarButton
          label={t('notes.toolbar.task')}
          pressed={fmt.task}
          onClick={() => chain().toggleTaskList().run()}
        >
          <ListChecks aria-hidden className="size-5" />
        </ToolbarButton>
        <ToolbarButton
          label={t('notes.toolbar.noteLink')}
          disabled={fmt.inCode}
          onClick={() => chain().insertContent('[[').run()}
        >
          <FileText aria-hidden className="size-5" />
        </ToolbarButton>
        <ToolbarButton
          label={t('notes.toolbar.insert')}
          disabled={fmt.inCode}
          onClick={() => {
            openSlashMenu(editor);
          }}
        >
          <Plus aria-hidden className="size-5" />
        </ToolbarButton>
      </div>
      {blockPanel && (
        <div
          role="group"
          aria-label={t('notes.toolbar.blockType')}
          data-no-swipe
          className={cn(
            'absolute right-0 left-0 flex flex-col gap-0.5 overflow-x-auto rounded-[14px] border border-hairline bg-surface p-1 shadow-lg',
            coarse ? 'bottom-full mb-1' : 'top-full mt-1',
          )}
        >
          <div className="flex">
            <BlockButton
              label={t('notes.toolbar.blockText')}
              pressed={fmt.block === 'text'}
              onClick={() => {
                chain().setParagraph().run();
                setBlockOpen(false);
              }}
            />
            <BlockButton
              label={t('notes.toolbar.blockH1')}
              pressed={fmt.block === 'h1'}
              onClick={() => {
                chain().setHeading({ level: 1 }).run();
                setBlockOpen(false);
              }}
            />
            <BlockButton
              label={t('notes.toolbar.blockH2')}
              pressed={fmt.block === 'h2'}
              onClick={() => {
                chain().setHeading({ level: 2 }).run();
                setBlockOpen(false);
              }}
            />
            <BlockButton
              label={t('notes.toolbar.blockH3')}
              pressed={fmt.block === 'h3'}
              onClick={() => {
                chain().setHeading({ level: 3 }).run();
                setBlockOpen(false);
              }}
            />
          </div>
          {alignable && (
            <div role="group" aria-label={t('notes.toolbar.align.label')} className="flex">
              {TEXT_ALIGNS.map((a) => {
                const Icon = ALIGN_ICONS[a];
                return (
                  <ToolbarButton
                    key={a}
                    label={t(ALIGN_KEYS[a])}
                    pressed={fmt.align === a}
                    onClick={() => {
                      chain().setTextAlign(a).run();
                    }}
                  >
                    <Icon aria-hidden className="size-5" />
                  </ToolbarButton>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function BlockButton({
  label,
  pressed,
  onClick,
}: {
  label: string;
  pressed: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      className="inline-flex min-h-11 shrink-0 items-center rounded-[10px] px-3 text-sm whitespace-nowrap text-ink hover:bg-sunk aria-pressed:bg-field-tint aria-pressed:font-semibold focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-field-deep"
      onMouseDown={(e) => {
        e.preventDefault();
      }}
      onClick={onClick}
    >
      {label}
    </button>
  );
}

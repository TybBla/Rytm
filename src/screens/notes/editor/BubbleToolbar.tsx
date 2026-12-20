import { useRef, useState } from 'react';
import type { Editor } from '@tiptap/core';
import { BubbleMenu } from '@tiptap/react/menus';
import { TextSelection } from '@tiptap/pm/state';
import {
  Bold,
  FileText,
  Highlighter,
  Italic,
  Link2,
  Palette,
  Strikethrough,
  Underline,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { ColorPicker } from './ColorPicker';
import { LinkDialog } from './LinkDialog';
import { ToolbarButton } from './ToolbarButton';
import { useCoarsePointer } from './useCoarsePointer';
import { useFormatState } from './useFormatState';
import { useRovingToolbar } from './useRovingToolbar';

type Panel = 'color' | 'highlight' | 'link' | null;

/**
 * Pływający pasek przy niepustym zaznaczeniu tekstu (Ruling 22a): B, I, U, S, kolor,
 * zakreślacz, link www, link do notatki. Nie pojawia się w bloku kodu (znaczniki niedozwolone),
 * przy zaznaczeniu węzła/komórek ani w trybie odczytu. Na dotyku pod zaznaczeniem — nad nim
 * system pokazuje własne menu (kopiuj/wytnij). Przewija się poziomo wewnątrz siebie.
 */
export function BubbleToolbar({ editor }: { editor: Editor }) {
  const { t } = useTranslation();
  const coarse = useCoarsePointer();
  const fmt = useFormatState(editor);
  const [panel, setPanel] = useState<Panel>(null);
  const rowRef = useRef<HTMLDivElement | null>(null);
  const roving = useRovingToolbar(rowRef);
  // znacznik `code` wyklucza pozostałe znaczniki — przyciski formatowania nieaktywne
  const blocked = fmt.inCode || fmt.inlineCode;
  const chain = () => editor.chain().focus();

  const closePanel = (): void => {
    setPanel(null);
    editor.commands.focus();
  };

  return (
    <BubbleMenu
      editor={editor}
      pluginKey="noteBubble"
      shouldShow={({ state, editor: ed }) => {
        const sel = state.selection;
        return (
          ed.isEditable && sel instanceof TextSelection && !sel.empty && !ed.isActive('codeBlock')
        );
      }}
      options={{
        placement: coarse ? 'bottom' : 'top',
        offset: 8,
        flip: true,
        shift: { padding: 8 },
        onHide: () => {
          setPanel(null);
        },
      }}
      className="z-30 max-w-[calc(100vw-1rem)] rounded-[14px] border border-hairline bg-surface shadow-lg"
    >
      {panel === 'link' ? (
        <div data-no-swipe className="w-72 max-w-full">
          <LinkDialog
            initialHref={fmt.href}
            onApply={(href) => {
              chain().extendMarkRange('link').setLink({ href }).run();
              setPanel(null);
            }}
            onRemove={() => {
              chain().extendMarkRange('link').unsetLink().run();
              setPanel(null);
            }}
            onClose={closePanel}
          />
        </div>
      ) : panel === null ? (
        <div
          ref={rowRef}
          role="toolbar"
          aria-label={t('notes.toolbar.bubbleLabel')}
          data-no-swipe
          className="flex overflow-x-auto p-0.5"
          onKeyDown={roving.onKeyDown}
        >
          <ToolbarButton
            disabled={blocked}
            label={t('notes.toolbar.bold')}
            pressed={fmt.bold}
            onClick={() => chain().toggleBold().run()}
          >
            <Bold aria-hidden className="size-5" />
          </ToolbarButton>
          <ToolbarButton
            disabled={blocked}
            label={t('notes.toolbar.italic')}
            pressed={fmt.italic}
            onClick={() => chain().toggleItalic().run()}
          >
            <Italic aria-hidden className="size-5" />
          </ToolbarButton>
          <ToolbarButton
            disabled={blocked}
            label={t('notes.toolbar.underline')}
            pressed={fmt.underline}
            onClick={() => chain().toggleUnderline().run()}
          >
            <Underline aria-hidden className="size-5" />
          </ToolbarButton>
          <ToolbarButton
            disabled={blocked}
            label={t('notes.toolbar.strike')}
            pressed={fmt.strike}
            onClick={() => chain().toggleStrike().run()}
          >
            <Strikethrough aria-hidden className="size-5" />
          </ToolbarButton>
          <ToolbarButton
            disabled={blocked}
            label={t('notes.toolbar.textColor')}
            pressed={fmt.color !== null}
            onClick={() => {
              setPanel('color');
            }}
          >
            <Palette aria-hidden className="size-5" />
          </ToolbarButton>
          <ToolbarButton
            disabled={blocked}
            label={t('notes.toolbar.highlight')}
            pressed={fmt.highlight !== null}
            onClick={() => {
              setPanel('highlight');
            }}
          >
            <Highlighter aria-hidden className="size-5" />
          </ToolbarButton>
          <ToolbarButton
            disabled={blocked}
            label={t('notes.toolbar.link')}
            pressed={fmt.link}
            onClick={() => {
              setPanel('link');
            }}
          >
            <Link2 aria-hidden className="size-5" />
          </ToolbarButton>
          <ToolbarButton
            label={t('notes.toolbar.noteLink')}
            onClick={() => {
              // `[[` za zaznaczeniem (nie zamiast niego) otwiera wyszukiwarkę (Ruling 23)
              chain().setTextSelection(editor.state.selection.to).insertContent('[[').run();
            }}
          >
            <FileText aria-hidden className="size-5" />
          </ToolbarButton>
        </div>
      ) : (
        <div
          data-no-swipe
          className="p-1"
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.preventDefault();
              e.stopPropagation();
              setPanel(null);
            }
          }}
        >
          {panel === 'color' ? (
            <ColorPicker
              kind="text"
              value={fmt.color}
              onPick={(c) => {
                if (c === null) chain().unsetNoteColor().run();
                else chain().setNoteColor(c).run();
                setPanel(null);
              }}
            />
          ) : (
            <ColorPicker
              kind="highlight"
              value={fmt.highlight}
              onPick={(c) => {
                if (c === null) chain().unsetNoteHighlight().run();
                else chain().setNoteHighlight(c).run();
                setPanel(null);
              }}
            />
          )}
        </div>
      )}
    </BubbleMenu>
  );
}

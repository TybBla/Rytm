import { useRef, type ReactNode } from 'react';
import type { Editor } from '@tiptap/core';
import { BetweenHorizontalEnd, BetweenVerticalEnd, Check, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import {
  CALLOUT_COLORS,
  CALLOUT_EMOJI,
  type CalloutColor,
  type CalloutEmoji,
} from '@/domain/noteDoc';
import { cn } from '@/lib/utils';
import { CALLOUT_CLASS } from './callout';
import { ToolbarButton } from './ToolbarButton';
import type { FormatState } from './useFormatState';
import { useRovingToolbar } from './useRovingToolbar';

const EMOJI_KEYS = {
  '💡': 'notes.toolbar.callout.emojis.bulb',
  '⚠️': 'notes.toolbar.callout.emojis.warning',
  '✅': 'notes.toolbar.callout.emojis.check',
  '📌': 'notes.toolbar.callout.emojis.pin',
  '❓': 'notes.toolbar.callout.emojis.question',
  '📝': 'notes.toolbar.callout.emojis.memo',
} as const satisfies Record<CalloutEmoji, string>;

const COLOR_KEYS = {
  sage: 'notes.toolbar.callout.colors.sage',
  clay: 'notes.toolbar.callout.colors.clay',
  sand: 'notes.toolbar.callout.colors.sand',
  sky: 'notes.toolbar.callout.colors.sky',
} as const satisfies Record<CalloutColor, string>;

function TextButton({
  onClick,
  icon,
  children,
}: {
  onClick: () => void;
  icon: ReactNode;
  children: string;
}) {
  return (
    <button
      type="button"
      className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-[10px] px-3 text-sm whitespace-nowrap text-ink hover:bg-sunk focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-field-deep"
      onMouseDown={(e) => {
        e.preventDefault();
      }}
      onClick={onClick}
    >
      <span aria-hidden className="flex">
        {icon}
      </span>
      {children}
    </button>
  );
}

/**
 * Kontrolki bloku pod kursorem: tabela (wiersze/kolumny/usuń) albo callout (ikona, kolor,
 * usuń). Poza takimi blokami nic nie renderuje. Wyrównanie jest w menu typu bloku paska.
 */
export function BlockControls({ editor, fmt }: { editor: Editor; fmt: FormatState }) {
  const { t } = useTranslation();
  const ref = useRef<HTMLDivElement | null>(null);
  const roving = useRovingToolbar(ref);
  if (!fmt.editable || (!fmt.inTable && fmt.callout === null)) return null;
  const chain = () => editor.chain().focus();

  return (
    <div
      ref={ref}
      role="toolbar"
      aria-label={fmt.inTable ? t('notes.toolbar.table.label') : t('notes.toolbar.callout.label')}
      data-no-swipe
      className="flex items-center overflow-x-auto"
      onKeyDown={roving.onKeyDown}
    >
      {fmt.inTable && (
        <>
          <TextButton
            icon={<BetweenHorizontalEnd className="size-4" />}
            onClick={() => chain().addRowAfter().run()}
          >
            {t('notes.toolbar.table.addRow')}
          </TextButton>
          <TextButton
            icon={<BetweenVerticalEnd className="size-4" />}
            onClick={() => chain().addColumnAfter().run()}
          >
            {t('notes.toolbar.table.addColumn')}
          </TextButton>
          <TextButton
            icon={<Trash2 className="size-4" />}
            onClick={() => chain().deleteRow().run()}
          >
            {t('notes.toolbar.table.deleteRow')}
          </TextButton>
          <TextButton
            icon={<Trash2 className="size-4" />}
            onClick={() => chain().deleteColumn().run()}
          >
            {t('notes.toolbar.table.deleteColumn')}
          </TextButton>
          <TextButton
            icon={<Trash2 className="size-4" />}
            onClick={() => chain().deleteTable().run()}
          >
            {t('notes.toolbar.table.deleteTable')}
          </TextButton>
        </>
      )}
      {fmt.callout !== null && (
        <>
          {CALLOUT_EMOJI.map((emoji) => (
            <ToolbarButton
              key={emoji}
              label={t(EMOJI_KEYS[emoji])}
              pressed={fmt.callout?.emoji === emoji}
              onClick={() => chain().updateCallout({ emoji }).run()}
            >
              <span aria-hidden className="text-lg">
                {emoji}
              </span>
            </ToolbarButton>
          ))}
          {CALLOUT_COLORS.map((color) => (
            <ToolbarButton
              key={color}
              label={t(COLOR_KEYS[color])}
              pressed={fmt.callout?.color === color}
              onClick={() => chain().updateCallout({ color }).run()}
            >
              <span
                aria-hidden
                className={cn(
                  'flex size-7 items-center justify-center rounded-full border border-control',
                  CALLOUT_CLASS[color],
                )}
              >
                {fmt.callout?.color === color && <Check className="size-4 text-field-deep" />}
              </span>
            </ToolbarButton>
          ))}
          <TextButton
            icon={<Trash2 className="size-4" />}
            onClick={() => chain().unsetCallout().run()}
          >
            {t('notes.toolbar.callout.remove')}
          </TextButton>
        </>
      )}
    </div>
  );
}

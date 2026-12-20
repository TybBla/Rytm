import { Check, Ban } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import {
  NOTE_HIGHLIGHTS,
  NOTE_TEXT_COLORS,
  type NoteHighlight,
  type NoteTextColor,
} from '@/domain/noteDoc';
import { cn } from '@/lib/utils';
import { NOTE_COLOR_CLASS, NOTE_HIGHLIGHT_CLASS } from './marks';

const LABEL_KEYS = {
  gray: 'notes.toolbar.colors.gray',
  brown: 'notes.toolbar.colors.brown',
  red: 'notes.toolbar.colors.red',
  orange: 'notes.toolbar.colors.orange',
  yellow: 'notes.toolbar.colors.yellow',
  green: 'notes.toolbar.colors.green',
  blue: 'notes.toolbar.colors.blue',
  purple: 'notes.toolbar.colors.purple',
  pink: 'notes.toolbar.colors.pink',
} as const satisfies Record<NoteTextColor | NoteHighlight, string>;

function colorClass(kind: 'text' | 'highlight', k: NoteTextColor | NoteHighlight): string {
  if (kind === 'text') {
    return NOTE_COLOR_CLASS[NOTE_TEXT_COLORS.find((c) => c === k) ?? 'gray'];
  }
  return NOTE_HIGHLIGHT_CLASS[NOTE_HIGHLIGHTS.find((c) => c === k) ?? 'yellow'];
}

export type ColorPickerProps =
  | { kind: 'text'; value: NoteTextColor | null; onPick: (c: NoteTextColor | null) => void }
  | { kind: 'highlight'; value: NoteHighlight | null; onPick: (c: NoteHighlight | null) => void };

/**
 * Siatka kolorów (8 tekstu / 6 zakreślaczy) + „Bez koloru”. Każda próbka ma nazwę w
 * `aria-label`, a wybrana — ptaszek (stan nie tylko kolorem), 44×44 px.
 */
export function ColorPicker(props: ColorPickerProps) {
  const { t } = useTranslation();
  const label = props.kind === 'text' ? t('notes.toolbar.textColor') : t('notes.toolbar.highlight');
  const none = props.kind === 'text' ? t('notes.toolbar.noColor') : t('notes.toolbar.noHighlight');
  const keys: readonly (NoteTextColor | NoteHighlight)[] =
    props.kind === 'text' ? NOTE_TEXT_COLORS : NOTE_HIGHLIGHTS;
  const choose = (k: string | null): void => {
    if (props.kind === 'text') {
      props.onPick(NOTE_TEXT_COLORS.find((c) => c === k) ?? null);
    } else {
      props.onPick(NOTE_HIGHLIGHTS.find((c) => c === k) ?? null);
    }
  };
  const swatch =
    'relative inline-flex size-11 shrink-0 items-center justify-center rounded-[10px] text-base font-semibold focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-field-deep';
  return (
    <div role="group" aria-label={label} className="flex max-w-[15rem] flex-wrap gap-0.5">
      {keys.map((k) => {
        const selected = props.value === k;
        const cls = colorClass(props.kind, k);
        return (
          <button
            key={k}
            type="button"
            aria-label={t(LABEL_KEYS[k])}
            title={t(LABEL_KEYS[k])}
            aria-pressed={selected}
            className={cn(swatch, 'hover:bg-sunk', selected && 'bg-field-tint')}
            onMouseDown={(e) => {
              e.preventDefault();
            }}
            onClick={() => {
              choose(k);
            }}
          >
            <span aria-hidden className={cn('rounded px-1.5 leading-7', cls)}>
              A
            </span>
            {selected && (
              <Check aria-hidden className="absolute right-1 bottom-1 size-3.5 text-field-deep" />
            )}
          </button>
        );
      })}
      <button
        type="button"
        aria-label={none}
        title={none}
        className={cn(swatch, 'hover:bg-sunk')}
        onMouseDown={(e) => {
          e.preventDefault();
        }}
        onClick={() => {
          choose(null);
        }}
      >
        <Ban aria-hidden className="size-5 text-muted" />
      </button>
    </div>
  );
}

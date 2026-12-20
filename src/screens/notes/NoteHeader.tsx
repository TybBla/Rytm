import { useLayoutEffect, useRef } from 'react';
import {
  ArrowLeft,
  FileCode,
  FileText,
  MoreHorizontal,
  Printer,
  Shrub,
  Sprout,
  Trash2,
  TreeDeciduous,
} from 'lucide-react';
import { DropdownMenu } from 'radix-ui';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import type { SaveState } from '@/app/notes/noteSaver';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import type { NoteStatus } from '@/data/schemas';

const STATUSES: readonly { value: NoteStatus; Icon: typeof Sprout }[] = [
  { value: 'seedling', Icon: Sprout },
  { value: 'shrub', Icon: Shrub },
  { value: 'tree', Icon: TreeDeciduous },
];

export const MAX_TITLE_CHARS = 200;

const ICON_BUTTON =
  'text-ink hover:bg-sunk rounded-button inline-flex size-11 shrink-0 items-center justify-center';
const STATUS_ITEM =
  'text-muted data-[state=on]:bg-field data-[state=on]:text-on-field min-h-11 min-w-11 ' +
  'rounded-button inline-flex items-center gap-1 px-3 text-base font-medium ' +
  'data-[state=on]:font-semibold disabled:opacity-60';
const MENU_ITEM =
  'text-ink data-[highlighted]:bg-sunk rounded-button flex min-h-11 cursor-default items-center ' +
  'gap-2 px-3 outline-none select-none';

export interface NoteHeaderProps {
  /** Adres listy (z zachowanym `?q`/`?status`). */
  backTo: string;
  title: string;
  status: NoteStatus;
  /** `null` = bez stanu zapisu (czytelnik, wczytywanie). */
  saveState: SaveState | null;
  readOnly: boolean;
  onTitle: (v: string) => void;
  onStatus: (s: NoteStatus) => void;
  /** Enter w tytule → fokus do treści. */
  onTitleEnter: () => void;
  /** `undefined` = brak „Usuń notatkę” w menu. */
  onDelete?: () => void;
  /** Pozycje menu „⋯”; `undefined` = pozycji nie ma (np. notatka jeszcze się wczytuje). */
  onExportMarkdown?: () => void;
  onExportHtml?: () => void;
  onPrint?: () => void;
}

/** Nagłówek edytora (Ruling 18, 19): wstecz, tytuł, status, stan zapisu, menu „⋯”. */
export function NoteHeader(p: NoteHeaderProps) {
  const { t } = useTranslation();
  const ref = useRef<HTMLTextAreaElement>(null);

  // autowysokość tytułu (zawijanie zamiast przewijania)
  useLayoutEffect(() => {
    const el = ref.current;
    if (el === null) return;
    el.style.height = 'auto';
    el.style.height = `${String(el.scrollHeight)}px`;
  }, [p.title]);

  const hasMenu =
    p.onDelete !== undefined ||
    p.onExportMarkdown !== undefined ||
    p.onExportHtml !== undefined ||
    p.onPrint !== undefined;

  const saveLabel =
    p.saveState === null
      ? ''
      : p.saveState === 'saved'
        ? t('notes.editor.saveState.saved')
        : p.saveState === 'error'
          ? t('notes.editor.saveState.error')
          : t('notes.editor.saveState.saving');

  return (
    <header className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <Link to={p.backTo} aria-label={t('notes.editor.backToList')} className={ICON_BUTTON}>
          <ArrowLeft aria-hidden size={22} />
        </Link>
        <p
          role="status"
          className={
            p.saveState === 'error'
              ? 'text-ink min-w-0 flex-1 text-right text-sm font-medium'
              : 'text-muted min-w-0 flex-1 text-right text-sm'
          }
        >
          {saveLabel}
        </p>
        {hasMenu && (
          <DropdownMenu.Root modal={false}>
            <DropdownMenu.Trigger aria-label={t('notes.editor.more')} className={ICON_BUTTON}>
              <MoreHorizontal aria-hidden size={22} />
            </DropdownMenu.Trigger>
            <DropdownMenu.Portal>
              <DropdownMenu.Content
                align="end"
                sideOffset={4}
                className="bg-surface border-hairline rounded-field z-50 min-w-52 border p-1 shadow-lg"
              >
                {p.onExportMarkdown !== undefined && (
                  <DropdownMenu.Item className={MENU_ITEM} onSelect={p.onExportMarkdown}>
                    <FileText aria-hidden size={18} />
                    {t('notes.export.markdown')}
                  </DropdownMenu.Item>
                )}
                {p.onExportHtml !== undefined && (
                  <DropdownMenu.Item className={MENU_ITEM} onSelect={p.onExportHtml}>
                    <FileCode aria-hidden size={18} />
                    {t('notes.export.html')}
                  </DropdownMenu.Item>
                )}
                {p.onPrint !== undefined && (
                  <DropdownMenu.Item className={MENU_ITEM} onSelect={p.onPrint}>
                    <Printer aria-hidden size={18} />
                    {t('notes.export.print')}
                  </DropdownMenu.Item>
                )}
                {p.onDelete !== undefined && (
                  <DropdownMenu.Item className={MENU_ITEM} onSelect={p.onDelete}>
                    <Trash2 aria-hidden size={18} />
                    {t('notes.editor.delete')}
                  </DropdownMenu.Item>
                )}
              </DropdownMenu.Content>
            </DropdownMenu.Portal>
          </DropdownMenu.Root>
        )}
      </div>
      <textarea
        ref={ref}
        rows={1}
        value={p.title}
        readOnly={p.readOnly}
        maxLength={MAX_TITLE_CHARS}
        aria-label={t('notes.editor.titleLabel')}
        placeholder={t('notes.untitled')}
        onChange={(e) => {
          p.onTitle(e.target.value.replace(/[\r\n]+/g, ' '));
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
            e.preventDefault();
            p.onTitleEnter();
          }
        }}
        className="font-display text-h1 text-ink placeholder:text-muted w-full min-w-0 resize-none overflow-hidden bg-transparent break-words outline-none"
      />
      <ToggleGroup
        type="single"
        value={p.status}
        disabled={p.readOnly}
        onValueChange={(v) => {
          // Radix daje '' przy ponownym kliknięciu aktywnego — status zostaje
          for (const s of STATUSES) if (s.value === v) p.onStatus(s.value);
        }}
        aria-label={t('notes.editor.statusLabel')}
        className="bg-sunk w-fit max-w-full flex-wrap gap-1 rounded-[14px_14px_14px_6px] p-1"
      >
        {STATUSES.map(({ value, Icon }) => (
          <ToggleGroupItem key={value} value={value} className={STATUS_ITEM}>
            <Icon aria-hidden size={18} />
            {t(`notes.status.${value}`)}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </header>
  );
}

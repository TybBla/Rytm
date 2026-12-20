import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { toast } from 'sonner';
import type { NoteRole } from './noteSession';

const BUTTON =
  'bg-field text-on-field rounded-button inline-flex min-h-11 items-center px-4 font-medium ' +
  'disabled:opacity-60';

/**
 * Pasek nad treścią, gdy karta nie edytuje (Ruling 12, 14): czytelnik („Edytuj tutaj”),
 * notatka usunięta („Przywróć”), brak notatki (link do listy), błąd wczytania („Spróbuj
 * ponownie”). Właściciel/wczytywanie → nic.
 */
export function ReadOnlyBar({
  role,
  canTakeOver,
  listHref,
  onTakeOver,
  onRestore,
  onRetry,
}: {
  role: NoteRole;
  canTakeOver: boolean;
  listHref: string;
  onTakeOver: () => Promise<void>;
  onRestore: () => Promise<void>;
  onRetry?: () => void;
}) {
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);
  if (role === 'owner' || role === 'loading') return null;

  const run = (fn: () => Promise<void>) => () => {
    setBusy(true);
    void fn()
      .catch(() => {
        toast.error(t('notes.editor.actionError'));
      })
      .finally(() => {
        setBusy(false);
      });
  };

  const text =
    role === 'reader'
      ? t('notes.editor.readerBar')
      : role === 'deleted'
        ? t('notes.editor.deletedBar')
        : role === 'error'
          ? t('notes.editor.loadError')
          : t('notes.editor.missingBar');

  return (
    <div
      role="region"
      aria-label={text}
      className="bg-sunk rounded-field flex flex-wrap items-center justify-between gap-3 px-4 py-3"
    >
      <p className="text-ink min-w-0 break-words">{text}</p>
      {role === 'reader' && canTakeOver && (
        <button type="button" disabled={busy} onClick={run(onTakeOver)} className={BUTTON}>
          {t('notes.editor.takeOver')}
        </button>
      )}
      {role === 'deleted' && (
        <button type="button" disabled={busy} onClick={run(onRestore)} className={BUTTON}>
          {t('notes.editor.restore')}
        </button>
      )}
      {role === 'error' && onRetry !== undefined && (
        <button type="button" onClick={onRetry} className={BUTTON}>
          {t('notes.editor.retry')}
        </button>
      )}
      {role === 'missing' && (
        <Link to={listHref} className={BUTTON}>
          {t('notes.editor.toList')}
        </Link>
      )}
    </div>
  );
}

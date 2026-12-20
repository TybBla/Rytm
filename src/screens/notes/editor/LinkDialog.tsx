import { useEffect, useId, useRef, useState, type SyntheticEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { isAllowedHref } from '@/domain/noteDoc';

/** Uzupełnia brakujący schemat: „example.com” → `https://example.com`, e-mail → `mailto:`. */
export function normalizeHref(raw: string): string {
  const v = raw.trim();
  if (v === '' || /^[a-z][a-z0-9+.-]*:/i.test(v)) return v;
  return v.includes('@') && !v.includes('/') ? `mailto:${v}` : `https://${v}`;
}

export interface LinkDialogProps {
  initialHref: string;
  onApply: (href: string) => void;
  onRemove: () => void;
  onClose: () => void;
}

/**
 * Wiersz edycji linku www (bez okna modalnego — mieści się w pasku): pole adresu z walidacją
 * `LINK_PROTOCOLS` (http, https, mailto), „Zastosuj”, „Usuń link” (gdy edytujemy istniejący),
 * „Anuluj”; Esc zamyka. Fokus trafia do pola przy otwarciu.
 */
export function LinkDialog({ initialHref, onApply, onRemove, onClose }: LinkDialogProps) {
  const { t } = useTranslation();
  const [value, setValue] = useState(initialHref);
  const [invalid, setInvalid] = useState(false);
  const input = useRef<HTMLInputElement | null>(null);
  const errId = useId();
  useEffect(() => {
    input.current?.focus();
    input.current?.select();
  }, []);

  const submit = (e: SyntheticEvent): void => {
    e.preventDefault();
    const href = normalizeHref(value);
    if (href === '' || !isAllowedHref(href)) {
      setInvalid(true);
      return;
    }
    onApply(href);
  };
  const btn =
    'inline-flex min-h-11 items-center justify-center rounded-[10px] px-3 text-sm font-semibold hover:bg-sunk focus-visible:outline-2 focus-visible:outline-field-deep';
  return (
    <form
      role="group"
      aria-label={t('notes.link.dialogTitle')}
      className="flex flex-col gap-1 p-1"
      onSubmit={submit}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          onClose();
        }
      }}
    >
      <input
        ref={input}
        type="text"
        inputMode="url"
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        aria-label={t('notes.link.urlLabel')}
        aria-invalid={invalid}
        aria-describedby={invalid ? errId : undefined}
        value={value}
        placeholder="https://"
        className="min-h-11 w-full min-w-0 rounded-[10px] border border-control bg-surface px-3 text-base text-ink"
        onChange={(e) => {
          setValue(e.target.value);
          setInvalid(false);
        }}
      />
      {invalid && (
        <p id={errId} role="alert" className="px-1 text-sm text-clay-text">
          {t('notes.link.invalid')}
        </p>
      )}
      <div className="flex flex-wrap gap-1">
        <button type="submit" className={`${btn} bg-field text-on-field hover:bg-field`}>
          {t('notes.link.apply')}
        </button>
        {initialHref !== '' && (
          <button type="button" className={btn} onClick={onRemove}>
            {t('notes.link.remove')}
          </button>
        )}
        <button type="button" className={btn} onClick={onClose}>
          {t('notes.link.cancel')}
        </button>
      </div>
    </form>
  );
}

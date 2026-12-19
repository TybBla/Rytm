import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';

/**
 * Stan „w toku” przycisków sesji (wzór z `FocusSetup`): jedna komenda naraz (blokada w `ref`,
 * więc podwójne kliknięcie nie wyśle dwóch komend), `pending` = nazwa trwającej akcji do
 * `disabled`/`aria-busy`, błąd → łagodny toast.
 */
export function useBusyAction(): {
  pending: string | null;
  run: (name: string, fn: () => Promise<void>) => void;
} {
  const { t } = useTranslation();
  const busy = useRef(false);
  const mounted = useRef(true);
  const [pending, setPending] = useState<string | null>(null);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const run = (name: string, fn: () => Promise<void>): void => {
    if (busy.current) return;
    busy.current = true;
    setPending(name);
    void (async () => {
      try {
        await fn();
      } catch {
        toast.error(t('focus.session.actionError'));
      } finally {
        busy.current = false;
        if (mounted.current) setPending(null);
      }
    })();
  };

  return { pending, run };
}

import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

const DELAY_MS = 300;

/** Fallback `Suspense`: tekst pojawia się po 300 ms, więc szybkie ładowanie nie miga. */
export function RouteLoading() {
  const { t } = useTranslation();
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const id = window.setTimeout(() => {
      setVisible(true);
    }, DELAY_MS);
    return () => {
      window.clearTimeout(id);
    };
  }, []);
  return (
    <p role="status" className="text-muted py-8">
      {visible ? t('common.loading') : null}
    </p>
  );
}

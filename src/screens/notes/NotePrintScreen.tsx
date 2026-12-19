import { useTranslation } from 'react-i18next';

/** Zaślepka — widok druku w Task 9. */
export function NotePrintScreen() {
  const { t } = useTranslation();
  return (
    <section>
      <p role="status" className="text-muted">
        {t('notes.loading')}
      </p>
    </section>
  );
}

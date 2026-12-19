import { useTranslation } from 'react-i18next';

/** Zaślepka — pełny edytor w Task 7. */
export function NoteEditorScreen() {
  const { t } = useTranslation();
  return (
    <section>
      <h1 className="font-display text-h1 text-ink">{t('notes.title')}</h1>
      <p role="status" className="text-muted">
        {t('notes.loading')}
      </p>
    </section>
  );
}

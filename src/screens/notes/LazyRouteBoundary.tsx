import { Component, type ErrorInfo, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

function LoadFailed() {
  const { t } = useTranslation();
  return (
    <section role="alert" className="flex flex-col items-start gap-3 py-8">
      <p className="text-ink">{t('notes.loadFailed')}</p>
      <button
        type="button"
        onClick={() => {
          window.location.reload();
        }}
        className="bg-field text-on-field rounded-button inline-flex min-h-11 items-center px-5 font-medium"
      >
        {t('notes.retry')}
      </button>
    </section>
  );
}

/**
 * Błąd ładowania leniwego chunka (offline, odrzucony `import()`) łapany wewnątrz układu —
 * nawigacja i FocusRuntime (trwająca sesja Fokusu) zostają; `errorElement` układu by je odmontował.
 * `React.lazy` pamięta odrzucenie, więc ponowienie = przeładowanie strony.
 */
export class LazyRouteBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }

  override componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('Nie udało się wczytać widoku', error, info.componentStack);
  }

  override render(): ReactNode {
    return this.state.failed ? <LoadFailed /> : this.props.children;
  }
}

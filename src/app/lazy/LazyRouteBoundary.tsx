import { Component, type ErrorInfo, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { ROUTES } from '@/app/routes';

function LoadFailed() {
  const { t } = useTranslation();
  return (
    <section role="alert" className="flex flex-col items-start gap-3 py-8">
      <p className="text-ink">{t('common.loadFailed')}</p>
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={() => {
            window.location.reload();
          }}
          className="bg-field text-on-field rounded-button inline-flex min-h-11 items-center px-5 font-medium"
        >
          {t('common.retry')}
        </button>
        {/* Wyjście bez sieci: przeładowanie offline bez SW też zawiedzie, a na pełnym ekranie
          sesji Fokus nie ma nawigacji — przejście w aplikacji odmontowuje leniwą trasę. */}
        <Link
          to={ROUTES.today}
          className="text-ink rounded-button inline-flex min-h-11 items-center px-3 font-medium underline decoration-1 underline-offset-4"
        >
          {t('common.backToToday')}
        </Link>
      </div>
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

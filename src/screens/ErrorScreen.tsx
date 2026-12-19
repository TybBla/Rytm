import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useRouteError } from 'react-router';
import { Button } from '@/components/ui/button';
import { ROUTES } from '@/app/routes';

export type ErrorScreenProps =
  { kind: 'storage'; onRetry: () => void } | { kind: 'route' } | { kind: 'outdated' };

export function ErrorScreen(props: ErrorScreenProps) {
  if (props.kind === 'route') return <RouteError />;
  if (props.kind === 'outdated') return <OutdatedError />;
  return <StorageError onRetry={props.onRetry} />;
}

function StorageError({ onRetry }: { onRetry: () => void }) {
  const { t } = useTranslation();
  return (
    <main className="bg-paper text-ink flex min-h-dvh flex-col items-center justify-center gap-4 p-6 text-center">
      <h1 className="font-display text-h1">{t('errors.storageTitle')}</h1>
      <p className="max-w-prose">{t('errors.storageBody')}</p>
      <Button onClick={onRetry}>{t('errors.retry')}</Button>
    </main>
  );
}

function OutdatedError() {
  const { t } = useTranslation();
  return (
    <main className="bg-paper text-ink flex min-h-dvh flex-col items-center justify-center gap-4 p-6 text-center">
      <h1 className="font-display text-h1">{t('errors.dbOutdatedTitle')}</h1>
      <p className="max-w-prose">{t('errors.dbOutdatedBody')}</p>
      <Button
        onClick={() => {
          window.location.reload();
        }}
      >
        {t('errors.reload')}
      </Button>
    </main>
  );
}

function RouteError() {
  const { t } = useTranslation();
  const error = useRouteError();
  useEffect(() => {
    // Tylko do konsoli – użytkownik nie widzi surowego błędu.
    console.error(error);
  }, [error]);
  return (
    <main className="bg-paper text-ink relative z-[1] flex min-h-dvh flex-col items-center justify-center gap-4 p-6 text-center">
      <h1 className="font-display text-h1">{t('errors.routeTitle')}</h1>
      <p className="max-w-prose">{t('errors.routeBody')}</p>
      <Link
        to={ROUTES.today}
        className="bg-field text-on-field rounded-button inline-flex min-h-11 items-center px-5 font-medium"
      >
        {t('errors.goHome')}
      </Link>
    </main>
  );
}

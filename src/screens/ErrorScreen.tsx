import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';

export type ErrorScreenProps = { kind: 'storage'; onRetry: () => void };

export function ErrorScreen(props: ErrorScreenProps) {
  const { t } = useTranslation();
  return (
    <main className="bg-paper text-ink flex min-h-dvh flex-col items-center justify-center gap-4 p-6 text-center">
      <h1 className="font-display text-h1">{t('errors.storageTitle')}</h1>
      <p className="max-w-prose">{t('errors.storageBody')}</p>
      <Button onClick={props.onRetry}>{t('errors.retry')}</Button>
    </main>
  );
}

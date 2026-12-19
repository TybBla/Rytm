import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { toast } from 'sonner';
import { useActiveSession } from '@/app/hooks';

const UPDATE_TOAST_ID = 'pwa-update';

/** Monit nowej wersji (nie przerywa sesji fokusu) i jednorazowa informacja o gotowości offline. */
export function UpdatePrompt() {
  const { t } = useTranslation();
  const session = useActiveSession();
  const {
    needRefresh: [needRefresh],
    offlineReady: [offlineReady, setOfflineReady],
    updateServiceWorker,
  } = useRegisterSW();

  // undefined = sesja jeszcze się wczytuje → nie pokazuj monitu
  const canPrompt = needRefresh && session === null;

  useEffect(() => {
    if (!canPrompt) {
      toast.dismiss(UPDATE_TOAST_ID);
      return;
    }
    toast(t('pwa.updateTitle'), {
      id: UPDATE_TOAST_ID,
      duration: Infinity,
      action: {
        label: t('pwa.updateAction'),
        onClick: () => {
          void updateServiceWorker(true);
        },
      },
    });
    return () => {
      toast.dismiss(UPDATE_TOAST_ID);
    };
  }, [canPrompt, t, updateServiceWorker]);

  useEffect(() => {
    if (!offlineReady) return;
    toast(t('pwa.offlineReady'));
    setOfflineReady(false);
  }, [offlineReady, setOfflineReady, t]);

  return null;
}

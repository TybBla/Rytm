import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { browserNotifyEnv, type NotifyEnv } from '@/app/focus/notify';
import { useDb, useRepos } from '@/app/hooks';
import { Button } from '@/components/ui/button';
import type { Settings } from '@/data/schemas';
import { Section } from './Section';
import { Stepper } from './Stepper';
import { SwitchRow } from './SwitchRow';

export function FocusSection({
  settings,
  notifyEnv = browserNotifyEnv,
}: {
  settings: Settings;
  notifyEnv?: NotifyEnv;
}) {
  const { t } = useTranslation();
  const [permission, setPermission] = useState(() => notifyEnv.permission());
  const labelId = useId();
  // zgoda mogła się zmienić w ustawieniach przeglądarki, gdy karta była w tle
  useEffect(() => {
    const refresh = (): void => {
      setPermission(notifyEnv.permission());
    };
    document.addEventListener('visibilitychange', refresh);
    window.addEventListener('focus', refresh);
    return () => {
      document.removeEventListener('visibilitychange', refresh);
      window.removeEventListener('focus', refresh);
    };
  }, [notifyEnv]);
  const repos = useRepos();
  const db = useDb();
  const failed = (): void => {
    toast.error(t('settings.saveError'));
  };
  const save = (changes: Parameters<typeof repos.settings.update>[0]): void => {
    repos.settings.update(changes, Date.now()).catch(failed);
  };
  /** Odczyt, przycięcie i zapis w jednej transakcji — szybkie kliknięcia nie gubią kroków. */
  const step = (
    key: 'sessionMin' | 'breakMin' | 'graceSeconds',
    lo: number,
    hi: number,
    by: number,
    dir: 1 | -1,
  ): void => {
    db.transaction('rw', db.settings, db.outbox, async () => {
      const cur = await repos.settings.get();
      if (cur === undefined) return;
      const next = Math.min(hi, Math.max(lo, cur[key] + dir * by));
      if (next !== cur[key]) await repos.settings.update({ [key]: next }, Date.now());
    }).catch(failed);
  };
  const plant = useLiveQuery(() => repos.plant.get(), [repos]);
  const min = (v: number): string => t('settings.focus.unitMin', { count: v });
  const sec = (v: number): string => t('settings.focus.unitSec', { count: v });
  return (
    <Section id="settings-focus" title={t('settings.focus.title')}>
      <Stepper
        label={t('settings.focus.sessionMin')}
        value={settings.sessionMin}
        min={5}
        max={180}
        format={min}
        onStep={(dir) => {
          step('sessionMin', 5, 180, 5, dir);
        }}
      />
      <Stepper
        label={t('settings.focus.breakMin')}
        value={settings.breakMin}
        min={1}
        max={60}
        format={min}
        onStep={(dir) => {
          step('breakMin', 1, 60, 1, dir);
        }}
      />
      <Stepper
        label={t('settings.focus.graceSeconds')}
        value={settings.graceSeconds}
        min={0}
        max={60}
        format={sec}
        onStep={(dir) => {
          step('graceSeconds', 0, 60, 5, dir);
        }}
      />
      <SwitchRow
        label={t('settings.focus.sound')}
        checked={settings.soundOn}
        onCheckedChange={(soundOn) => {
          save({ soundOn });
        }}
      />
      <SwitchRow
        label={t('settings.focus.strict')}
        hint={t('settings.focus.strictHint')}
        checked={plant?.strictMode ?? false}
        onCheckedChange={(on) => {
          repos.plant.setStrictMode(on, Date.now()).catch(failed);
        }}
      />
      <div className="flex flex-col gap-1 py-1">
        <div className="flex min-h-11 items-center justify-between gap-3">
          <span id={labelId} className="text-base text-ink">
            {t('settings.focus.notify')}
          </span>
          {permission === 'granted' && (
            <span className="text-sm text-muted">{t('settings.focus.notifyOn')}</span>
          )}
          {permission === 'default' && (
            <Button
              type="button"
              variant="outline"
              aria-describedby={labelId}
              className="min-h-11 min-w-11"
              onClick={() => {
                // gest użytkownika: prośba o zgodę wyłącznie tutaj
                void notifyEnv.request().then(setPermission);
              }}
            >
              {t('settings.focus.notifyEnable')}
            </Button>
          )}
        </div>
        {permission === 'denied' && (
          <p className="text-sm text-muted">{t('settings.focus.notifyDenied')}</p>
        )}
        {permission === 'unsupported' && (
          <p className="text-sm text-muted">
            {notifyEnv.iosTab()
              ? t('settings.focus.notifyIos')
              : t('settings.focus.notifyUnsupported')}
          </p>
        )}
        <p className="text-sm text-muted">{t('settings.focus.notifyLimit')}</p>
      </div>
    </Section>
  );
}

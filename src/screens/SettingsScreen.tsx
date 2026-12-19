import { useTranslation } from 'react-i18next';
import { browserNotifyEnv, type NotifyEnv } from '@/app/focus/notify';
import { useSettings } from '@/app/hooks';
import { AppearanceSection } from './settings/AppearanceSection';
import { DataSection } from './settings/DataSection';
import { FocusSection } from './settings/FocusSection';
import { Section } from './settings/Section';

export function SettingsScreen({ notifyEnv = browserNotifyEnv }: { notifyEnv?: NotifyEnv }) {
  const { t } = useTranslation();
  const settings = useSettings();
  return (
    <div className="mx-auto flex max-w-prose flex-col gap-4">
      <h1 className="font-display text-h1 text-ink">{t('settings.title')}</h1>
      {settings !== undefined && (
        <>
          <AppearanceSection settings={settings} />
          <FocusSection settings={settings} notifyEnv={notifyEnv} />
          <DataSection settings={settings} />
        </>
      )}
      <Section id="settings-about" title={t('settings.about.title')}>
        <p className="text-base text-ink">
          {t('settings.about.version', { version: __APP_VERSION__ })}
        </p>
        <p className="text-sm text-muted">{t('settings.about.privacy')}</p>
      </Section>
    </div>
  );
}

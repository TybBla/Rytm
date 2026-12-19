import { useTranslation } from 'react-i18next';
import { useRepos } from '@/app/hooks';
import type { Settings } from '@/data/schemas';
import { Section } from './Section';
import { Stepper } from './Stepper';
import { SwitchRow } from './SwitchRow';

export function FocusSection({ settings }: { settings: Settings }) {
  const { t } = useTranslation();
  const repos = useRepos();
  const save = (changes: Parameters<typeof repos.settings.update>[0]): void => {
    void repos.settings.update(changes, Date.now());
  };
  const min = (v: number): string => t('settings.focus.unitMin', { count: v });
  const sec = (v: number): string => t('settings.focus.unitSec', { count: v });
  return (
    <Section id="settings-focus" title={t('settings.focus.title')}>
      <Stepper
        label={t('settings.focus.sessionMin')}
        value={settings.sessionMin}
        min={5}
        max={180}
        step={5}
        format={min}
        onChange={(sessionMin) => {
          save({ sessionMin });
        }}
      />
      <Stepper
        label={t('settings.focus.breakMin')}
        value={settings.breakMin}
        min={1}
        max={60}
        step={1}
        format={min}
        onChange={(breakMin) => {
          save({ breakMin });
        }}
      />
      <Stepper
        label={t('settings.focus.graceSeconds')}
        value={settings.graceSeconds}
        min={0}
        max={60}
        step={5}
        format={sec}
        onChange={(graceSeconds) => {
          save({ graceSeconds });
        }}
      />
      <SwitchRow
        label={t('settings.focus.sound')}
        checked={settings.soundOn}
        onCheckedChange={(soundOn) => {
          save({ soundOn });
        }}
      />
    </Section>
  );
}

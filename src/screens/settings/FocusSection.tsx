import { useTranslation } from 'react-i18next';
import { useDb, useRepos } from '@/app/hooks';
import type { Settings } from '@/data/schemas';
import { Section } from './Section';
import { Stepper } from './Stepper';
import { SwitchRow } from './SwitchRow';

export function FocusSection({ settings }: { settings: Settings }) {
  const { t } = useTranslation();
  const repos = useRepos();
  const db = useDb();
  const save = (changes: Parameters<typeof repos.settings.update>[0]): void => {
    void repos.settings.update(changes, Date.now());
  };
  /** Odczyt, przycięcie i zapis w jednej transakcji — szybkie kliknięcia nie gubią kroków. */
  const step = (
    key: 'sessionMin' | 'breakMin' | 'graceSeconds',
    lo: number,
    hi: number,
    by: number,
    dir: 1 | -1,
  ): void => {
    void db.transaction('rw', db.settings, db.outbox, async () => {
      const cur = await repos.settings.get();
      if (cur === undefined) return;
      const next = Math.min(hi, Math.max(lo, cur[key] + dir * by));
      if (next !== cur[key]) await repos.settings.update({ [key]: next }, Date.now());
    });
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
    </Section>
  );
}

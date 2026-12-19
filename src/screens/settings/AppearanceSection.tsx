import { useTranslation } from 'react-i18next';
import { useRepos } from '@/app/hooks';
import {
  LIST_VIEWS,
  TEXT_SCALES,
  type ListView,
  type Settings,
  type TextScale,
} from '@/data/schemas';
import { RadioField, previewStyle } from './RadioField';
import { Section } from './Section';
import { SwitchRow } from './SwitchRow';

type Language = Settings['language'];

const SCALE_FACTOR: Record<TextScale, number> = { normal: 1, large: 1.125, xlarge: 1.25 };

export function AppearanceSection({ settings }: { settings: Settings }) {
  const { t } = useTranslation();
  const repos = useRepos();
  const save = (changes: Parameters<typeof repos.settings.update>[0]): void => {
    void repos.settings.update(changes, Date.now());
  };
  const listLabel: Record<ListView, string> = {
    blocks: t('settings.appearance.listViewBlocks'),
    timeline: t('settings.appearance.listViewTimeline'),
  };
  const scaleLabel: Record<TextScale, string> = {
    normal: t('settings.appearance.textScaleNormal'),
    large: t('settings.appearance.textScaleLarge'),
    xlarge: t('settings.appearance.textScaleXlarge'),
  };
  return (
    <Section id="settings-appearance" title={t('settings.appearance.title')}>
      <RadioField<Language>
        legend={t('settings.appearance.language')}
        value={settings.language}
        options={[
          { value: 'pl', label: t('settings.appearance.languagePl') },
          { value: 'en', label: t('settings.appearance.languageEn') },
          { value: 'system', label: t('settings.appearance.languageSystem') },
        ]}
        onChange={(language) => {
          save({ language });
        }}
      />
      <RadioField<ListView>
        legend={t('settings.appearance.listView')}
        value={settings.listView}
        options={LIST_VIEWS.map((v) => ({ value: v, label: listLabel[v] }))}
        onChange={(listView) => {
          save({ listView });
        }}
      />
      <RadioField<TextScale>
        legend={t('settings.appearance.textScale')}
        value={settings.textScale}
        options={TEXT_SCALES.map((s) => ({
          value: s,
          label: scaleLabel[s],
          preview: (
            <span aria-hidden className="text-muted" style={previewStyle(SCALE_FACTOR[s])}>
              {t('settings.appearance.textPreview')}
            </span>
          ),
        }))}
        onChange={(textScale) => {
          save({ textScale });
        }}
      />
      <SwitchRow
        label={t('settings.appearance.calm')}
        hint={t('settings.appearance.calmHint')}
        checked={settings.calmView}
        onCheckedChange={(calmView) => {
          save({ calmView });
        }}
      />
    </Section>
  );
}

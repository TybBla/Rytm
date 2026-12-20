import { useTranslation } from 'react-i18next';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { formatDayHeader, pluralKey } from '@/app/format';
import type { DayKey } from '@/domain/day';
import type { Lang } from '@/i18n';
import { PlantRing, type PlantStage } from './PlantRing';

export type TodayMode = 'dzis' | 'tydzien';

export interface TodayHeaderProps {
  mode: TodayMode;
  onModeChange: (m: TodayMode) => void;
  day: DayKey;
  stage: PlantStage;
  neglected?: boolean;
  streakDays: number;
}

const SEGMENT =
  'flex min-h-11 items-center px-[3px] outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 ' +
  'data-[state=on]:[&>span]:bg-field data-[state=on]:[&>span]:text-on-field ' +
  'data-[state=on]:[&>span]:font-semibold';

/** Nagłówek Dziś, wariant 1: pigułka Dziś|Tydzień po lewej, roślina z pierścieniem po prawej. */
export function TodayHeader({
  mode,
  onModeChange,
  day,
  stage,
  neglected = false,
  streakDays,
}: TodayHeaderProps) {
  const { t, i18n } = useTranslation();
  const lang: Lang = i18n.language === 'en' ? 'en' : 'pl';
  const stageText = t('today.stage', { n: stage });
  const streakText =
    streakDays > 0
      ? t(`today.streak.${pluralKey(lang, streakDays)}`, { n: streakDays })
      : t('today.streakZero');

  return (
    <header className="px-1">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <ToggleGroup
          type="single"
          value={mode}
          onValueChange={(v) => {
            if (v === 'dzis' || v === 'tydzien') onModeChange(v);
          }}
          aria-label={t('today.modeLabel')}
          className="bg-sunk h-11 rounded-[14px_14px_14px_6px]"
        >
          <ToggleGroupItem value="dzis" className={SEGMENT}>
            <Segment>{t('today.modeToday')}</Segment>
          </ToggleGroupItem>
          <ToggleGroupItem value="tydzien" className={SEGMENT}>
            <Segment>{t('today.modeWeek')}</Segment>
          </ToggleGroupItem>
        </ToggleGroup>
        <div
          role="img"
          aria-label={[
            t('today.growthLabel', { n: stage }),
            ...(neglected ? [t('today.neglectedLabel')] : []),
            streakText,
          ].join(', ')}
          className="ml-auto flex min-w-0 items-center gap-2"
        >
          <PlantRing stage={stage} size="header" neglected={neglected} />
          <div className="text-xs flex flex-col">
            <span className="font-semibold whitespace-nowrap">{stageText}</span>
            <span className="text-muted whitespace-nowrap">{streakText}</span>
          </div>
        </div>
      </div>
      <h1
        tabIndex={-1}
        data-focus-fallback
        className="font-display text-h1 text-ink mt-1 outline-none"
      >
        {formatDayHeader(day, lang)}
      </h1>
    </header>
  );
}

function Segment({ children }: { children: string }) {
  return (
    <span className="text-muted flex h-[34px] min-w-[64px] items-center justify-center rounded-[12px_12px_12px_5px] px-2 text-base font-medium">
      {children}
    </span>
  );
}

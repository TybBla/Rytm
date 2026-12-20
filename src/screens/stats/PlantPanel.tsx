import { useTranslation } from 'react-i18next';
import { pluralKey } from '@/app/format';
import { PlantArt } from '@/components/PlantArt';
import type { PlantState } from '@/domain/plant';
import { isNeglected, plantProgress, STAGE_KEYS } from '@/domain/plant';
import { langOf } from './lang';

const NEW_PLANT: PlantState = { growthPoints: 0, health: 3, strictMode: false };

export interface PlantPanelProps {
  /** `undefined` (brak rekordu / ładowanie) → pierwszy etap bez kar. */
  plant: PlantState | undefined;
  streak: { length: number; repairUsedThisWeek: boolean };
}

/** Panel rośliny w Statystykach: rysunek, etap, postęp, seria, stan „Zaniedbana”. */
export function PlantPanel({ plant, streak }: PlantPanelProps) {
  const { t, i18n } = useTranslation();
  const lang = langOf(i18n.language);
  const state = plant ?? NEW_PLANT;
  const { stage, current, needed } = plantProgress(state);
  const neglected = isNeglected(state);
  const keys: readonly (typeof STAGE_KEYS)[number][] = STAGE_KEYS;
  const nextKey = keys[stage];
  const left = needed === null ? 0 : Math.max(1, needed - current);
  return (
    <div className="mt-3 flex items-center gap-5">
      <PlantArt
        stage={stage}
        neglected={neglected}
        variant="hero"
        className="h-auto w-24 flex-none"
      />
      <div className="min-w-0">
        <p className="font-display text-ink text-lg font-medium">
          {t(`plant.stage.${keys[stage - 1] ?? 'sprout'}`)} · {t('today.stage', { n: stage })}
        </p>
        <p className="text-ink mt-1">
          {nextKey === undefined
            ? t('plant.top')
            : t(`plant.progress.${pluralKey(lang, left)}`, {
                n: left,
                next: t(`plant.stage.${nextKey}`),
              })}
        </p>
        {neglected && <p className="text-muted mt-1">{t('plant.neglected')}</p>}
        <p className="text-muted mt-1">{t('plant.grows')}</p>
        <p className="text-ink mt-2">
          {streak.length > 0
            ? t(`today.streak.${pluralKey(lang, streak.length)}`, { n: streak.length })
            : t('today.streakZero')}
        </p>
        {streak.repairUsedThisWeek && <p className="text-muted">{t('plant.repairUsed')}</p>}
      </div>
    </div>
  );
}

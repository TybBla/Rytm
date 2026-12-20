import { useTranslation } from 'react-i18next';
import { formatRatioVerdict } from '@/app/format';
import type { Category } from '@/data/schemas';
import type { Lang } from '@/i18n';
import { MIN_SAMPLES } from '@/domain/realism';
import { realismTrend, type CoefficientRow } from '@/domain/stats';
import { categoryName } from '../today/categoryName';
import { RealismScale, type ScaleTone } from './RealismScale';

interface CoefficientListProps {
  rows: readonly CoefficientRow[];
  categories: readonly Category[];
  lang: Lang;
}

interface Item {
  key: string;
  name: string;
  tone: ScaleTone;
  row: CoefficientRow;
}

/**
 * Lista k per kategoria i globalnie. Wiersz kategorii, której już nie ma (usunięta), jest
 * pomijany: bez nazwy nie ma co pokazać, a jej zadania liczą się w wierszu „Wszystkie”.
 */
export function CoefficientList({ rows, categories, lang }: CoefficientListProps) {
  const { t } = useTranslation();
  const items = rows.flatMap((row): Item[] => {
    if (row.scope === 'global') {
      return [{ key: 'global', name: t('stats.realism.all'), tone: 'neutral', row }];
    }
    const category = categories.find((c) => c.id === row.categoryId);
    const name = categoryName(category, t);
    if (category === undefined || name === undefined) return [];
    const tone: ScaleTone = category.key === 'custom' ? 'neutral' : category.key;
    return [{ key: row.categoryId, name, tone, row }];
  });
  if (items.length === 0) return null;
  return (
    <div className="mt-2">
      <p className="text-muted text-sm">{t('stats.realism.planHeader')}</p>
      <ul aria-label={t('stats.realism.listLabel')} className="mt-1">
        {items.map(({ key, name, tone, row }) => (
          <li key={key} className="flex min-h-[46px] flex-wrap items-center gap-x-3 gap-y-1 py-1">
            {row.k === null ? (
              <span className="text-muted min-w-0 break-words tabular-nums">
                <strong className="text-ink font-semibold">{name}</strong>
                {' — '}
                {t('stats.realism.noData', { n: row.n, min: MIN_SAMPLES })}
              </span>
            ) : (
              <>
                <span className="text-ink min-w-0 grow basis-[14rem] break-words tabular-nums">
                  <strong className="font-semibold">
                    {name} {formatRatioVerdict(row.k, lang)}
                  </strong>
                  {' — '}
                  {t(`stats.realism.word.${realismTrend(row.k)}`)}
                </span>
                <RealismScale k={row.k} tone={tone} />
              </>
            )}
          </li>
        ))}
      </ul>
      <p className="text-muted text-sm mt-2">{t('stats.realism.scaleHint')}</p>
      <p className="text-muted text-sm mt-1">{t('stats.realism.note')}</p>
    </div>
  );
}

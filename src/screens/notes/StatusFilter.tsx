import { useTranslation } from 'react-i18next';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { STATUS_PARAM, type StatusParam } from '@/app/routes';
import type { NoteStatus } from '@/data/schemas';

const ALL = 'wszystkie';
const ORDER: readonly NoteStatus[] = ['seedling', 'shrub', 'tree'];

const ITEM =
  'text-muted data-[state=on]:bg-field data-[state=on]:text-on-field min-h-11 min-w-11 ' +
  'rounded-button px-3 text-base font-medium data-[state=on]:font-semibold';

/** Filtr statusu listy: Wszystkie / Nasiona / Krzewy / Drzewa; zawija się, nie przewija poziomo. */
export function StatusFilter({
  value,
  onChange,
}: {
  value: StatusParam | undefined;
  onChange: (v: StatusParam | undefined) => void;
}) {
  const { t } = useTranslation();
  return (
    <ToggleGroup
      type="single"
      value={value ?? ALL}
      onValueChange={(v) => {
        // Radix zwraca '' przy ponownym kliknięciu aktywnego — zostajemy na wybranym
        if (v === ALL) onChange(undefined);
        else for (const s of ORDER) if (STATUS_PARAM[s] === v) onChange(STATUS_PARAM[s]);
      }}
      aria-label={t('notes.filterLabel')}
      className="bg-sunk flex-wrap gap-1 rounded-[14px_14px_14px_6px] p-1"
    >
      <ToggleGroupItem value={ALL} className={ITEM}>
        {t('notes.filterAll')}
      </ToggleGroupItem>
      {ORDER.map((s) => (
        <ToggleGroupItem key={s} value={STATUS_PARAM[s]} className={ITEM}>
          {t(`notes.filter.${s}`)}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}

import { Plus } from 'lucide-react';
import { useTranslation } from 'react-i18next';

/** Przerywany kafelek „Dodaj zadanie” (Następne i Tydzień). */
export function AddTaskTile({ onAdd }: { onAdd: () => void }) {
  const { t } = useTranslation();
  return (
    <button
      type="button"
      onClick={onAdd}
      className="rounded-button mt-2 flex min-h-16 w-full items-center gap-3 border-2 border-dashed border-control px-4 font-semibold text-field-deep"
    >
      <span
        aria-hidden="true"
        className="flex size-8 items-center justify-center rounded-pill bg-field-tint"
      >
        <Plus className="size-5" />
      </span>
      {t('today.addTask')}
    </button>
  );
}

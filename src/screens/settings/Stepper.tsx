import { Minus, Plus } from 'lucide-react';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';

export interface StepperProps {
  label: string;
  value: number;
  min: number;
  max: number;
  /** Tekst wartości, np. „25 min”. */
  format: (value: number) => string;
  /** Kierunek kroku; wartość docelową wylicza wywołujący z najświeższego stanu. */
  onStep: (direction: 1 | -1) => void;
}

export function Stepper({ label, value, min, max, format, onStep }: StepperProps) {
  const { t } = useTranslation();
  const labelId = useId();
  return (
    <div className="flex min-h-11 items-center justify-between gap-3">
      <span id={labelId} className="text-base text-ink">
        {label}
      </span>
      <div className="flex items-center gap-1">
        <Button
          type="button"
          variant="outline"
          size="icon"
          aria-label={t('settings.focus.decrease', { label })}
          disabled={value <= min}
          onClick={() => {
            onStep(-1);
          }}
        >
          <Minus aria-hidden />
        </Button>
        <output
          aria-live="polite"
          aria-labelledby={labelId}
          className="text-base text-ink min-w-16 text-center font-medium tabular-nums"
        >
          {format(value)}
        </output>
        <Button
          type="button"
          variant="outline"
          size="icon"
          aria-label={t('settings.focus.increase', { label })}
          disabled={value >= max}
          onClick={() => {
            onStep(1);
          }}
        >
          <Plus aria-hidden />
        </Button>
      </div>
    </div>
  );
}

import { Minus, Plus } from 'lucide-react';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';

export interface StepperProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  /** Tekst wartości, np. „25 min”. */
  format: (value: number) => string;
  onChange: (value: number) => void;
}

const clamp = (v: number, min: number, max: number): number => Math.min(max, Math.max(min, v));

export function Stepper({ label, value, min, max, step, format, onChange }: StepperProps) {
  const { t } = useTranslation();
  const labelId = useId();
  const set = (next: number): void => {
    const clamped = clamp(next, min, max);
    if (clamped !== value) onChange(clamped);
  };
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
            set(value - step);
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
            set(value + step);
          }}
        >
          <Plus aria-hidden />
        </Button>
      </div>
    </div>
  );
}

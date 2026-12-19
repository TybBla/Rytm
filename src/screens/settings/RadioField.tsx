import type { CSSProperties, ReactNode } from 'react';
import { useId } from 'react';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';

export interface RadioOption<V extends string> {
  value: V;
  label: string;
  /** Podgląd pod etykietą (np. zdanie w danej skali). */
  preview?: ReactNode;
}

export interface RadioFieldProps<V extends string> {
  legend: string;
  value: V;
  options: readonly RadioOption<V>[];
  onChange: (value: V) => void;
}

export function RadioField<V extends string>({
  legend,
  value,
  options,
  onChange,
}: RadioFieldProps<V>) {
  const base = useId();
  const legendId = `${base}-legend`;
  return (
    <div className="flex flex-col gap-1 py-1">
      <div id={legendId} className="text-base text-ink font-medium">
        {legend}
      </div>
      <RadioGroup
        aria-labelledby={legendId}
        value={value}
        onValueChange={(v) => {
          const next = options.find((o) => o.value === v);
          if (next !== undefined) onChange(next.value);
        }}
        className="gap-0"
      >
        {options.map((o) => {
          const id = `${base}-${o.value}`;
          return (
            <Label
              key={o.value}
              htmlFor={id}
              className="flex min-h-11 cursor-pointer items-start gap-3 py-2.5"
            >
              <RadioGroupItem id={id} value={o.value} className="mt-0.5" />
              <span className="flex flex-col font-normal">
                <span className="text-base text-ink">{o.label}</span>
                {o.preview}
              </span>
            </Label>
          );
        })}
      </RadioGroup>
    </div>
  );
}

export const previewStyle = (factor: number): CSSProperties => ({
  fontSize: `calc(16px * ${String(factor)})`,
  lineHeight: 1.4,
});

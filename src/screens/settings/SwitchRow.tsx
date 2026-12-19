import { useId } from 'react';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';

export interface SwitchRowProps {
  label: string;
  hint?: string;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
}

/** Cały wiersz (≥ 44 px) jest klikalnym polem etykiety. */
export function SwitchRow({ label, hint, checked, onCheckedChange }: SwitchRowProps) {
  const id = useId();
  return (
    <Label
      htmlFor={id}
      className="flex min-h-11 cursor-pointer items-center justify-between gap-3 py-1"
    >
      <span className="flex flex-col">
        <span className="text-base text-ink">{label}</span>
        {hint !== undefined && <span className="text-sm text-muted font-normal">{hint}</span>}
      </span>
      <Switch id={id} checked={checked} onCheckedChange={onCheckedChange} />
    </Label>
  );
}

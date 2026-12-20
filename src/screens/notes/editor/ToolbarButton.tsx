import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

export interface ToolbarButtonProps {
  label: string;
  onClick: () => void;
  children: ReactNode;
  pressed?: boolean | undefined;
  disabled?: boolean | undefined;
  /** Przycisk otwierający panel (zamiast przełącznika). */
  expanded?: boolean | undefined;
  className?: string | undefined;
}

/**
 * Przycisk pasków edytora: 44×44 px, `aria-label`, `aria-pressed` dla przełączników.
 * `onMouseDown` z `preventDefault` — kliknięcie nie zabiera fokusu ani zaznaczenia edytorowi
 * (klawiatura ekranowa zostaje otwarta).
 */
export function ToolbarButton({
  label,
  onClick,
  children,
  pressed,
  disabled,
  expanded,
  className,
}: ToolbarButtonProps) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-pressed={pressed}
      aria-expanded={expanded}
      disabled={disabled}
      className={cn(
        'inline-flex size-11 shrink-0 items-center justify-center rounded-[10px] text-ink',
        'hover:bg-sunk focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-field-deep',
        'disabled:cursor-not-allowed disabled:text-control',
        'aria-pressed:bg-field-tint aria-pressed:text-field-deep aria-expanded:bg-field-tint',
        className,
      )}
      onMouseDown={(e) => {
        e.preventDefault();
      }}
      onClick={onClick}
    >
      {children}
    </button>
  );
}

import { Check } from 'lucide-react';
import { Checkbox as CheckboxPrimitive } from 'radix-ui';
import type { ComponentProps } from 'react';

import { cn } from '@/lib/utils';

/**
 * Okrągły checkbox z celem dotykowym 44 × 44 px (rysowany krąg 28 px w środku).
 * Zaznaczenie = wypełnienie + ikona (nie tylko kolor).
 */
function Checkbox({ className, ...props }: ComponentProps<typeof CheckboxPrimitive.Root>) {
  return (
    <CheckboxPrimitive.Root
      data-slot="checkbox"
      className={cn(
        'group inline-flex size-11 shrink-0 items-center justify-center outline-none disabled:cursor-not-allowed disabled:opacity-50',
        className,
      )}
      {...props}
    >
      <span
        aria-hidden="true"
        className="flex size-7 items-center justify-center rounded-pill border-2 border-control bg-surface transition-colors group-focus-visible:ring-[3px] group-focus-visible:ring-ring/50 group-data-[state=checked]:border-field group-data-[state=checked]:bg-field"
      >
        <CheckboxPrimitive.Indicator data-slot="checkbox-indicator">
          <Check className="size-4 text-on-field" strokeWidth={3} />
        </CheckboxPrimitive.Indicator>
      </span>
    </CheckboxPrimitive.Root>
  );
}

export { Checkbox };

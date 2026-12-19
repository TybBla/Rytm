import type { ComponentProps } from 'react';

import { cn } from '@/lib/utils';

function Input({ className, type, ...props }: ComponentProps<'input'>) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        'rounded-button min-h-11 w-full border border-control bg-surface px-3 text-base text-ink outline-none placeholder:text-muted focus-visible:ring-[3px] focus-visible:ring-ring/50 aria-invalid:border-clay-text disabled:opacity-50',
        className,
      )}
      {...props}
    />
  );
}

export { Input };

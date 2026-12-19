import type { ComponentProps, CSSProperties } from 'react';
import { Toaster as Sonner } from 'sonner';

type ToasterProps = ComponentProps<typeof Sonner>;

type ToasterStyle = CSSProperties & Record<`--${string}`, string>;

const toasterStyle: ToasterStyle = {
  '--normal-bg': 'var(--popover)',
  '--normal-text': 'var(--popover-foreground)',
  '--normal-border': 'var(--border)',
};

// Motyw jasny na stałe (ciemny motyw później); kolory z tokenów.
function Toaster(props: ToasterProps) {
  return (
    <Sonner
      theme="light"
      className="toaster group"
      style={toasterStyle}
      toastOptions={{
        classNames: {
          actionButton: 'min-h-11 px-4 text-sm rounded-button',
          cancelButton: 'min-h-11 px-4 text-sm rounded-button',
        },
      }}
      {...props}
    />
  );
}

export { Toaster };

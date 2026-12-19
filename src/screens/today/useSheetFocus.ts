import { useRef, type RefObject } from 'react';

export interface SheetFocus {
  titleRef: RefObject<HTMLInputElement | null>;
  onOpenAutoFocus: (e: Event) => void;
  onCloseAutoFocus: (e: Event) => void;
}

/**
 * Fokus arkusza: po otwarciu na polu tytułu, po zamknięciu z powrotem na elemencie otwierającym.
 * Bez `Dialog.Trigger` Radix nie wie, komu oddać fokus, więc zapamiętujemy go sami. Safari po kliknięciu
 * przycisku nie ustawia na nim fokusu (`activeElement === body`) — wtedy, i gdy otwierającego już nie ma,
 * fokus trafia na element `[data-focus-fallback]` (nagłówek dnia).
 */
export function useSheetFocus(): SheetFocus {
  const titleRef = useRef<HTMLInputElement>(null);
  const openerRef = useRef<HTMLElement | null>(null);
  return {
    titleRef,
    onOpenAutoFocus: (e) => {
      e.preventDefault();
      const a = document.activeElement;
      openerRef.current = a instanceof HTMLElement && a !== document.body ? a : null;
      titleRef.current?.focus();
    },
    onCloseAutoFocus: (e) => {
      e.preventDefault();
      const opener = openerRef.current;
      openerRef.current = null;
      if (opener?.isConnected === true) opener.focus();
      else document.querySelector<HTMLElement>('[data-focus-fallback]')?.focus();
    },
  };
}

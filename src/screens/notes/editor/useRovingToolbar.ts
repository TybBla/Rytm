import { useEffect, useRef, type KeyboardEvent, type RefObject } from 'react';

const SELECTOR = 'button:not([disabled])';

/**
 * Roving tabindex dla `role="toolbar"`: jedna pozycja w kolejności Tab, strzałki
 * lewo/prawo oraz Home/End przenoszą fokus. Działa na DOM (przyciski są w wielu komponentach)
 * i odświeża się po każdym renderze.
 */
export function useRovingToolbar(ref: RefObject<HTMLElement | null>): {
  onKeyDown: (e: KeyboardEvent<HTMLElement>) => void;
} {
  const active = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const root = ref.current;
    if (root === null) return;
    const buttons = [...root.querySelectorAll<HTMLElement>(SELECTOR)];
    const current =
      active.current !== null && buttons.includes(active.current) ? active.current : buttons[0];
    for (const b of buttons) b.tabIndex = b === current ? 0 : -1;
    const onFocusIn = (e: FocusEvent): void => {
      if (e.target instanceof HTMLElement && buttons.includes(e.target)) {
        active.current = e.target;
        for (const b of buttons) b.tabIndex = b === e.target ? 0 : -1;
      }
    };
    root.addEventListener('focusin', onFocusIn);
    return () => {
      root.removeEventListener('focusin', onFocusIn);
    };
  });

  return {
    onKeyDown: (e) => {
      const root = ref.current;
      if (root === null || !(e.target instanceof HTMLElement)) return;
      if (e.target.tagName === 'INPUT') return;
      const buttons = [...root.querySelectorAll<HTMLElement>(SELECTOR)];
      const i = buttons.indexOf(e.target);
      if (i < 0) return;
      let next: number;
      switch (e.key) {
        case 'ArrowRight':
          next = (i + 1) % buttons.length;
          break;
        case 'ArrowLeft':
          next = (i - 1 + buttons.length) % buttons.length;
          break;
        case 'Home':
          next = 0;
          break;
        case 'End':
          next = buttons.length - 1;
          break;
        default:
          return;
      }
      e.preventDefault();
      buttons[next]?.focus();
    },
  };
}

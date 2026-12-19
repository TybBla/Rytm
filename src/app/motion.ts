import { useSyncExternalStore } from 'react';

const REDUCE_QUERY = '(prefers-reduced-motion: reduce)';

function reduceQuery(): MediaQueryList | null {
  return 'matchMedia' in window ? window.matchMedia(REDUCE_QUERY) : null;
}

/** `html[data-calm=true]` („Spokojny widok”) albo systemowe `prefers-reduced-motion: reduce`. */
export function isMotionReduced(): boolean {
  if (document.documentElement.dataset['calm'] === 'true') return true;
  return reduceQuery()?.matches ?? false;
}

function subscribe(onChange: () => void): () => void {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-calm'] });
  const mq = reduceQuery();
  mq?.addEventListener('change', onChange);
  return () => {
    observer.disconnect();
    mq?.removeEventListener('change', onChange);
  };
}

/** Reaktywne `isMotionReduced()` (zmiana ustawienia albo preferencji systemu). */
export function useMotionReduced(): boolean {
  return useSyncExternalStore(subscribe, isMotionReduced, () => false);
}

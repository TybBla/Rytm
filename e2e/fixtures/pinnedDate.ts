/**
 * Skrypt dla `page.addInitScript`: przypina początkowy instant `Date` (UTC), a dalej `Date`
 * płynie z `performance.now()`. Nie rusza timerów ani `performance.now()` (jak w `nfr.spec.ts`).
 */
export function pinDateScript(utcMs: number): string {
  return `(() => {
  const base = ${String(utcMs)};
  const RealDate = Date;
  const p0 = performance.now();
  const now = () => Math.floor(base + (performance.now() - p0));
  class PinnedDate extends RealDate {
    constructor(...args) {
      if (args.length === 0) super(now());
      else super(...args);
    }
    static now() {
      return now();
    }
  }
  window.Date = PinnedDate;
})();`;
}

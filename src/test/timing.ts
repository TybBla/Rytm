/// <reference types="node" />
import { it } from 'vitest';

/**
 * `it` dla testów z progami czasu (tylko `performance.now()`; poprawność trafia do zwykłych `it`).
 * Pomijany, gdy `RYTM_SKIP_TIMING === '1'` — `vitest.config.ts` ustawia to przy `--coverage`
 * (instrumentacja spowalnia kod 2–5×), a CI uruchamia tylko `test:cov`. Progi czasu działają
 * więc w lokalnym `npm test`; wydajność w przeglądarce mierzy e2e (NFR1).
 */
export function itTiming(name: string, fn: () => Promise<void> | void, timeoutMs?: number): void {
  const run = process.env['RYTM_SKIP_TIMING'] === '1' ? it.skip : it;
  if (timeoutMs === undefined) run(name, fn);
  else run(name, fn, timeoutMs);
}

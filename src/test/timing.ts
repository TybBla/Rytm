/// <reference types="node" />
import { it } from 'vitest';

/**
 * `it` dla testów z asercjami czasu. Pomijany, gdy `RYTM_SKIP_TIMING === '1'`
 * (`test:cov`: instrumentacja spowalnia kod 2–5×). Czas mierzą też `npm test` i e2e.
 */
export function itTiming(name: string, fn: () => Promise<void> | void, timeoutMs?: number): void {
  const run = process.env['RYTM_SKIP_TIMING'] === '1' ? it.skip : it;
  if (timeoutMs === undefined) run(name, fn);
  else run(name, fn, timeoutMs);
}

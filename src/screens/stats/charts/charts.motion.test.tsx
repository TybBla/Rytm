import { render } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { addDays, type DayKey } from '@/domain/day';

const seen = vi.hoisted(() => ({
  bar: [] as Record<string, unknown>[],
  line: [] as Record<string, unknown>[],
  tip: [] as Record<string, unknown>[],
}));

vi.mock('recharts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('recharts')>();
  return {
    ...actual,
    Bar: (props: Record<string, unknown>): ReactNode => {
      seen.bar.push(props);
      return null;
    },
    Tooltip: (props: Record<string, unknown>): ReactNode => {
      seen.tip.push(props);
      return null;
    },
    Line: (props: Record<string, unknown>): ReactNode => {
      seen.line.push(props);
      return null;
    },
  };
});

import { AccuracyChart } from './AccuracyChart';
import { WeekBarChart } from './WeekBarChart';

const MONDAY = '2026-12-14' as DayKey; // cast: DayKey to marka typu, literał poprawny
const DAYS = Array.from({ length: 7 }, (_, i) => addDays(MONDAY, i));

function mockMatchMedia(reduce: boolean): void {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: reduce && query.includes('reduce'),
    media: query,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
}

function renderBoth(): void {
  render(
    <>
      <WeekBarChart
        days={DAYS}
        minutesByDay={[25, 0, 0, 0, 0, 0, 0]}
        highlightIndex={0}
        width={360}
        lang="pl"
      />
      <AccuracyChart
        points={[{ weekStart: MONDAY, medianRatio: 1.2, n: 3 }]}
        width={360}
        lang="pl"
      />
    </>,
  );
}

beforeEach(() => {
  seen.bar.length = 0;
  seen.line.length = 0;
  seen.tip.length = 0;
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe('ruch wykresów', () => {
  it('prefers-reduced-motion: bez animacji', () => {
    mockMatchMedia(true);
    renderBoth();
    expect(seen.bar.at(-1)?.['isAnimationActive']).toBe(false);
    expect(seen.line.at(-1)?.['isAnimationActive']).toBe(false);
    expect(seen.tip.length).toBe(2);
    for (const p of seen.tip) expect(p['isAnimationActive']).toBe(false);
  });

  it('domyślnie animacja 300 ms', () => {
    mockMatchMedia(false);
    renderBoth();
    for (const p of seen.tip) expect(p['isAnimationActive']).toBe(true);
    for (const p of [seen.bar.at(-1), seen.line.at(-1)]) {
      expect(p?.['isAnimationActive']).toBe(true);
      expect(p?.['animationDuration']).toBe(300);
    }
  });

  it('calmView (data-calm) też wyłącza animację', () => {
    mockMatchMedia(false);
    document.documentElement.dataset['calm'] = 'true';
    try {
      renderBoth();
      expect(seen.bar.at(-1)?.['isAnimationActive']).toBe(false);
      for (const p of seen.tip) expect(p['isAnimationActive']).toBe(false);
    } finally {
      delete document.documentElement.dataset['calm'];
    }
  });
});

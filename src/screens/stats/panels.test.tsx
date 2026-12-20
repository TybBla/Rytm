import { render, screen } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { addDays, type DayKey } from '@/domain/day';
import type { WeekAccuracy } from '@/domain/stats';
import { i18n, initI18n } from '@/i18n';
import { AccuracyPanel } from './AccuracyPanel';
import { minuteCell } from './WeekMinutes';

const MONDAY = '2026-12-14' as DayKey; // cast: DayKey to marka typu, literał poprawny

beforeAll(async () => {
  await initI18n('pl');
});
afterEach(() => {
  delete document.documentElement.dataset['calm'];
  vi.unstubAllGlobals();
});

function points(ratios: (number | null)[]): WeekAccuracy[] {
  return ratios.map((r, i) => ({
    weekStart: addDays(MONDAY, (i - ratios.length + 1) * 7),
    medianRatio: r,
    n: r === null ? 0 : 4,
  }));
}

describe('AccuracyPanel', () => {
  it('pusty stan zamienia się w dane bez remontu: kontener dostaje szerokość', () => {
    document.documentElement.dataset['calm'] = 'true';
    class FakeRO {
      private readonly cb: ResizeObserverCallback;
      constructor(cb: ResizeObserverCallback) {
        this.cb = cb;
      }
      observe(): void {
        const observer: unknown = {};
        const entry: unknown = { contentRect: { width: 360 } };
        this.cb([entry as ResizeObserverEntry], observer as ResizeObserver); // cast: atrapy
      }
      disconnect(): void {}
      unobserve(): void {}
    }
    vi.stubGlobal('ResizeObserver', FakeRO);
    const { container, rerender } = render(<AccuracyPanel points={points([null, null])} />);
    expect(screen.getByText(/co najmniej 3 ukończone zadania/)).toBeInTheDocument();
    expect(container.querySelector('svg')).toBeNull();
    rerender(<AccuracyPanel points={points([null, 1.4, 0.8])} />);
    expect(container.querySelector('svg.recharts-surface')).not.toBeNull();
    // tabela: pusty tydzień ma ukryty opis słowami
    expect(screen.getByText('brak danych')).toHaveClass('sr-only');
  });
});

describe('minuteCell', () => {
  it('zero minut: „—” widoczne, „brak sesji” dla czytnika, nigdy „0 min”', () => {
    const { container } = render(<>{minuteCell(0, i18n.t.bind(i18n))}</>);
    expect(container.querySelector('[aria-hidden="true"]')).toHaveTextContent('—');
    expect(screen.getByText('brak sesji')).toHaveClass('sr-only');
    expect(container.textContent).not.toMatch(/0 min/);
  });

  it('minuty > 0: sformatowany tekst', () => {
    const { container } = render(<>{minuteCell(25, i18n.t.bind(i18n))}</>);
    expect(container.textContent).toBe('25 min');
  });
});

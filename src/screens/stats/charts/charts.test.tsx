import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { useRef } from 'react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { addDays, type DayKey } from '@/domain/day';
import type { WeekAccuracy } from '@/domain/stats';
import { initI18n } from '@/i18n';
import { ChartTable } from '../ChartTable';
import { useElementWidth } from '../useElementWidth';
import { AccuracyChart } from './AccuracyChart';
import { WeekBarChart } from './WeekBarChart';

const MONDAY = '2026-12-14' as DayKey; // cast: DayKey to marka typu, literał poprawny
const DAYS = Array.from({ length: 7 }, (_, i) => addDays(MONDAY, i));

beforeAll(async () => {
  await initI18n('pl');
});

beforeEach(() => {
  // bez animacji Recharts rysuje słupki od razu (jsdom nie ma klatek animacji)
  document.documentElement.dataset['calm'] = 'true';
});

afterEach(() => {
  delete document.documentElement.dataset['calm'];
  vi.unstubAllGlobals();
});

describe('WeekBarChart', () => {
  it('chowa wykres przed czytnikiem, pokazuje jedną etykietę wartości i kolory z tokenów', () => {
    const { container } = render(
      <WeekBarChart
        days={DAYS}
        minutesByDay={[25, 2, 0, 0, 0, 0, 20]}
        highlightIndex={0}
        width={360}
        lang="pl"
      />,
    );
    expect(container.firstElementChild).toHaveAttribute('aria-hidden', 'true');
    expect(screen.getAllByText('25 min')).toHaveLength(1);
    const paths = container.querySelectorAll('.recharts-bar-rectangle path');
    expect(paths.length).toBeGreaterThan(0);
    for (const p of paths) expect(p.getAttribute('fill')).toMatch(/^var\(/);
    const fills = [...paths].map((p) => p.getAttribute('fill'));
    expect(fills.filter((f) => f === 'var(--color-field)')).toHaveLength(1);
    expect(fills).toHaveLength(3);
  });

  it('tydzień z jednym dniem danych: jeden słupek, wyróżniony, jedna etykieta', () => {
    const { container } = render(
      <WeekBarChart
        days={DAYS}
        minutesByDay={[0, 0, 0, 35, 0, 0, 0]}
        highlightIndex={3}
        width={360}
        lang="pl"
      />,
    );
    const fills = [...container.querySelectorAll('.recharts-bar-rectangle path')].map((p) =>
      p.getAttribute('fill'),
    );
    expect(fills).toEqual(['var(--color-field)']);
    expect(screen.getAllByText('35 min')).toHaveLength(1);
  });

  it('tydzień bez minut: bez słupków i bez błędu', () => {
    const { container } = render(
      <WeekBarChart
        days={DAYS}
        minutesByDay={[0, 0, 0, 0, 0, 0, 0]}
        highlightIndex={null}
        width={360}
        lang="pl"
      />,
    );
    expect(container.querySelectorAll('.recharts-bar-rectangle path')).toHaveLength(0);
    expect(screen.queryByText(/min/)).toBeNull();
  });

  it('szerokość 0: nie renderuje SVG', () => {
    const { container } = render(
      <WeekBarChart
        days={DAYS}
        minutesByDay={[5, 0, 0, 0, 0, 0, 0]}
        highlightIndex={0}
        width={0}
        lang="pl"
      />,
    );
    expect(container.querySelector('svg')).toBeNull();
  });
});

describe('AccuracyChart', () => {
  it('rysuje punkty z pustym tygodniem i podpis „plan”', () => {
    const points: WeekAccuracy[] = [null, 1.4, 0.8].map((r, i) => ({
      weekStart: addDays(MONDAY, (i - 2) * 7),
      medianRatio: r,
      n: r === null ? 1 : 4,
    }));
    const { container } = render(<AccuracyChart points={points} width={360} lang="pl" />);
    expect(container.firstElementChild).toHaveAttribute('aria-hidden', 'true');
    expect(screen.getByText('plan')).toBeInTheDocument();
  });
});

describe('ChartTable', () => {
  const rows = DAYS.map((_d, i) => ({
    label: ['pon.', 'wt.', 'śr.', 'czw.', 'pt.', 'sob.', 'niedz.'][i] ?? '',
    value: i === 0 ? '—' : `${String(i * 10)} min`,
  }));

  it('siedem wierszy, domyślnie sr-only, przycisk go odkrywa', () => {
    render(<ChartTable id="t" caption="Podpis" columns={['Dzień', 'Czas']} rows={rows} />);
    const table = screen.getByRole('table', { name: 'Podpis' });
    expect(table).toHaveClass('sr-only');
    expect(within(table).getAllByRole('row')).toHaveLength(8);
    for (const r of rows) {
      expect(within(table).getByText(r.label)).toBeInTheDocument();
      expect(within(table).getAllByText(r.value).length).toBeGreaterThan(0);
    }
    const button = screen.getByRole('button', { name: 'Pokaż tabelę' });
    expect(button).toHaveAttribute('aria-expanded', 'false');
    expect(button).toHaveAttribute('aria-controls', table.id);
    fireEvent.click(button);
    expect(table).not.toHaveClass('sr-only');
    expect(screen.getByRole('button', { name: 'Ukryj tabelę' })).toHaveAttribute(
      'aria-expanded',
      'true',
    );
  });
});

describe('useElementWidth', () => {
  function Probe() {
    const ref = useRef<HTMLDivElement>(null);
    const w = useElementWidth(ref);
    return (
      <div ref={ref} data-testid="box">
        {w}
      </div>
    );
  }

  it('zaokrągla szerokość z ResizeObserver; przed pomiarem 0', () => {
    let callback: ResizeObserverCallback = () => undefined;
    class FakeRO {
      constructor(cb: ResizeObserverCallback) {
        callback = cb;
      }
      observe(): void {}
      disconnect(): void {}
      unobserve(): void {}
    }
    vi.stubGlobal('ResizeObserver', FakeRO);
    render(<Probe />);
    expect(screen.getByTestId('box')).toHaveTextContent('0');
    act(() => {
      // cast: do hooka trafia tylko `contentRect.width`
      const entry: unknown = { contentRect: { width: 359.6 } };
      const observer: unknown = {}; // cast: atrapa, hook jej nie używa
      callback(
        [entry as ResizeObserverEntry], // cast: atrapa z samym `contentRect`
        observer as ResizeObserver, // cast: atrapa, hook jej nie używa
      );
    });
    expect(screen.getByTestId('box')).toHaveTextContent('360');
  });
});

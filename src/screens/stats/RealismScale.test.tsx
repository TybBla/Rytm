import { render, screen } from '@testing-library/react';
import { beforeAll, describe, expect, it } from 'vitest';
import type { Category } from '@/data/schemas';
import type { CoefficientRow } from '@/domain/stats';
import { i18n, initI18n } from '@/i18n';
import { CoefficientList } from './CoefficientList';
import { RealismScale, SCALE_WIDTH, scaleX } from './RealismScale';

beforeAll(async () => {
  await initI18n('pl');
});

function dot(k: number): { cx: number; one: number } {
  const { container } = render(<RealismScale k={k} tone="study" />);
  const cx = Number(container.querySelector('[data-part="dot"]')?.getAttribute('cx'));
  const one = Number(container.querySelector('[data-part="one"]')?.getAttribute('x1'));
  return { cx, one };
}

describe('RealismScale', () => {
  it('k > 1 na prawo od kreski ×1, k < 1 na lewo', () => {
    const up = dot(1.4);
    expect(up.cx).toBeGreaterThan(up.one);
    const down = dot(0.8);
    expect(down.cx).toBeLessThan(down.one);
  });

  it('k poza osią stoi przy krawędzi (szerokość − promień), także dla skrajnych k', () => {
    expect(dot(3).cx).toBe(SCALE_WIDTH - 5);
    expect(dot(5).cx).toBe(SCALE_WIDTH - 5);
    expect(dot(0.2).cx).toBe(5);
    expect(scaleX(1)).toBe(SCALE_WIDTH / 2);
  });

  it.each([
    ['study', 'fill-cat-study', 'stroke-cat-study-tint'],
    ['work', 'fill-cat-work', 'stroke-cat-work-tint'],
    ['reading', 'fill-cat-reading-scale', 'stroke-cat-reading-tint'],
    ['neutral', 'fill-control', 'stroke-field-tint'],
  ] as const)('ton %s: kropka i odcinek mają klasy z tokenów', (tone, dotClass, tintClass) => {
    const { container } = render(<RealismScale k={1.3} tone={tone} />);
    expect(container.querySelector('[data-part="dot"]')).toHaveClass(dotClass);
    expect(container.querySelector('[data-part="span"]')).toHaveClass(tintClass);
  });

  it('jest ukryta przed czytnikami', () => {
    const { container } = render(<RealismScale k={1} tone="neutral" />);
    expect(container.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
  });
});

const study: Category = {
  id: 'c-study',
  key: 'study',
  color: 'green',
  icon: 'book-open',
  fieldClock: {},
  createdAt: 0,
  updatedAt: 0,
};
const work: Category = { ...study, id: 'c-work', key: 'work' };

describe('CoefficientList', () => {
  const rows: CoefficientRow[] = [
    { scope: 'category', categoryId: 'c-study', k: 1.4, n: 5 },
    { scope: 'category', categoryId: 'c-work', k: null, n: 2 },
    { scope: 'category', categoryId: 'usunieta', k: 2, n: 4 },
    { scope: 'global', k: 1.2, n: 9 },
  ];

  it('teksty wierszy po polsku; usunięta kategoria jest pomijana', () => {
    render(<CoefficientList rows={rows} categories={[study, work]} lang="pl" />);
    const items = screen.getAllByRole('listitem').map((li) => li.textContent);
    expect(items).toEqual([
      'Nauka ×1,4 — zwykle trwa dłużej niż plan',
      'Praca — za mało danych (2 z 3)',
      'Wszystkie ×1,2 — zwykle trwa dłużej niż plan',
    ]);
    expect(screen.getByText(/plan = ×1,0/)).toBeVisible();
    expect(screen.getByText(/To podpowiedź, nie ocena/)).toBeVisible();
  });

  it('granice trafności i słowo „krócej”', () => {
    const edge: CoefficientRow[] = [
      { scope: 'category', categoryId: 'c-study', k: 1.04, n: 5 },
      { scope: 'category', categoryId: 'c-work', k: 0.8, n: 5 },
      { scope: 'global', k: 1.1, n: 9 },
    ];
    render(<CoefficientList rows={edge} categories={[study, work]} lang="pl" />);
    const items = screen.getAllByRole('listitem').map((li) => li.textContent);
    expect(items[0]).toBe('Nauka ×1,0 — trafnie');
    expect(items[1]).toBe('Praca ×0,8 — zwykle krócej niż plan');
    expect(items[2]).toBe('Wszystkie ×1,1 — trafnie');
  });

  it('liczba zgodna ze słowem: 1,104 → ×1,11 (nie „trafnie”)', () => {
    const near: CoefficientRow[] = [{ scope: 'category', categoryId: 'c-study', k: 1.104, n: 5 }];
    render(<CoefficientList rows={near} categories={[study]} lang="pl" />);
    expect(screen.getByRole('listitem').textContent).toBe(
      'Nauka ×1,11 — zwykle trwa dłużej niż plan',
    );
  });

  it('po angielsku', async () => {
    await i18n.changeLanguage('en');
    try {
      render(<CoefficientList rows={rows} categories={[study, work]} lang="en" />);
      expect(screen.getByText('Study ×1.4', { exact: false }).closest('li')?.textContent).toBe(
        'Study ×1.4 — usually takes longer than planned',
      );
    } finally {
      await i18n.changeLanguage('pl');
    }
  });

  it('bez żadnego wiersza niczego nie rysuje', () => {
    const { container } = render(<CoefficientList rows={[]} categories={[]} lang="pl" />);
    expect(container).toBeEmptyDOMElement();
  });
});

import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { PlantArt, type PlantStage } from './PlantArt';

const count = (c: HTMLElement, part: string): number =>
  c.querySelectorAll(`[data-part="${part}"]`).length;
const STAGES: PlantStage[] = [1, 2, 3, 4, 5];

describe('PlantArt', () => {
  it('liście przybywają z etapem; etap 1 ma jeden, etap 5 co najmniej sześć', () => {
    const counts = STAGES.map((stage) => {
      const { container } = render(<PlantArt stage={stage} variant="paper" />);
      return count(container, 'leaf');
    });
    expect(counts[0]).toBe(1);
    expect(counts[1]).toBe(2);
    expect(counts[2]).toBe(3);
    for (let i = 1; i < counts.length; i++) expect(counts[i]).toBeGreaterThan(counts[i - 1] ?? 0);
    expect(counts[4]).toBeGreaterThanOrEqual(6);
  });

  it('gałązki od etapu 4, kwiaty tylko na etapie 5', () => {
    const rows = STAGES.map((stage) => {
      const { container } = render(<PlantArt stage={stage} variant="field" />);
      return [count(container, 'branch'), count(container, 'flower')];
    });
    expect(rows.map((r) => r[0])).toEqual([0, 0, 0, 2, 2]);
    expect(rows.map((r) => (r[1] ?? 0) > 0)).toEqual([false, false, false, false, true]);
  });

  it('„Zaniedbana”: kolory przygaszone, brak kwiatów nawet na etapie 5, doniczka opacity-70', () => {
    const { container } = render(<PlantArt stage={5} neglected variant="paper" />);
    expect(count(container, 'flower')).toBe(0);
    expect(count(container, 'leaf')).toBeGreaterThanOrEqual(6);
    const html = container.innerHTML;
    expect(html).toContain('stroke-plant-neglect-stem');
    expect(html).toContain('fill-plant-neglect-leaf-a');
    expect(html).toContain('fill-plant-neglect-leaf-b');
    expect(container.querySelector('.fill-plant-pot')).toHaveClass('opacity-70');
    expect(html).not.toContain('fill-plant-leaf');
  });

  it('zdrowa roślina ma pełną doniczkę', () => {
    const { container } = render(<PlantArt stage={3} variant="field" />);
    expect(container.querySelector('.fill-plant-pot')).not.toHaveClass('opacity-70');
  });

  it('viewBox 64×80, dekoracyjna, bez wartości hex w fill/stroke', () => {
    const { container } = render(<PlantArt stage={5} variant="hero" />);
    const svg = container.querySelector('svg');
    expect(svg).toHaveAttribute('viewBox', '0 0 64 80');
    expect(svg).toHaveAttribute('aria-hidden', 'true');
    for (const el of container.querySelectorAll('[fill], [stroke]')) {
      expect(`${el.getAttribute('fill') ?? ''}${el.getAttribute('stroke') ?? ''}`).not.toMatch(
        /#[0-9a-f]{3,8}/i,
      );
    }
  });
});

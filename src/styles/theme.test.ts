/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const css = readFileSync(new URL('./theme.css', import.meta.url), 'utf8');

function token(name: string): string {
  const m = new RegExp(`--color-${name}:\\s*(#[0-9a-fA-F]{6})`).exec(css);
  if (m?.[1] === undefined) throw new Error(`brak tokenu ${name}`);
  return m[1];
}

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * (r ?? 0) + 0.7152 * (g ?? 0) + 0.0722 * (b ?? 0);
}

function contrast(a: string, b: string): number {
  const [x, y] = [luminance(a), luminance(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

describe('kontrast plakietek godziny (WCAG AA ≥ 4,5:1)', () => {
  it.each(['study', 'work', 'reading'])('on-field na cat-%s-text', (k) => {
    expect(contrast(token('on-field'), token(`cat-${k}-text`))).toBeGreaterThanOrEqual(4.5);
  });
  it('on-field na ink (plakietka bez kategorii)', () => {
    expect(contrast(token('on-field'), token('ink'))).toBeGreaterThanOrEqual(4.5);
  });
  it('muted na sunk (plakietka bez godziny / zrobiona)', () => {
    expect(contrast(token('muted'), token('sunk'))).toBeGreaterThanOrEqual(4.5);
  });
});

/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { readSources, sourceFiles, unusedColorTokens } from '@/test/tokens';
import { CALLOUT_COLORS, NOTE_HIGHLIGHTS, NOTE_TEXT_COLORS } from '@/domain/noteDoc';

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
  it('muted na sunk (plakietka bez godziny / zrobiona)', () => {
    expect(contrast(token('muted'), token('sunk'))).toBeGreaterThanOrEqual(4.5);
  });
});

/** Klucze tokenów o prefiksie `--color-<prefix>-<klucz>` (bez dalszych segmentów). */
function keys(prefix: string): string[] {
  const re = new RegExp(`--color-${prefix}-([a-z]+):`, 'g');
  return [...css.matchAll(re)].map((m) => m[1] ?? '');
}

const notesCss = readFileSync(new URL('./notes.css', import.meta.url), 'utf8');

describe('paleta notatek (Ruling 2–3 planu 1e)', () => {
  const hl = NOTE_HIGHLIGHTS.map((k) => token(`note-hl-${k}`));
  const callouts = CALLOUT_COLORS.map((k) => token(`callout-${k}`));

  it('zbiory kluczy w theme.css = klucze domeny', () => {
    expect(keys('note').sort()).toEqual([...NOTE_TEXT_COLORS].sort());
    expect(keys('note-hl').sort()).toEqual([...NOTE_HIGHLIGHTS].sort());
    expect(keys('callout').sort()).toEqual([...CALLOUT_COLORS].sort());
  });

  it.each(NOTE_TEXT_COLORS)('tekst %s ≥ 4,5:1 na papierze, zakreślaczach i calloutach', (k) => {
    const c = token(`note-${k}`);
    for (const bg of [token('paper'), ...hl, ...callouts]) {
      expect(contrast(c, bg)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('ink ≥ 4,5:1 na każdym zakreślaczu i calloucie', () => {
    for (const bg of [...hl, ...callouts]) {
      expect(contrast(token('ink'), bg)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('notes.css ma klasę dla każdego klucza i używa tylko var(--color-…), bez hex', () => {
    const rule = (cls: string, prop: string, tok: string): RegExp =>
      new RegExp(`\\.${cls}\\s*\\{\\s*${prop}:\\s*var\\(--color-${tok}\\);\\s*\\}`);
    for (const k of NOTE_TEXT_COLORS) {
      expect(notesCss).toMatch(rule(`note-c-${k}`, 'color', `note-${k}`));
    }
    for (const k of NOTE_HIGHLIGHTS) {
      expect(notesCss).toMatch(rule(`note-hl-${k}`, 'background', `note-hl-${k}`));
    }
    for (const k of CALLOUT_COLORS) {
      expect(notesCss).toMatch(rule(`note-callout-${k}`, 'background', `callout-${k}`));
    }
    expect(notesCss).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
  });
});

describe('użycie tokenów kolorów (Ruling 24/29e)', () => {
  it('unusedColorTokens: klasa, var(), granice nazw', () => {
    const theme = '--color-a: #fff;\n--color-b: #000;';
    expect(unusedColorTokens(theme, ['<i class="bg-a">', 'x: var(--color-b)'])).toEqual([]);
    expect(unusedColorTokens(theme, ['<i class="bg-a">'])).toEqual(['b']);
    expect(unusedColorTokens(theme, ['bg-ab var(--color-b)'])).toEqual(['a']);
    expect(unusedColorTokens(theme, ['bg-a-tint var(--color-b)'])).toEqual(['a']);
    expect(unusedColorTokens(theme, ['hover:fill-a/50 var(--color-b)'])).toEqual([]);
    expect(unusedColorTokens(theme, ['xbg-a var(--color-b)'])).toEqual(['a']);
  });

  it('każdy --color-* z theme.css jest używany w src (poza theme.css)', () => {
    const themePath = fileURLToPath(new URL('./theme.css', import.meta.url));
    const srcDir = fileURLToPath(new URL('..', import.meta.url));
    const files = sourceFiles(srcDir, [themePath]);
    expect(files.length).toBeGreaterThan(50);
    expect(unusedColorTokens(css, readSources(files))).toEqual([]);
  });
});

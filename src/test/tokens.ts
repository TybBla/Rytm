/// <reference types="node" />
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const UTILITIES = [
  'bg',
  'text',
  'fill',
  'stroke',
  'border',
  'ring',
  'outline',
  'decoration',
  'divide',
  'accent',
  'from',
  'to',
  'via',
];

/** Nazwy tokenów `--color-<x>` zdefiniowanych w CSS-ie motywu (bez prefiksu). */
export function colorTokens(themeCss: string): string[] {
  return [...themeCss.matchAll(/--color-([a-z0-9-]+)\s*:/g)].map((m) => m[1] ?? '');
}

/**
 * Tokeny `--color-<x>` z `themeCss`, których żadne ze `sources` nie używa: ani jako
 * klasa Tailwinda `(bg|text|fill|…)-<x>` (bez dalszego `-` ani znaku słowa, więc `bg-ab`
 * nie liczy się jako użycie `a`), ani jako `var(--color-<x>)`.
 */
export function unusedColorTokens(themeCss: string, sources: readonly string[]): string[] {
  const all = sources.join('\n');
  return colorTokens(themeCss).filter((name) => {
    const esc = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const util = new RegExp(`(?<![\\w-])(?:${UTILITIES.join('|')})-${esc}(?![\\w-])`);
    return !util.test(all) && !all.includes(`var(--color-${name})`);
  });
}

/** Pliki produkcyjne `.ts`, `.tsx`, `.css` (bez `*.test.*`) pod `dir` (rekurencyjnie), bez `skip` (ścieżki bezwzględne). */
export function sourceFiles(dir: string, skip: readonly string[]): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e): string[] => {
    const full = join(dir, e.name);
    if (e.isDirectory()) return sourceFiles(full, skip);
    return /\.(tsx?|css)$/.test(e.name) && !/\.test\./.test(e.name) && !skip.includes(full)
      ? [full]
      : [];
  });
}

export function readSources(files: readonly string[]): string[] {
  return files.map((f) => readFileSync(f, 'utf8'));
}

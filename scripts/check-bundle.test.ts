import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { checkBundle, LIMITS } from './check-bundle.ts';

const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

interface Layout {
  main?: string;
  vendor?: string;
  stats?: string | null;
  statsDep?: string;
  editor?: string | null;
  sw?: string | null;
}

/** Kod o zadanej długości w bajtach (ASCII). */
const pad = (prefix: string, bytes: number): string => prefix + 'x'.repeat(bytes - prefix.length);

function makeDist(layout: Layout = {}): string {
  const dir = mkdtempSync(join(tmpdir(), 'rytm-bundle-'));
  dirs.push(dir);
  mkdirSync(join(dir, 'assets'));
  writeFileSync(
    join(dir, 'index.html'),
    '<!doctype html><html><head>' +
      '<script type="module" crossorigin src="/assets/index-Ab12Cd.js"></script>' +
      '</head><body></body></html>',
  );
  writeFileSync(join(dir, 'assets/index-Ab12Cd.js'), layout.main ?? 'import"./vendor-Zz.js";');
  writeFileSync(join(dir, 'assets/vendor-Zz.js'), layout.vendor ?? 'export const v=1;');
  const stats = layout.stats === undefined ? 'StatsScreen-Q9.js' : layout.stats;
  if (stats !== null) {
    writeFileSync(
      join(dir, 'assets', stats),
      'import{a}from"./index-Ab12Cd.js";import{b}from"./charts-K1.js";const l=()=>import("./lazy-L.js");',
    );
    writeFileSync(
      join(dir, 'assets/charts-K1.js'),
      layout.statsDep ?? 'export const b="recharts-wrapper";',
    );
    writeFileSync(join(dir, 'assets/lazy-L.js'), 'x'.repeat(500_000));
  }
  const editor = layout.editor === undefined ? 'extensions-E7.js' : layout.editor;
  if (editor !== null) writeFileSync(join(dir, 'assets', editor), 'export const e="ProseMirror";');
  const sw =
    layout.sw === undefined
      ? 'precacheAndRoute([{url:"index.html",revision:"1"},{url:"assets/index-Ab12Cd.js",revision:null},{url:"index.html",revision:"1"}])'
      : layout.sw;
  if (sw !== null) writeFileSync(join(dir, 'sw.js'), sw);
  return dir;
}

describe('checkBundle', () => {
  it('poprawny układ → ok, wiersze z rozmiarami', () => {
    const result = checkBundle(makeDist(), { expectRecharts: true });
    expect(result.errors).toEqual([]);
    expect(result.ok).toBe(true);
    expect(result.rows).toContainEqual({
      chunk: 'assets/index-Ab12Cd.js',
      bytes: 'import"./vendor-Zz.js";'.length,
      limit: null,
    });
    expect(result.rows).toContainEqual({
      chunk: 'główny łącznie (wejście + importy)',
      bytes: 'import"./vendor-Zz.js";'.length + 'export const v=1;'.length,
      limit: LIMITS.main,
    });
    // dynamiczny import i chunki głównego nie wchodzą do Statystyk
    const stats = result.rows.find((r) => r.chunk === 'Statystyki łącznie');
    expect(stats?.bytes).toBeLessThan(1000);
    expect(result.rows.some((r) => r.chunk === 'assets/lazy-L.js')).toBe(false);
  });

  it('główny chunk z ProseMirror → błąd z nazwą znacznika', () => {
    const result = checkBundle(makeDist({ main: 'const p="ProseMirror";' }), {
      expectRecharts: false,
    });
    expect(result.ok).toBe(false);
    expect(result.errors.join('\n')).toContain('ProseMirror');
  });

  it('statyczna zależność głównego z ProseMirror → błąd z nazwą chunka', () => {
    const result = checkBundle(makeDist({ vendor: 'const p="ProseMirror";' }), {
      expectRecharts: false,
    });
    expect(result.ok).toBe(false);
    expect(result.errors.join('\n')).toContain('vendor-Zz.js');
    expect(result.errors.join('\n')).toContain('ProseMirror');
  });

  it('statyczna zależność głównego z recharts- → błąd', () => {
    const result = checkBundle(makeDist({ vendor: 'const c="recharts-surface";' }), {
      expectRecharts: false,
    });
    expect(result.ok).toBe(false);
    expect(result.errors.join('\n')).toContain('recharts-');
  });

  it('wejście w budżecie, ale z zależnością ponad 895 kB łącznie → błąd budżetu', () => {
    const result = checkBundle(
      makeDist({ main: pad('import"./vendor-Zz.js";', 500_000), vendor: pad('//', 395_001) }),
      { expectRecharts: false },
    );
    expect(result.ok).toBe(false);
    // błąd dotyczy sumy (wejście + statyczne importy), nie samego wejścia (500 kB < 895 kB)
    const line = result.errors.find((e) => e.includes('Główny chunk'));
    expect(line).toMatch(/\(wejście \+ statyczne importy\): 895\.0\d kB > budżet 895\.00 kB$/);
    expect(result.errors).toHaveLength(1);
  });

  it('statyczny import brakującego chunka → błąd', () => {
    const result = checkBundle(makeDist({ main: 'import"./gone-X1.js";' }), {
      expectRecharts: false,
    });
    expect(result.ok).toBe(false);
    expect(result.errors.join('\n')).toContain('gone-X1.js');
  });

  it('główny chunk z recharts- → błąd', () => {
    const result = checkBundle(makeDist({ main: 'const c="recharts-surface";' }), {
      expectRecharts: false,
    });
    expect(result.ok).toBe(false);
    expect(result.errors.join('\n')).toContain('recharts-');
  });

  it('główny chunk 896 kB → błąd budżetu', () => {
    const result = checkBundle(makeDist({ main: pad('//', 896_000) }), { expectRecharts: false });
    expect(result.ok).toBe(false);
    expect(result.errors.find((e) => e.includes('Główny chunk'))).toMatch(
      /: 896\.00 kB > budżet 895\.00 kB$/,
    );
  });

  it('główny chunk dokładnie na budżecie → ok', () => {
    const result = checkBundle(makeDist({ main: pad('//', LIMITS.main) }), {
      expectRecharts: false,
    });
    expect(result.ok).toBe(true);
  });

  it('chunki Statystyk ponad budżet → błąd', () => {
    const result = checkBundle(makeDist({ statsDep: pad('//recharts-', 450_001) }), {
      expectRecharts: true,
    });
    expect(result.ok).toBe(false);
    expect(result.errors.join('\n')).toContain('Statystyk');
  });

  it('brak chunka Statystyk → błąd', () => {
    const result = checkBundle(makeDist({ stats: null }), { expectRecharts: false });
    expect(result.ok).toBe(false);
    expect(result.errors.join('\n')).toContain('StatsScreen');
  });

  it('expectRecharts i Statystyki bez recharts- → błąd; bez flagi → ok', () => {
    const dist = makeDist({ statsDep: 'export const b=1;' });
    expect(checkBundle(dist, { expectRecharts: true }).ok).toBe(false);
    expect(checkBundle(dist, { expectRecharts: false }).ok).toBe(true);
  });

  it('edytor ponad budżet → błąd; brak edytora → błąd', () => {
    expect(
      checkBundle(makeDist({ editor: null }), { expectRecharts: false }).errors.join('\n'),
    ).toContain('extensions');
    const dist = makeDist();
    writeFileSync(join(dist, 'assets/extensions-E7.js'), 'x'.repeat(520_001));
    expect(checkBundle(dist, { expectRecharts: false }).ok).toBe(false);
  });

  it('precache: duplikaty liczone raz, przekroczenie i brak sw.js → błąd', () => {
    const dist = makeDist();
    const ok = checkBundle(dist, { expectRecharts: false });
    const pre = ok.rows.find((r) => r.chunk === 'precache (sw.js)');
    expect(pre?.bytes).toBeLessThan(1000);
    writeFileSync(join(dist, 'assets/big.js'), 'x'.repeat(LIMITS.precache + 1));
    writeFileSync(join(dist, 'sw.js'), '[{url:"assets/big.js",revision:null}]');
    expect(checkBundle(dist, { expectRecharts: false }).ok).toBe(false);
    expect(checkBundle(makeDist({ sw: null }), { expectRecharts: false }).ok).toBe(false);
  });

  it('brak dist → czytelny błąd bez wyjątku', () => {
    const result = checkBundle(join(tmpdir(), 'rytm-bundle-nie-ma'), { expectRecharts: false });
    expect(result.ok).toBe(false);
    expect(result.errors[0]).toContain('npm run build');
  });
});

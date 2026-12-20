/**
 * Budżet bundla (plan 1f, Ruling 18), uruchamiany po `npm run build`:
 *   node scripts/check-bundle.ts [distDir=dist] [--expect-recharts]
 * Rozmiary surowe (bajty, 1 kB = 1000 B jak w raporcie Vite). Główny chunk = `<script
 * type="module" src>` z `index.html` (nazwy z hashem nie są zgadywane) razem z domknięciem
 * jego statycznych importów: budżet 895 kB dotyczy sumy, zakazane znaczniki każdego pliku
 * (dziś domknięcie to sam plik wejścia, 881,6 kB), chunki Statystyk =
 * `StatsScreen-*.js` + chunki, które statycznie importuje (bez głównego i jego zależności),
 * chunk edytora = `extensions-*.js`, precache = unikalne `url` z `sw.js`.
 * Plik używa tylko składni wymazywalnej (Node ≥ 22.18 uruchamia go bez flag).
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, posix, relative, resolve } from 'node:path';

export const LIMITS = {
  main: 895_000,
  stats: 450_000,
  editor: 520_000,
  precache: 2_750_000, // 2,7 MB + 50 kB: Recharts (Statystyki 444 kB) przekroczył 2,7 MB o 9 kB, Task 4
} as const;

/** Znaczniki, których nie może mieć główny chunk (TipTap i Recharts tylko leniwie). */
const FORBIDDEN_IN_MAIN = ['ProseMirror', 'recharts-'] as const;
const RECHARTS_MARKER = 'recharts-';

export interface BundleRow {
  chunk: string;
  bytes: number;
  limit: number | null;
}

export interface BundleResult {
  ok: boolean;
  errors: string[];
  rows: BundleRow[];
}

export interface CheckOptions {
  expectRecharts: boolean;
}

const kB = (bytes: number): string => `${(bytes / 1000).toFixed(2)} kB`;

/** Ścieżka względem `dist` w formacie POSIX (tak jak w `sw.js` i `index.html`). */
function rel(distDir: string, file: string): string {
  return relative(distDir, file).split('\\').join('/');
}

function mainEntry(html: string): string | null {
  for (const m of html.matchAll(/<script\b[^>]*>/g)) {
    const tag = m[0];
    if (!/\btype=["']module["']/.test(tag)) continue;
    const src = /\bsrc=["']([^"']+)["']/.exec(tag)?.[1];
    if (src !== undefined) return src.replace(/^\//, '');
  }
  return null;
}

/** Statyczne importy chunka (`import"./x.js"`, `from"./x.js"`); dynamiczne `import(` pomijamy. */
function staticImports(distDir: string, chunk: string): string[] {
  const code = readFileSync(join(distDir, chunk), 'utf8');
  const out: string[] = [];
  for (const m of code.matchAll(/(?:\bfrom|\bimport)\s*["'](\.{1,2}\/[^"']+\.js)["']/g)) {
    const spec = m[1];
    if (spec === undefined) continue;
    out.push(posix.normalize(posix.join(posix.dirname(chunk), spec)));
  }
  return out;
}

/** Domknięcie statycznych importów (z chunkiem startowym); brakujący plik → `errors`. */
function closure(distDir: string, start: string, errors: string[]): Set<string> {
  const seen = new Set<string>();
  const stack = [start];
  while (stack.length > 0) {
    const chunk = stack.pop();
    if (chunk === undefined || seen.has(chunk)) continue;
    if (!existsSync(join(distDir, chunk))) {
      errors.push(`Brak chunka ${chunk} importowanego statycznie (z ${start}).`);
      continue;
    }
    seen.add(chunk);
    stack.push(...staticImports(distDir, chunk));
  }
  return seen;
}

function sizeOf(distDir: string, file: string): number {
  return statSync(join(distDir, file)).size;
}

function assetChunks(distDir: string, prefix: string): string[] {
  const dir = join(distDir, 'assets');
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((f) => f.startsWith(`${prefix}-`) && f.endsWith('.js'))
    .map((f) => rel(distDir, join(dir, f)));
}

function precacheUrls(sw: string): string[] {
  const urls = new Set<string>();
  for (const m of sw.matchAll(/\burl:\s*["']([^"']+)["']/g)) {
    if (m[1] !== undefined) urls.add(m[1].replace(/^\//, ''));
  }
  return [...urls];
}

export function checkBundle(distDir: string, opts: CheckOptions): BundleResult {
  const errors: string[] = [];
  const rows: BundleRow[] = [];
  const over = (label: string, bytes: number, limit: number): void => {
    if (bytes > limit) errors.push(`${label}: ${kB(bytes)} > budżet ${kB(limit)}`);
  };

  const indexPath = join(distDir, 'index.html');
  if (!existsSync(indexPath)) {
    return {
      ok: false,
      errors: [`Brak ${indexPath} — najpierw uruchom „npm run build”.`],
      rows,
    };
  }

  // główny chunk
  const main = mainEntry(readFileSync(indexPath, 'utf8'));
  let mainSet = new Set<string>();
  if (main === null || !existsSync(join(distDir, main))) {
    errors.push(`Brak głównego chunka (<script type="module" src>) w ${indexPath}.`);
  } else {
    // Ładowane od razu jest całe domknięcie statycznych importów wejścia (Rolldown może wydzielić
    // wspólny kod do osobnego chunka) — znaczniki i budżet sprawdzamy na każdym pliku i sumie.
    mainSet = closure(distDir, main, errors);
    let total = 0;
    for (const chunk of [main, ...[...mainSet].filter((c) => c !== main).sort()]) {
      const bytes = sizeOf(distDir, chunk);
      total += bytes;
      rows.push({ chunk, bytes, limit: null });
      const code = readFileSync(join(distDir, chunk), 'utf8');
      for (const marker of FORBIDDEN_IN_MAIN) {
        if (code.includes(marker))
          errors.push(
            `Chunk ładowany od razu ${chunk} zawiera „${marker}” (moduł powinien być leniwy).`,
          );
      }
    }
    rows.push({ chunk: 'główny łącznie (wejście + importy)', bytes: total, limit: LIMITS.main });
    over('Główny chunk (wejście + statyczne importy)', total, LIMITS.main);
  }

  // Statystyki: wejście leniwe + jego własne chunki (bez kodu, który i tak jest w głównym)
  const statsEntries = assetChunks(distDir, 'StatsScreen');
  if (statsEntries.length === 0) {
    errors.push('Brak chunka StatsScreen-*.js (ekran Statystyk powinien być leniwy).');
  } else {
    const stats = new Set<string>();
    for (const entry of statsEntries) {
      for (const c of closure(distDir, entry, errors)) if (!mainSet.has(c)) stats.add(c);
    }
    let total = 0;
    let hasRecharts = false;
    for (const c of [...stats].sort()) {
      const bytes = sizeOf(distDir, c);
      total += bytes;
      rows.push({ chunk: c, bytes, limit: null });
      if (readFileSync(join(distDir, c), 'utf8').includes(RECHARTS_MARKER)) hasRecharts = true;
    }
    rows.push({ chunk: 'Statystyki łącznie', bytes: total, limit: LIMITS.stats });
    over('Chunki Statystyk', total, LIMITS.stats);
    if (opts.expectRecharts && !hasRecharts)
      errors.push(`Chunki Statystyk nie zawierają „${RECHARTS_MARKER}” (oczekiwano Recharts).`);
  }

  // edytor notatek (TipTap)
  const editor = assetChunks(distDir, 'extensions');
  if (editor.length === 0) {
    errors.push('Brak chunka edytora extensions-*.js.');
  } else {
    for (const c of editor) {
      const bytes = sizeOf(distDir, c);
      rows.push({ chunk: c, bytes, limit: LIMITS.editor });
      over(`Chunk edytora ${c}`, bytes, LIMITS.editor);
    }
  }

  // precache service workera
  const swPath = join(distDir, 'sw.js');
  if (!existsSync(swPath)) {
    errors.push(`Brak ${swPath} (service worker z precache).`);
  } else {
    let total = 0;
    for (const url of precacheUrls(readFileSync(swPath, 'utf8'))) {
      const file = join(distDir, url);
      if (existsSync(file)) total += statSync(file).size;
      else errors.push(`Precache wskazuje brakujący plik ${url}.`);
    }
    rows.push({ chunk: 'precache (sw.js)', bytes: total, limit: LIMITS.precache });
    over('Precache', total, LIMITS.precache);
  }

  return { ok: errors.length === 0, errors, rows };
}

function printTable(rows: BundleRow[]): void {
  const width = Math.max(...rows.map((r) => r.chunk.length), 10);
  for (const r of rows) {
    const limit = r.limit === null ? '' : ` / ${kB(r.limit)}`;
    console.log(`${r.chunk.padEnd(width)}  ${kB(r.bytes).padStart(12)}${limit}`);
  }
}

if (import.meta.main) {
  const args = process.argv.slice(2);
  const distArg = args.find((a) => !a.startsWith('--'));
  const distDir = resolve(distArg ?? 'dist');
  const result = checkBundle(distDir, { expectRecharts: args.includes('--expect-recharts') });
  printTable(result.rows);
  if (!result.ok) {
    console.error(`\nBudżet bundla przekroczony (${distDir}):`);
    for (const e of result.errors) console.error(`  - ${e}`);
    process.exit(1);
  }
  console.log('\nBudżet bundla: OK');
}

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

// Środowisko testu wybiera rozszerzenie pliku: *.test.ts → node (domena, dane),
// *.test.tsx → jsdom (komponenty React).
// cast: kształt package.json znany, potrzebna tylko wersja
const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as {
  version: string;
};
const define = { __APP_VERSION__: JSON.stringify(pkg.version) };
const alias = {
  '@': fileURLToPath(new URL('./src', import.meta.url)),
  // moduł wirtualny vite-plugin-pwa istnieje tylko w buildzie; w testach zaślepka
  'virtual:pwa-register/react': fileURLToPath(
    new URL('./src/test/pwa-register-stub.ts', import.meta.url),
  ),
};

// Pokrycie spowalnia kod 2–5×: testy z progami czasu (`itTiming`) pomijamy. Zmienna dziedziczona
// przez workery; zapis niezależny od powłoki (bez `VAR=1 cmd`).
if (process.argv.includes('--coverage')) process.env['RYTM_SKIP_TIMING'] = '1';

export default defineConfig({
  define,
  resolve: { alias },
  test: {
    // IndexedDB i jsdom potrafią chwilowo zwolnić na współdzielonych runnerach CI.
    // Pojedyncza próba nie jest wystarczającym sygnałem regresji, ale dwa ponowienia nadal
    // ujawniają błąd powtarzalny.
    retry: 2,
    testTimeout: 15_000,
    coverage: {
      provider: 'v8',
      include: ['src/domain/**'],
      exclude: ['src/domain/**/*.test.ts'],
      thresholds: { lines: 90, branches: 90 },
    },
    projects: [
      {
        define,
        resolve: { alias },
        test: {
          name: 'node',
          environment: 'node',
          setupFiles: ['src/test/setup.ts'],
          include: ['src/**/*.test.ts', 'scripts/**/*.test.ts'],
        },
      },
      {
        define,
        resolve: { alias },
        test: {
          name: 'dom',
          environment: 'jsdom',
          setupFiles: ['src/test/setup.ts', 'src/test/setup-dom.ts'],
          include: ['src/**/*.test.tsx'],
        },
      },
    ],
  },
});

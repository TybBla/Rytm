import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

// Środowisko testu wybiera rozszerzenie pliku: *.test.ts → node (domena, dane),
// *.test.tsx → jsdom (komponenty React).
const alias = { '@': fileURLToPath(new URL('./src', import.meta.url)) };

export default defineConfig({
  resolve: { alias },
  test: {
    coverage: {
      provider: 'v8',
      include: ['src/domain/**'],
      exclude: ['src/domain/**/*.test.ts'],
      thresholds: { lines: 90, branches: 90 },
    },
    projects: [
      {
        resolve: { alias },
        test: {
          name: 'node',
          environment: 'node',
          setupFiles: ['src/test/setup.ts'],
          include: ['src/**/*.test.ts'],
        },
      },
      {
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

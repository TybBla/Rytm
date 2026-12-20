import { defineConfig, devices } from '@playwright/test';

const VISUAL = /visual\.spec\.ts$/;

export default defineConfig({
  testDir: 'e2e',
  use: { baseURL: 'http://localhost:4173' },
  projects: [
    { name: 'chromium', testIgnore: VISUAL, use: { ...devices['Desktop Chrome'] } },
    { name: 'firefox', testIgnore: VISUAL, use: { ...devices['Desktop Firefox'] } },
    { name: 'webkit', testIgnore: VISUAL, use: { ...devices['Desktop Safari'] } },
    { name: 'Pixel 7', testIgnore: VISUAL, use: { ...devices['Pixel 7'] } },
    {
      // Zrzuty wizualne (Chromium). Wzorce `-visual-linux` powstają WYŁĄCZNIE na Linuksie (WSL,
      // Docker albo artefakt `visual-results` z CI). Projekt nie wchodzi do `npm run e2e`
      // (lista projektów w package.json); uruchamia go `npm run e2e:visual` (w CI osobny krok).
      name: 'visual',
      testMatch: VISUAL,
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 390, height: 844 },
        deviceScaleFactor: 1,
        locale: 'pl-PL',
        timezoneId: 'Europe/Warsaw',
        reducedMotion: 'reduce',
      },
    },
  ],
  webServer: {
    command: 'npm run preview',
    url: 'http://localhost:4173',
    reuseExistingServer: !process.env['CI'],
  },
});

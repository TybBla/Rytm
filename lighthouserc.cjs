// Lighthouse CI (Ruling 26). Raporty zostają na dysku (upload.target: 'filesystem'), nic nie wychodzi z maszyny.
// Lighthouse 12+ nie ma kategorii PWA: instalowalność sprawdza e2e (manifest i SW).
// Lokalnie: CHROME_PATH wskazuje Chromium z Playwrighta (patrz README / raport Task 10).
module.exports = {
  ci: {
    collect: {
      staticDistDir: './dist',
      isSinglePageApplication: true,
      url: ['/', '/statystyki', '/notatki', '/fokus'],
      numberOfRuns: 3,
      settings: {
        // runner CI i kontener nie mają piaskownicy użytkownika; flagi nie zmieniają wyniku audytów
        chromeFlags: '--no-sandbox --headless=new',
      },
    },
    assert: {
      assertions: {
        'categories:accessibility': ['error', { minScore: 0.95 }],
        'categories:best-practices': ['error', { minScore: 0.9 }],
        'categories:performance': ['error', { minScore: 0.8 }],
        'cumulative-layout-shift': ['error', { maxNumericValue: 0.1 }],
        'largest-contentful-paint': ['warn', { maxNumericValue: 2500 }],
        'total-blocking-time': ['warn', { maxNumericValue: 300 }],
      },
    },
    upload: { target: 'filesystem', outputDir: '.lighthouseci' },
  },
};

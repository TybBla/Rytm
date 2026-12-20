import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { createDb, type RytmDB } from '@/data/db';
import { createRepositories, seedDefaults } from '@/data/repositories';
import { i18n, initI18n, resolveLanguage } from '@/i18n';
import { ErrorScreen } from '@/screens/ErrorScreen';
import { applySettingsToDocument } from './applySettings';
import { createFlushRegistry } from './flushRegistry';
import { DataContext, useSettings } from './hooks';

type Phase = 'loading' | 'ready' | 'error' | 'outdated';

/** Najdłuższe czekanie na haki opróżniania przed zamknięciem bazy (Ruling 15 etapu 1e). */
export const FLUSH_TIMEOUT_MS = 1000;

/** Utrzymuje `<html>` i język i18n zgodne z zapisanymi ustawieniami. */
function SettingsEffects() {
  const settings = useSettings();
  useEffect(() => {
    if (settings === undefined) return;
    const apply = (): void => {
      const lang = applySettingsToDocument(settings, document, navigator.languages);
      if (i18n.language !== lang) void i18n.changeLanguage(lang);
    };
    apply();
    if (settings.language !== 'system') return;
    window.addEventListener('languagechange', apply);
    return () => {
      window.removeEventListener('languagechange', apply);
    };
  }, [settings]);
  return null;
}

/** Ekran ładowania, gdy starsza karta wstrzymuje aktualizację schematu. */
function BlockedScreen() {
  const { t } = useTranslation();
  return (
    <main className="bg-paper text-ink flex min-h-dvh items-center justify-center p-6 text-center">
      <p role="status" className="max-w-prose">
        {t('errors.dbBlocked')}
      </p>
    </main>
  );
}

/**
 * Otwiera bazę, zakłada dane startowe, inicjalizuje i18n i dopiero wtedy renderuje dzieci.
 * Błąd pamięci → ekran z „Spróbuj ponownie”. `db` można wstrzyknąć (testy).
 * Własną instancję Dexie provider zamyka przy odmontowaniu i wymienia przy ponowieniu.
 */
export function DataProvider({ db: injected, children }: { db?: RytmDB; children: ReactNode }) {
  const [owned, setOwned] = useState<RytmDB | undefined>(() =>
    injected === undefined ? createDb() : undefined,
  );
  const [attempt, setAttempt] = useState(0);
  const [phase, setPhase] = useState<Phase>('loading');
  const [blocked, setBlocked] = useState(false);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  // jeden rejestr na życie providera — haki przeżywają ponowienie otwarcia bazy
  const [flush] = useState(createFlushRegistry);
  const db = injected ?? owned;
  const repos = useMemo(() => (db === undefined ? undefined : createRepositories(db)), [db]);

  useEffect(() => {
    if (db === undefined || repos === undefined) return;
    // Ponowny start efektu (StrictMode) anuluje zaplanowane zamknięcie własnej bazy.
    clearTimeout(closeTimer.current);
    let cancelled = false;
    let outdated = false;
    // Inna karta podnosi wersję schematu: zamykamy połączenie (inaczej jej aktualizacja
    // wisi), a użytkownik odświeża. Zwrócenie false wyłącza domyślną obsługę Dexie.
    // Przedtem haki opróżniania: `sync` (szkic awaryjny) od razu, `async` (zapis w toku do tego
    // połączenia) najwyżej FLUSH_TIMEOUT_MS — inaczej debounce w toku zginąłby z bazą.
    const onVersionChange = (): boolean => {
      outdated = true;
      const finish = (): void => {
        db.close();
        if (!cancelled) setPhase('outdated');
      };
      if (flush.size === 0) finish();
      else void flush.flushAll(FLUSH_TIMEOUT_MS).finally(finish);
      return false;
    };
    const onBlocked = (): void => {
      if (!cancelled) setBlocked(true);
    };
    db.on('versionchange', onVersionChange);
    db.on('blocked', onBlocked);
    const run = async (): Promise<void> => {
      try {
        // Język systemowy od razu: ekran „blocked” pojawia się, zanim ustawienia są wczytane.
        await initI18n(resolveLanguage('system', navigator.languages));
        if (injected !== undefined && attempt > 0) db.close();
        await db.open();
        await seedDefaults(db, Date.now(), Intl.DateTimeFormat().resolvedOptions().timeZone);
        const settings = await repos.settings.get();
        // Ustawienia na dokument przed pierwszym renderem — bez skoku układu.
        const lang =
          settings === undefined
            ? resolveLanguage('system', navigator.languages)
            : applySettingsToDocument(settings, document, navigator.languages);
        await initI18n(lang);
        // Prośba o trwałą pamięć bez czekania: Firefox pyta o zgodę i obietnica może nie
        // rozstrzygnąć się nigdy — start nie może od niej zależeć. Brak API lub odrzucenie
        // nie jest błędem.
        try {
          // cast: lib.dom deklaruje storage zawsze, ale starsze przeglądarki go nie mają
          const storage = navigator.storage as StorageManager | undefined;
          void storage?.persist().catch(() => undefined);
        } catch {
          // ignorujemy
        }
        // versionchange w trakcie startu: ekran „outdated” ma pierwszeństwo.
        if (!cancelled && !outdated) {
          setBlocked(false);
          setPhase('ready');
        }
      } catch {
        await initI18n(resolveLanguage('system', navigator.languages)).catch(() => undefined);
        if (!cancelled && !outdated) setPhase('error');
      }
    };
    void run();
    return () => {
      cancelled = true;
      db.on('versionchange').unsubscribe(onVersionChange);
      db.on('blocked').unsubscribe(onBlocked);
      if (injected === undefined)
        closeTimer.current = setTimeout(() => {
          db.close();
        }, 0);
    };
  }, [db, repos, injected, attempt, flush]);

  const value = useMemo(
    () => (db === undefined || repos === undefined ? undefined : { db, repos, flush }),
    [db, repos, flush],
  );

  if (phase === 'error') {
    return (
      <ErrorScreen
        kind="storage"
        onRetry={() => {
          setPhase('loading');
          setBlocked(false);
          if (injected === undefined) {
            // run() już się zakończył; zamykamy poprzednią instancję tu, bo timer z cleanupu
            // zostałby anulowany przez start nowego efektu.
            owned?.close();
            setOwned(createDb());
          }
          setAttempt((n) => n + 1);
        }}
      />
    );
  }
  if (phase === 'outdated') return <ErrorScreen kind="outdated" />;
  if (phase === 'loading' && blocked) return <BlockedScreen />;
  if (phase === 'loading' || value === undefined) return <div className="bg-paper min-h-dvh" />;
  return (
    <DataContext.Provider value={value}>
      <SettingsEffects />
      {children}
    </DataContext.Provider>
  );
}

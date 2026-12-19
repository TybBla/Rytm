import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { createDb, type RytmDB } from '@/data/db';
import { createRepositories, seedDefaults } from '@/data/repositories';
import { i18n, initI18n, resolveLanguage } from '@/i18n';
import { ErrorScreen } from '@/screens/ErrorScreen';
import { applySettingsToDocument } from './applySettings';
import { DataContext, useSettings } from './hooks';

type Phase = 'loading' | 'ready' | 'error';

/** Utrzymuje `<html>` i język i18n zgodne z zapisanymi ustawieniami. */
function SettingsEffects() {
  const settings = useSettings();
  useEffect(() => {
    if (settings === undefined) return;
    const lang = applySettingsToDocument(settings, document, navigator.languages);
    if (i18n.language !== lang) void i18n.changeLanguage(lang);
  }, [settings]);
  return null;
}

/**
 * Otwiera bazę, zakłada dane startowe, inicjalizuje i18n i dopiero wtedy renderuje dzieci.
 * Błąd pamięci → ekran z „Spróbuj ponownie”. `db` można wstrzyknąć (testy).
 */
export function DataProvider({ db: injected, children }: { db?: RytmDB; children: ReactNode }) {
  // Przy ponowieniu własna baza jest tworzona od nowa (świeża instancja po nieudanym otwarciu).
  const [attempt, setAttempt] = useState(0);
  const [phase, setPhase] = useState<Phase>('loading');
  const db = useMemo(
    () => injected ?? createDb(),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- attempt wymusza nową instancję przy ponowieniu
    [injected, attempt],
  );
  const repos = useMemo(() => createRepositories(db), [db]);

  useEffect(() => {
    let cancelled = false;
    const run = async (): Promise<void> => {
      try {
        if (injected !== undefined && attempt > 0) db.close();
        await db.open();
        await seedDefaults(db, Date.now(), Intl.DateTimeFormat().resolvedOptions().timeZone);
        const settings = await repos.settings.get();
        await initI18n(resolveLanguage(settings?.language ?? 'system', navigator.languages));
        // Prośba o trwałą pamięć; brak API lub odrzucenie nie jest błędem.
        try {
          // cast: lib.dom deklaruje storage zawsze, ale starsze przeglądarki go nie mają
          const storage = navigator.storage as StorageManager | undefined;
          await storage?.persist();
        } catch {
          // ignorujemy
        }
        if (!cancelled) setPhase('ready');
      } catch {
        await initI18n(resolveLanguage('system', navigator.languages)).catch(() => undefined);
        if (!cancelled) setPhase('error');
      }
    };
    void run();
    return () => {
      cancelled = true;
    };
  }, [db, repos, injected, attempt]);

  const value = useMemo(() => ({ db, repos }), [db, repos]);

  if (phase === 'loading') return <div className="bg-paper min-h-dvh" />;
  if (phase === 'error') {
    return (
      <ErrorScreen
        kind="storage"
        onRetry={() => {
          setPhase('loading');
          setAttempt((n) => n + 1);
        }}
      />
    );
  }
  return (
    <DataContext.Provider value={value}>
      <SettingsEffects />
      {children}
    </DataContext.Provider>
  );
}

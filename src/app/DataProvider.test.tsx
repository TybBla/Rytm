import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import Dexie from 'dexie';
import { StrictMode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createDb, RytmDB } from '@/data/db';
import * as repositories from '@/data/repositories';
import { pl } from '@/i18n';
import { DataProvider } from './DataProvider';
import { useActiveSession, useSettings } from './hooks';

let n = 0;
const freshDb = () => createDb('dp-test-' + String(n++));

function Probe() {
  const s = useSettings();
  return <p>{s === undefined ? 'wczytuję' : 'widok:' + s.listView}</p>;
}

beforeEach(() => {
  vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['pl-PL']);
});
afterEach(() => {
  vi.restoreAllMocks();
  Reflect.deleteProperty(navigator, 'storage');
});

describe('DataProvider', () => {
  it('renderuje dzieci, a useSettings zwraca zasiany rekord', async () => {
    render(
      <StrictMode>
        <DataProvider db={freshDb()}>
          <Probe />
        </DataProvider>
      </StrictMode>,
    );
    expect(await screen.findByText('widok:blocks')).toBeInTheDocument();
    expect(document.documentElement.dataset['textScale']).toBe('normal');
  });

  it('pokazuje ekran błędu i ponawia otwarcie po kliknięciu', async () => {
    const db = freshDb();
    const open = vi.spyOn(db, 'open').mockRejectedValueOnce(new Error('blocked'));
    render(
      <DataProvider db={db}>
        <Probe />
      </DataProvider>,
    );
    expect(await screen.findByText(pl.errors.storageTitle)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: pl.errors.retry }));
    expect(await screen.findByText('widok:blocks')).toBeInTheDocument();
    expect(open).toHaveBeenCalledTimes(2);
  });

  it('odrzucone navigator.storage.persist nie jest błędem', async () => {
    Object.defineProperty(navigator, 'storage', {
      configurable: true,
      value: { persist: () => Promise.reject(new Error('nie')) },
    });
    render(
      <DataProvider db={freshDb()}>
        <Probe />
      </DataProvider>,
    );
    expect(await screen.findByText('widok:blocks')).toBeInTheDocument();
  });

  it('błąd po otwarciu (seed) → ekran błędu, ponowienie działa', async () => {
    vi.spyOn(repositories, 'seedDefaults').mockRejectedValueOnce(new Error('seed'));
    render(
      <DataProvider db={freshDb()}>
        <Probe />
      </DataProvider>,
    );
    expect(await screen.findByText(pl.errors.storageTitle)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: pl.errors.retry }));
    expect(await screen.findByText('widok:blocks')).toBeInTheDocument();
  });

  it('ustawienia są na dokumencie już przy pierwszym renderze dzieci', async () => {
    const db = freshDb();
    await db.open();
    await repositories.seedDefaults(db, 1, 'Europe/Warsaw');
    await repositories.createRepositories(db).settings.update({ textScale: 'xlarge' }, 2);
    let seen: string | undefined;
    function First() {
      seen ??= document.documentElement.dataset['textScale'];
      return <p>dziecko</p>;
    }
    render(
      <DataProvider db={db}>
        <First />
      </DataProvider>,
    );
    expect(await screen.findByText('dziecko')).toBeInTheDocument();
    expect(seen).toBe('xlarge');
  });

  it('własna baza: działa bez wstrzyknięcia i useActiveSession zwraca null', async () => {
    function Active() {
      const a = useActiveSession();
      return <p>{a === undefined ? 'ładuję' : a === null ? 'brak sesji' : 'sesja'}</p>;
    }
    render(
      <StrictMode>
        <DataProvider>
          <Active />
        </DataProvider>
      </StrictMode>,
    );
    expect(await screen.findByText('brak sesji')).toBeInTheDocument();
  });

  it('własna baza: ponowienie zamyka poprzednią instancję i renderuje', async () => {
    vi.spyOn(repositories, 'seedDefaults').mockRejectedValueOnce(new Error('seed'));
    const close = vi.spyOn(RytmDB.prototype, 'close');
    render(
      <DataProvider>
        <Probe />
      </DataProvider>,
    );
    expect(await screen.findByText(pl.errors.storageTitle)).toBeInTheDocument();
    const firstCalls = close.mock.contexts.length;
    await userEvent.click(screen.getByRole('button', { name: pl.errors.retry }));
    expect(await screen.findByText('widok:blocks')).toBeInTheDocument();
    expect(close.mock.contexts.length).toBeGreaterThan(firstCalls);
    // pierwsza instancja (ta, która dostała błąd seed) została zamknięta
    expect(close.mock.contexts[firstCalls]).toBeInstanceOf(RytmDB);
  });

  it('versionchange z innej karty zamyka bazę i pokazuje ekran odświeżenia', async () => {
    const db = createDb('rytm-test-vc');
    render(
      <DataProvider db={db}>
        <Probe />
      </DataProvider>,
    );
    expect(await screen.findByText('widok:blocks')).toBeInTheDocument();

    const newer = new Dexie('rytm-test-vc');
    newer.version(3).stores({});
    const blocked = vi.fn();
    newer.on('blocked', blocked);
    await newer.open();

    expect(await screen.findByText(pl.errors.dbOutdatedTitle)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: pl.errors.reload })).toBeInTheDocument();
    expect(db.isOpen()).toBe(false);
    expect(blocked).not.toHaveBeenCalled();
    newer.close();
  });

  it('blocked pokazuje na ekranie ładowania prośbę o zamknięcie innych kart', async () => {
    // Stare połączenie bez obsługi versionchange blokuje otwarcie nowszego schematu.
    const holder = await new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open('rytm-test-blocked', 1);
      req.onsuccess = () => {
        resolve(req.result);
      };
      req.onerror = () => {
        reject(new Error('open'));
      };
    });
    render(
      <DataProvider db={createDb('rytm-test-blocked')}>
        <Probe />
      </DataProvider>,
    );
    expect(await screen.findByText(pl.errors.dbBlocked)).toBeInTheDocument();
    holder.close();
    expect(await screen.findByText('widok:blocks')).toBeInTheDocument();
  });

  it('blocked pokazuje polski tekst także przy pierwszej inicjalizacji i18n', async () => {
    vi.resetModules();
    const { DataProvider: FreshProvider } = await import('./DataProvider');
    const { createDb: freshCreateDb } = await import('@/data/db');
    const { pl: freshPl, i18n: freshI18n } = await import('@/i18n');
    const holder = await new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open('rytm-test-blocked-fresh', 1);
      req.onsuccess = () => {
        resolve(req.result);
      };
      req.onerror = () => {
        reject(new Error('open'));
      };
    });
    render(
      <FreshProvider db={freshCreateDb('rytm-test-blocked-fresh')}>
        <p>gotowe</p>
      </FreshProvider>,
    );
    expect(await screen.findByText(freshPl.errors.dbBlocked)).toBeInTheDocument();
    // Świeży moduł: i18n zainicjowane jeszcze przed otwarciem bazy, z językiem systemu.
    expect(freshI18n.isInitialized).toBe(true);
    expect(freshI18n.language).toBe('pl');
    holder.close();
    expect(await screen.findByText('gotowe')).toBeInTheDocument();
  });

  it('versionchange w trakcie startu pokazuje ekran odświeżenia, nie błąd pamięci', async () => {
    const db = createDb('rytm-test-vc-mid');
    let release: () => void = () => undefined;
    const gate = new Promise<void>((r) => {
      release = r;
    });
    const realOpen = db.open.bind(db);
    // Otwarcie kończy się, ale start czeka — seed trafi już na zamkniętą bazę.
    vi.spyOn(db, 'open').mockImplementation(() =>
      realOpen().then(async (opened) => {
        await gate;
        return opened;
      }),
    );
    render(
      <DataProvider db={db}>
        <Probe />
      </DataProvider>,
    );
    await vi.waitFor(() => {
      expect(db.isOpen()).toBe(true);
    });
    const newer = new Dexie('rytm-test-vc-mid');
    newer.version(3).stores({});
    await newer.open();
    release();
    expect(await screen.findByText(pl.errors.dbOutdatedTitle)).toBeInTheDocument();
    expect(screen.queryByText(pl.errors.storageTitle)).not.toBeInTheDocument();
    newer.close();
  });

  it('versionchange podczas persist() nie nadpisuje ekranu odświeżenia stanem ready', async () => {
    let release: () => void = () => undefined;
    const gate = new Promise<void>((r) => {
      release = r;
    });
    let persistCalled = false;
    Object.defineProperty(navigator, 'storage', {
      configurable: true,
      value: {
        persist: async () => {
          persistCalled = true;
          await gate;
          return true;
        },
      },
    });
    render(
      <DataProvider db={createDb('rytm-test-vc-persist')}>
        <Probe />
      </DataProvider>,
    );
    await vi.waitFor(() => {
      expect(persistCalled).toBe(true);
    });
    const newer = new Dexie('rytm-test-vc-persist');
    newer.version(3).stores({});
    await newer.open();
    release();
    expect(await screen.findByText(pl.errors.dbOutdatedTitle)).toBeInTheDocument();
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.getByText(pl.errors.dbOutdatedTitle)).toBeInTheDocument();
    newer.close();
  });
});

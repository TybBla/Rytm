import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { StrictMode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createDb } from '@/data/db';
import { pl } from '@/i18n';
import { DataProvider } from './DataProvider';
import { useSettings } from './hooks';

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
  vi.unstubAllGlobals();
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
    Reflect.deleteProperty(navigator, 'storage');
  });
});

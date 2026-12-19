import { act, render, screen } from '@testing-library/react';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { Toaster } from '@/components/ui/sonner';
import { initI18n, pl } from '@/i18n';

const sw = vi.hoisted(() => ({
  needRefresh: true,
  offlineReady: false,
  session: null as { status: string } | null | undefined,
  updateServiceWorker: vi.fn(),
}));

vi.mock('virtual:pwa-register/react', () => ({
  useRegisterSW: () => ({
    needRefresh: [sw.needRefresh, vi.fn()],
    offlineReady: [sw.offlineReady, vi.fn()],
    updateServiceWorker: sw.updateServiceWorker,
  }),
}));
vi.mock('@/app/hooks', () => ({ useActiveSession: () => sw.session }));

import { UpdatePrompt } from './UpdatePrompt';

function ui() {
  return (
    <>
      <Toaster />
      <UpdatePrompt />
    </>
  );
}

beforeAll(async () => {
  await initI18n('pl');
});

beforeEach(() => {
  sw.needRefresh = true;
  sw.offlineReady = false;
  sw.session = null;
  sw.updateServiceWorker.mockReset();
});

describe('UpdatePrompt', () => {
  it('bez sesji pokazuje przycisk aktualizacji, który odświeża aplikację', async () => {
    render(ui());
    const btn = await screen.findByRole('button', { name: pl.pwa.updateAction });
    act(() => {
      btn.click();
    });
    expect(sw.updateServiceWorker).toHaveBeenCalledWith(true);
  });

  it('przy sesji running nie pokazuje przycisku', async () => {
    sw.session = { status: 'running' };
    render(ui());
    await act(() => Promise.resolve());
    expect(screen.queryByRole('button', { name: pl.pwa.updateAction })).toBeNull();
  });

  it('podczas wczytywania sesji (undefined) jeszcze nie pokazuje', async () => {
    sw.session = undefined;
    render(ui());
    await act(() => Promise.resolve());
    expect(screen.queryByRole('button', { name: pl.pwa.updateAction })).toBeNull();
  });

  it('po zakończeniu sesji przycisk się pojawia', async () => {
    sw.session = { status: 'running' };
    const { rerender } = render(ui());
    await act(() => Promise.resolve());
    expect(screen.queryByRole('button', { name: pl.pwa.updateAction })).toBeNull();
    sw.session = null;
    rerender(ui());
    expect(await screen.findByRole('button', { name: pl.pwa.updateAction })).toBeInTheDocument();
  });

  it('offlineReady pokazuje jednorazowy toast', async () => {
    sw.needRefresh = false;
    sw.offlineReady = true;
    render(ui());
    expect(await screen.findByText(pl.pwa.offlineReady)).toBeInTheDocument();
  });
});

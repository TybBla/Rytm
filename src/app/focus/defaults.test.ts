import { beforeAll, describe, expect, it, vi } from 'vitest';
import { initI18n, pl } from '@/i18n';

const showNotification = vi.fn(() => Promise.resolve());

vi.mock('./notify', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./notify')>();
  return {
    ...actual,
    browserNotifierDeps: (lang: () => string) => ({
      permission: () => 'granted' as const,
      // cast: atrapa rejestracji — tylko `showNotification`
      getRegistration: () =>
        Promise.resolve({ showNotification } as unknown as ServiceWorkerRegistration),
      NotificationCtor: undefined,
      lang,
    }),
  };
});

beforeAll(async () => {
  await initI18n('pl');
});

describe('defaultNotifier', () => {
  it('teksty z i18n trafiają do showNotification', async () => {
    const { defaultNotifier } = await import('./defaults');
    const session: unknown = {};
    // cast: adapter nie czyta pól sesji
    defaultNotifier.sessionEnded(session as never);
    await vi.waitFor(() => {
      expect(showNotification).toHaveBeenCalledWith(
        pl.notify.sessionEndTitle,
        expect.objectContaining({ body: pl.notify.sessionEndBody, tag: 'rytm-session-end' }),
      );
    });
  });
});

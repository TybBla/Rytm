import SRC from '../../../public/notify-sw.js?raw';
import { describe, expect, it, vi } from 'vitest';

type Handler = (event: {
  notification: { close: () => void };
  waitUntil: (p: Promise<unknown>) => void;
}) => void;

interface FakeClient {
  url: string;
  focus: ReturnType<typeof vi.fn>;
  postMessage: ReturnType<typeof vi.fn>;
  navigate: ReturnType<typeof vi.fn>;
}

function client(url: string, focusFails = false): FakeClient {
  return {
    url,
    focus: vi.fn(() => (focusFails ? Promise.reject(new Error('x')) : Promise.resolve())),
    postMessage: vi.fn(),
    navigate: vi.fn(() => Promise.reject(new Error('nie powinno być wołane'))),
  };
}

async function click(clients: FakeClient[], scope = 'https://app.example/') {
  let handler: Handler | undefined;
  const matchAll = vi.fn(() => Promise.resolve(clients));
  const openWindow = vi.fn(() => Promise.resolve(null));
  const fakeSelf = {
    registration: { scope },
    clients: { matchAll, openWindow },
    addEventListener: (type: string, h: Handler) => {
      if (type === 'notificationclick') handler = h;
    },
  };
  // eslint-disable-next-line @typescript-eslint/no-implied-eval -- ładujemy zwykły skrypt SW z atrapą `self`
  const run = new Function('self', SRC) as (s: unknown) => void; // cast: Function bez typu wywołania
  run(fakeSelf);
  const close = vi.fn();
  let pending: Promise<unknown> = Promise.resolve();
  if (handler === undefined) throw new Error('brak handlera');
  handler({
    notification: { close },
    waitUntil: (p) => {
      pending = p;
    },
  });
  await pending;
  return { close, matchAll, openWindow };
}

describe('notify-sw.js', () => {
  it('zamyka powiadomienie i szuka też niekontrolowanych okien', async () => {
    const { close, matchAll } = await click([client('https://app.example/fokus')]);
    expect(close).toHaveBeenCalledOnce();
    expect(matchAll).toHaveBeenCalledWith({ type: 'window', includeUncontrolled: true });
  });
  it('okno na /fokus → tylko fokus, bez postMessage, bez navigate', async () => {
    const c = client('https://app.example/fokus?sesja=abc');
    const { openWindow } = await click([c]);
    expect(c.focus).toHaveBeenCalledOnce();
    expect(c.postMessage).not.toHaveBeenCalled();
    expect(c.navigate).not.toHaveBeenCalled();
    expect(openWindow).not.toHaveBeenCalled();
  });
  it('okno poza /fokus → fokus + postMessage rytm:navigate', async () => {
    const c = client('https://app.example/notatki');
    await click([c]);
    expect(c.focus).toHaveBeenCalledOnce();
    expect(c.postMessage).toHaveBeenCalledWith({ type: 'rytm:navigate', to: '/fokus' });
    expect(c.navigate).not.toHaveBeenCalled();
  });
  it('focus odrzucony → nadal prosi o przejście', async () => {
    const c = client('https://app.example/', true);
    await click([c]);
    expect(c.postMessage).toHaveBeenCalledOnce();
  });
  it('brak okna → openWindow z adresem względem scope', async () => {
    const { openWindow } = await click([], 'https://app.example/sub/');
    expect(openWindow).toHaveBeenCalledWith('https://app.example/sub/fokus');
  });
});

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ChannelBus, FakeLockCore } from '@/test/fakeTabApis';
import type { TabCoordinator } from '@/app/focus/tabCoordinator';
import { acquireNote, createNoteCoordinator, noteLockName } from './noteCoordinator';
import { createNoteSaver } from './noteSaver';

let core: FakeLockCore;
let bus: ChannelBus;
const made: TabCoordinator[] = [];

beforeEach(() => {
  vi.useFakeTimers();
  core = new FakeLockCore();
  bus = new ChannelBus();
});
afterEach(() => {
  for (const c of made.splice(0)) c.close();
  vi.useRealTimers();
});

/** `'none'` = przeglądarka bez Web Locks (parametr domyślny nie przyjmie `undefined`). */
function tab(noteId: string, tabId: string, lockMode: 'fake' | 'none' = 'fake') {
  const locks = lockMode === 'none' ? undefined : core.client();
  const c = createNoteCoordinator(noteId, { locks, openChannel: bus.open, tabId, setTimeout });
  made.push(c);
  return { c, locks };
}

describe('createNoteCoordinator', () => {
  it('nazwa blokady i kanału rytm-note:<id>', async () => {
    expect(noteLockName('n1')).toBe('rytm-note:n1');
    const a = tab('n1', 'A');
    expect(await a.c.tryAcquire()).toBe(true);
    expect(core.holder('rytm-note:n1')).toBe(a.locks);
    expect(bus.openCount('rytm-note:n1')).toBe(1);
  });

  it('dwie notatki w dwóch kartach → obie edytowalne; ta sama → jedna', async () => {
    expect(await tab('n1', 'A').c.tryAcquire()).toBe(true);
    expect(await tab('n2', 'B').c.tryAcquire()).toBe(true);
    expect(await tab('n1', 'C').c.tryAcquire()).toBe(false);
  });

  it('domyślne zależności z globali (bez navigator.locks w node) → bez blokad', () => {
    const c = createNoteCoordinator('n1');
    made.push(c);
    expect(c.tabId).not.toBe('');
    expect(c.usesLocks).toBe('locks' in navigator);
  });

  it('onLost → flushSync właściciela (szkic) zanim nowa karta dostanie blokadę', async () => {
    const a = tab('n1', 'A');
    const b = tab('n1', 'B');
    await a.c.tryAcquire();
    const order: string[] = [];
    let text = 'Treść A';
    const saver = createNoteSaver({
      read: () => ({
        title: 'Notatka A',
        doc: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text }] }] },
        status: 'seedling',
      }),
      persist: () => {
        order.push('persist');
        return Promise.resolve();
      },
      isComposing: () => false,
      writeDraft: () => {
        order.push('draft:' + String(core.holder('rytm-note:n1') === a.locks));
        return true;
      },
      clearDraft: () => undefined,
      onState: () => undefined,
      setTimeout,
      clearTimeout,
    });
    saver.markSaved({
      title: 'Notatka A',
      doc: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text }] }] },
      status: 'seedling',
    });
    text = 'Treść B';
    saver.change();
    a.c.onLost(() => {
      saver.flushSync();
      order.push('readonly');
    });
    expect(await b.c.takeOver()).toBe('handoff');
    // szkic powstał, gdy A jeszcze trzymała blokadę; zapis do bazy ruszył przed przejściem w odczyt
    expect(order).toEqual(['draft:true', 'persist', 'readonly']);
    await saver.dispose();
  });
});

describe('acquireNote', () => {
  it('z Web Locks: tryAcquire (wolna → true, zajęta → false, bez kradzieży)', async () => {
    const a = tab('n1', 'A');
    const b = tab('n1', 'B');
    const lost = vi.fn();
    a.c.onLost(lost);
    expect(await acquireNote(a.c)).toBe(true);
    expect(await acquireNote(b.c)).toBe(false);
    expect(lost).not.toHaveBeenCalled();
  });

  it('bez Web Locks: takeOver przy montowaniu → najnowsza karta wygrywa, starsza onLost', async () => {
    const a = tab('n1', 'A', 'none');
    const b = tab('n1', 'B', 'none');
    const lost = vi.fn();
    a.c.onLost(lost);
    const first = acquireNote(a.c); // sama karta: nikt nie odpowiada → po czasie przejęcia
    await vi.advanceTimersByTimeAsync(3000);
    expect(await first).toBe(true);
    expect(await acquireNote(b.c)).toBe(true); // żywa A oddaje od razu (handoff)
    expect(lost).toHaveBeenCalledTimes(1);
  });

  it('bez Web Locks i bez kanału → od razu true (nikogo nie da się powiadomić)', async () => {
    const c = createNoteCoordinator('n1', {
      locks: undefined,
      openChannel: undefined,
      tabId: 'A',
      setTimeout,
    });
    made.push(c);
    expect(await acquireNote(c)).toBe(true);
  });

  it('bez Web Locks i bez odpowiedzi → po czasie stolen, nadal true', async () => {
    const a = tab('n1', 'A', 'none');
    let result: boolean | null = null;
    void acquireNote(a.c).then((r) => (result = r));
    await vi.advanceTimersByTimeAsync(3000);
    expect(result).toBe(true);
  });

  it('zamknięty koordynator → false, bez wyjątku', async () => {
    const a = tab('n1', 'A', 'none');
    a.c.close();
    expect(await acquireNote(a.c)).toBe(false);
  });
});

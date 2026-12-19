import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { NoteDoc } from '@/domain/noteDoc';
import {
  DEBOUNCE_MS,
  MAX_WAIT_MS,
  RETRY_MS,
  bindPageLifecycle,
  createNoteSaver,
  type NoteSaver,
  type NoteSnapshot,
  type SaveState,
} from './noteSaver';

const docOf = (text: string): NoteDoc => ({
  type: 'doc',
  content: [{ type: 'paragraph', content: [{ type: 'text', text }] }],
});

interface Deferred {
  resolve: () => void;
  reject: (e: unknown) => void;
}

/** Edytor + zależności zapisu; `persist` domyślnie rozwiązuje się od razu. */
function setup(initial = 'Treść A', onStateHook?: (s: SaveState) => void) {
  const editor = {
    title: 'Notatka A',
    text: initial,
    status: 'seedling' as const,
    composing: false,
  };
  const read = vi.fn((): NoteSnapshot => ({
    title: editor.title,
    doc: docOf(editor.text),
    status: editor.status,
  }));
  const saved: NoteSnapshot[] = [];
  let active = 0;
  let maxActive = 0;
  const pending: Deferred[] = [];
  let mode: 'instant' | 'manual' | 'fail' = 'instant';
  const persist = vi.fn(async (s: NoteSnapshot): Promise<void> => {
    active += 1;
    maxActive = Math.max(maxActive, active);
    try {
      if (mode === 'fail') throw new Error('zapis nieudany');
      if (mode === 'manual') {
        await new Promise<void>((resolve, reject) => {
          pending.push({ resolve, reject });
        });
      }
      saved.push(s);
    } finally {
      active -= 1;
    }
  });
  const writeDraft = vi.fn<(s: NoteSnapshot) => boolean>(() => true);
  const clearDraft = vi.fn<() => void>();
  const states: SaveState[] = [];
  const saver = createNoteSaver({
    read,
    persist,
    isComposing: () => editor.composing,
    writeDraft,
    clearDraft,
    onState: (s) => {
      states.push(s);
      onStateHook?.(s);
    },
    setTimeout,
    clearTimeout,
  });
  return {
    editor,
    saver,
    read,
    persist,
    writeDraft,
    clearDraft,
    states,
    saved,
    pending,
    maxActive: () => maxActive,
    setMode: (m: typeof mode) => {
      mode = m;
    },
    type: (text: string) => {
      editor.text = text;
      saver.change();
    },
  };
}

const savers: NoteSaver[] = [];
const track = <T extends { saver: NoteSaver }>(t: T): T => {
  savers.push(t.saver);
  return t;
};

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(async () => {
  for (const s of savers.splice(0)) await s.dispose().catch(() => undefined);
  vi.useRealTimers();
});

describe('stałe', () => {
  it('wartości z Ruling 10', () => {
    expect(DEBOUNCE_MS).toBe(800);
    expect(MAX_WAIT_MS).toBe(5000);
    expect(RETRY_MS).toEqual([1000, 3000, 10000]);
  });
});

describe('createNoteSaver', () => {
  it('5 zmian co 200 ms → jeden zapis 800 ms po ostatniej', async () => {
    const t = track(setup());
    t.saver.markSaved(t.read());
    for (let i = 0; i < 5; i++) {
      t.type('Treść ' + String(i));
      expect(t.saver.state).toBe('dirty');
      await vi.advanceTimersByTimeAsync(200);
    }
    // ostatnia zmiana 200 ms temu
    await vi.advanceTimersByTimeAsync(DEBOUNCE_MS - 200 - 1);
    expect(t.persist).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(t.persist).toHaveBeenCalledTimes(1);
    expect(t.saved[0]?.doc).toEqual(docOf('Treść 4'));
    expect(t.saver.state).toBe('saved');
    expect(t.states).toEqual(['dirty', 'saving', 'saved']);
  });

  it('migawka czytana dopiero w chwili zapisu', async () => {
    const t = track(setup());
    t.saver.markSaved(t.read());
    t.read.mockClear();
    t.type('Treść B');
    expect(t.read).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(DEBOUNCE_MS);
    expect(t.read).toHaveBeenCalledTimes(1);
  });

  it('ciągłe pisanie co 300 ms przez 12 s → żadna zmiana nie czeka na zapis dłużej niż 5 s', async () => {
    const t = track(setup());
    t.saver.markSaved(t.read());
    const at: number[] = [];
    t.persist.mockImplementation(() => {
      at.push(Date.now());
      return Promise.resolve();
    });
    const changes: number[] = [];
    for (let ms = 0; ms < 12_000; ms += 300) {
      changes.push(Date.now());
      t.type('Treść ' + String(ms));
      await vi.advanceTimersByTimeAsync(300);
    }
    const duringTyping = at.length;
    expect(duringTyping).toBeGreaterThanOrEqual(2);
    await vi.advanceTimersByTimeAsync(DEBOUNCE_MS);
    for (const c of changes) {
      const next = at.find((a) => a >= c);
      expect(next).toBeDefined();
      expect((next ?? Infinity) - c).toBeLessThanOrEqual(MAX_WAIT_MS);
    }
    expect(t.persist.mock.calls.at(-1)?.[0].doc).toEqual(docOf('Treść 11700'));
  });

  it('kompozycja przy odpaleniu timera → bez zapisu; compositionEnd → zapis po debounce', async () => {
    const t = track(setup());
    t.saver.markSaved(t.read());
    t.editor.composing = true;
    t.type('Treść B');
    await vi.advanceTimersByTimeAsync(MAX_WAIT_MS * 2);
    expect(t.persist).not.toHaveBeenCalled();
    expect(t.saver.state).toBe('dirty');
    t.editor.composing = false;
    t.saver.compositionEnd();
    await vi.advanceTimersByTimeAsync(DEBOUNCE_MS - 1);
    expect(t.persist).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(t.persist).toHaveBeenCalledTimes(1);
  });

  it('compositionEnd bez odłożonego zapisu nic nie planuje', async () => {
    const t = track(setup());
    t.saver.markSaved(t.read());
    t.saver.compositionEnd();
    expect(vi.getTimerCount()).toBe(0);
    await vi.advanceTimersByTimeAsync(DEBOUNCE_MS);
    expect(t.persist).not.toHaveBeenCalled();
  });

  it('flushSync w trakcie kompozycji → szkic od razu i zapis', async () => {
    const t = track(setup());
    t.saver.markSaved(t.read());
    t.editor.composing = true;
    t.type('Treść B');
    t.saver.flushSync();
    expect(t.writeDraft).toHaveBeenCalledTimes(1);
    expect(t.writeDraft.mock.calls[0]?.[0].doc).toEqual(docOf('Treść B'));
    await vi.advanceTimersByTimeAsync(0);
    expect(t.persist).toHaveBeenCalledTimes(1);
    expect(t.saver.state).toBe('saved');
    expect(t.clearDraft).toHaveBeenCalledTimes(1);
  });

  it('flushSync bez niezapisanych zmian → bez szkicu i bez zapisu', async () => {
    const t = track(setup());
    t.saver.markSaved(t.read());
    t.saver.flushSync();
    await vi.advanceTimersByTimeAsync(0);
    expect(t.writeDraft).not.toHaveBeenCalled();
    expect(t.persist).not.toHaveBeenCalled();
  });

  it('zmiana w trakcie zapisu → drugi zapis po pierwszym, z nową migawką; nigdy dwa naraz', async () => {
    const t = track(setup());
    t.saver.markSaved(t.read());
    t.setMode('manual');
    t.type('Treść B');
    await vi.advanceTimersByTimeAsync(DEBOUNCE_MS);
    expect(t.persist).toHaveBeenCalledTimes(1);
    expect(t.saver.state).toBe('saving');
    t.type('Treść C');
    void t.saver.flush();
    await vi.advanceTimersByTimeAsync(DEBOUNCE_MS + MAX_WAIT_MS);
    expect(t.persist).toHaveBeenCalledTimes(1);
    t.pending.shift()?.resolve();
    await vi.advanceTimersByTimeAsync(0);
    expect(t.persist).toHaveBeenCalledTimes(2);
    expect(t.persist.mock.calls[1]?.[0].doc).toEqual(docOf('Treść C'));
    t.pending.shift()?.resolve();
    await vi.advanceTimersByTimeAsync(0);
    expect(t.maxActive()).toBe(1);
    expect(t.saver.state).toBe('saved');
  });

  it('równoległe flush() w trakcie zapisu → jeden kolejny zapis', async () => {
    const t = track(setup());
    t.saver.markSaved(t.read());
    t.setMode('manual');
    t.type('Treść B');
    const first = t.saver.flush();
    t.type('Treść C');
    const a = t.saver.flush();
    const b = t.saver.flush();
    expect(a).toBe(b);
    t.pending.shift()?.resolve();
    await vi.advanceTimersByTimeAsync(0);
    t.pending.shift()?.resolve();
    await Promise.all([first, a, b]);
    expect(t.persist).toHaveBeenCalledTimes(2);
  });

  it('migawka równa zapisanej po markSaved → bez zapisu, stan saved', async () => {
    const t = track(setup());
    t.saver.markSaved(t.read());
    t.saver.change();
    expect(t.saver.state).toBe('dirty');
    await vi.advanceTimersByTimeAsync(DEBOUNCE_MS);
    expect(t.persist).not.toHaveBeenCalled();
    expect(t.saver.state).toBe('saved');
  });

  it('błąd zapisu → error, szkic raz, ponowienia po 1000, 3000, 10000 ms; sukces → saved i usunięcie szkicu', async () => {
    const t = track(setup());
    t.saver.markSaved(t.read());
    t.setMode('fail');
    t.type('Treść B');
    await vi.advanceTimersByTimeAsync(DEBOUNCE_MS);
    expect(t.persist).toHaveBeenCalledTimes(1);
    expect(t.saver.state).toBe('error');
    expect(t.writeDraft).toHaveBeenCalledTimes(1);
    expect(t.writeDraft.mock.calls[0]?.[0].doc).toEqual(docOf('Treść B'));

    await vi.advanceTimersByTimeAsync(RETRY_MS[0] - 1);
    expect(t.persist).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(t.persist).toHaveBeenCalledTimes(2);

    await vi.advanceTimersByTimeAsync(RETRY_MS[1] - 1);
    expect(t.persist).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(1);
    expect(t.persist).toHaveBeenCalledTimes(3);

    await vi.advanceTimersByTimeAsync(RETRY_MS[2] - 1);
    expect(t.persist).toHaveBeenCalledTimes(3);
    await vi.advanceTimersByTimeAsync(1);
    expect(t.persist).toHaveBeenCalledTimes(4);
    // potem co 10 s
    await vi.advanceTimersByTimeAsync(10_000);
    expect(t.persist).toHaveBeenCalledTimes(5);
    expect(t.writeDraft).toHaveBeenCalledTimes(1);
    expect(t.clearDraft).not.toHaveBeenCalled();
    expect(t.saver.state).toBe('error');

    t.setMode('instant');
    await vi.advanceTimersByTimeAsync(10_000);
    expect(t.persist).toHaveBeenCalledTimes(6);
    expect(t.saver.state).toBe('saved');
    expect(t.clearDraft).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('błąd, potem nowa zmiana → stan error do udanego zapisu, szkic z nową migawką', async () => {
    const t = track(setup());
    t.saver.markSaved(t.read());
    t.setMode('fail');
    t.type('Treść B');
    await vi.advanceTimersByTimeAsync(DEBOUNCE_MS);
    t.type('Treść C');
    expect(t.saver.state).toBe('error');
    await vi.advanceTimersByTimeAsync(DEBOUNCE_MS);
    expect(t.writeDraft).toHaveBeenCalledTimes(2);
    expect(t.writeDraft.mock.calls[1]?.[0].doc).toEqual(docOf('Treść C'));
    t.setMode('instant');
    // druga porażka z rzędu → następne ponowienie po RETRY_MS[1]
    await vi.advanceTimersByTimeAsync(RETRY_MS[1]);
    expect(t.saver.state).toBe('saved');
    expect(t.saved.at(-1)?.doc).toEqual(docOf('Treść C'));
    expect(t.clearDraft).toHaveBeenCalledTimes(1);
  });

  it('szkic nie jest usuwany, gdy w trakcie zapisu doszła zmiana zapisana w szkicu', async () => {
    const t = track(setup());
    t.saver.markSaved(t.read());
    t.setMode('manual');
    t.type('Treść B');
    void t.saver.flush();
    t.type('Treść C');
    t.saver.flushSync(); // ukrycie karty: szkic z „Treść C”
    expect(t.writeDraft.mock.calls.at(-1)?.[0].doc).toEqual(docOf('Treść C'));
    t.pending.shift()?.resolve(); // zapisana „Treść B”
    await vi.advanceTimersByTimeAsync(0);
    expect(t.clearDraft).not.toHaveBeenCalled();
    expect(t.persist).toHaveBeenCalledTimes(2);
    t.pending.shift()?.resolve(); // zapisana „Treść C”
    await vi.advanceTimersByTimeAsync(0);
    expect(t.clearDraft).toHaveBeenCalledTimes(1);
  });

  it('bez napisanego szkicu udany zapis nie woła clearDraft', async () => {
    const t = track(setup());
    t.saver.markSaved(t.read());
    t.type('Treść B');
    await vi.advanceTimersByTimeAsync(DEBOUNCE_MS);
    expect(t.persist).toHaveBeenCalledTimes(1);
    expect(t.clearDraft).not.toHaveBeenCalled();
  });

  it('dispose przy dirty → zapis przed rozwiązaniem; potem brak timerów i zmiany ignorowane', async () => {
    const t = setup();
    t.saver.markSaved(t.read());
    t.type('Treść B');
    expect(vi.getTimerCount()).toBeGreaterThan(0);
    await t.saver.dispose();
    expect(t.persist).toHaveBeenCalledTimes(1);
    expect(t.saved[0]?.doc).toEqual(docOf('Treść B'));
    expect(vi.getTimerCount()).toBe(0);
    t.type('Treść C');
    expect(vi.getTimerCount()).toBe(0);
    await vi.advanceTimersByTimeAsync(MAX_WAIT_MS);
    expect(t.persist).toHaveBeenCalledTimes(1);
  });

  it('dispose przy nieudanym zapisie → szkic zostaje, brak timerów ponowienia', async () => {
    const t = setup();
    t.saver.markSaved(t.read());
    t.setMode('fail');
    t.type('Treść B');
    await t.saver.dispose();
    expect(t.writeDraft).toHaveBeenCalledTimes(1);
    expect(t.clearDraft).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
    expect(t.saver.state).toBe('error');
  });

  it('wyjątek z read lub writeDraft nie wychodzi z flushSync ani z flush', async () => {
    const t = track(setup());
    t.saver.markSaved(t.read());
    t.type('Treść B');
    t.writeDraft.mockImplementation(() => {
      throw new Error('limit pamięci');
    });
    expect(() => {
      t.saver.flushSync();
    }).not.toThrow();
    await vi.advanceTimersByTimeAsync(0);
    expect(t.persist).toHaveBeenCalledTimes(1);
    t.read.mockImplementation(() => {
      throw new Error('edytor zniszczony');
    });
    t.saver.change();
    await expect(t.saver.flush()).resolves.toBeUndefined();
    expect(t.saver.state).toBe('error');
  });
});

describe('createNoteSaver: poprawki przeglądu', () => {
  it('nieudany starszy zapis nie nadpisuje nowszego szkicu z flushSync', async () => {
    const t = track(setup());
    t.saver.markSaved(t.read());
    t.setMode('manual');
    t.type('Treść A2');
    void t.saver.flush(); // zapis „A2” w toku
    t.type('Treść B');
    t.saver.flushSync(); // szkic „B”, zapis „B” w kolejce
    expect(t.writeDraft.mock.calls.at(-1)?.[0].doc).toEqual(docOf('Treść B'));
    t.pending.shift()?.reject(new Error('zapis nieudany')); // „A2” odrzucony
    await vi.advanceTimersByTimeAsync(0);
    expect(t.writeDraft).toHaveBeenCalledTimes(1);
    expect(t.writeDraft.mock.calls.at(-1)?.[0].doc).toEqual(docOf('Treść B'));
    t.pending.shift()?.resolve(); // „B” zapisany
    await vi.advanceTimersByTimeAsync(0);
    expect(t.saved.at(-1)?.doc).toEqual(docOf('Treść B'));
    expect(t.clearDraft).toHaveBeenCalledTimes(1);
  });

  it('nieudany zapis bez szkicu → szkic bieżącego stanu edytora (nowszego niż migawka)', async () => {
    const t = track(setup());
    t.saver.markSaved(t.read());
    t.setMode('manual');
    t.type('Treść A2');
    void t.saver.flush();
    t.type('Treść B'); // bez flushSync
    t.pending.shift()?.reject(new Error('zapis nieudany'));
    await vi.advanceTimersByTimeAsync(0);
    expect(t.writeDraft).toHaveBeenCalledTimes(1);
    expect(t.writeDraft.mock.calls[0]?.[0].doc).toEqual(docOf('Treść B'));
    t.setMode('instant');
  });

  it('odrzucony persist (np. notatka usunięta) → szkic zostaje, stan error', async () => {
    const t = track(setup());
    t.saver.markSaved(t.read());
    t.persist.mockRejectedValue(new Error('deleted'));
    t.type('Treść B');
    t.saver.flushSync();
    await vi.advanceTimersByTimeAsync(0);
    expect(t.writeDraft).toHaveBeenCalledTimes(1);
    expect(t.clearDraft).not.toHaveBeenCalled();
    expect(t.saver.state).toBe('error');
  });

  it('markSaved w trakcie zapisu → kończący się zapis nie zmienia bazy porównania ani stanu', async () => {
    const t = track(setup());
    t.saver.markSaved(t.read());
    t.setMode('manual');
    t.type('Treść B');
    void t.saver.flush();
    t.editor.text = 'Treść C';
    t.saver.markSaved(t.read()); // np. przywrócenie: w bazie jest „C”
    t.pending.shift()?.resolve(); // spóźnione „B”
    await vi.advanceTimersByTimeAsync(0);
    expect(t.saver.state).toBe('saved');
    t.saver.change(); // bez zmiany treści względem „C”
    await vi.advanceTimersByTimeAsync(DEBOUNCE_MS);
    expect(t.persist).toHaveBeenCalledTimes(1);
  });

  it('writeDraft → false (limit pamięci) nie jest zapamiętany jako szkic; następna okazja próbuje znowu', async () => {
    const t = track(setup());
    t.saver.markSaved(t.read());
    t.writeDraft.mockReturnValue(false);
    t.setMode('fail');
    t.type('Treść B');
    await vi.advanceTimersByTimeAsync(DEBOUNCE_MS);
    expect(t.writeDraft).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(RETRY_MS[0]);
    expect(t.writeDraft).toHaveBeenCalledTimes(2);
    t.writeDraft.mockReturnValue(true);
    await vi.advanceTimersByTimeAsync(RETRY_MS[1]);
    expect(t.writeDraft).toHaveBeenCalledTimes(3);
    await vi.advanceTimersByTimeAsync(RETRY_MS[2]);
    expect(t.writeDraft).toHaveBeenCalledTimes(3);
  });

  it('rzucający słuchacz onState nie blokuje kolejki zapisów', async () => {
    const t = track(
      setup('Treść A', () => {
        throw new Error('słuchacz');
      }),
    );
    t.saver.markSaved(t.read());
    t.type('Treść B');
    await expect(t.saver.flush()).resolves.toBeUndefined();
    t.type('Treść C');
    await expect(t.saver.flush()).resolves.toBeUndefined();
    expect(t.persist).toHaveBeenCalledTimes(2);
    expect(t.saver.state).toBe('saved');
  });

  it('dispose przy niezapisanych zmianach → szkic synchronicznie przed końcem zapisu, usunięty po zapisie', async () => {
    const t = setup();
    t.saver.markSaved(t.read());
    t.setMode('manual');
    t.type('Treść B');
    const disposing = t.saver.dispose();
    // jeszcze w tym samym wywołaniu: szkic jest, zapis do bazy w toku
    expect(t.writeDraft).toHaveBeenCalledTimes(1);
    expect(t.writeDraft.mock.calls[0]?.[0].doc).toEqual(docOf('Treść B'));
    expect(t.clearDraft).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(0);
    expect(t.persist).toHaveBeenCalledTimes(1);
    expect(t.writeDraft.mock.invocationCallOrder[0]).toBeLessThan(
      t.persist.mock.invocationCallOrder[0] ?? 0,
    );
    t.pending.shift()?.resolve();
    await disposing;
    expect(t.clearDraft).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('dispose bez niezapisanych zmian → bez szkicu', async () => {
    const t = setup();
    t.saver.markSaved(t.read());
    await t.saver.dispose();
    expect(t.writeDraft).not.toHaveBeenCalled();
    expect(t.persist).not.toHaveBeenCalled();
  });

  it('po dispose flush i flushSync nic nie robią', async () => {
    const t = setup();
    t.saver.markSaved(t.read());
    await t.saver.dispose();
    t.editor.text = 'Treść B'; // np. edytor jeszcze żyje
    t.saver.flushSync();
    await t.saver.flush();
    expect(t.writeDraft).not.toHaveBeenCalled();
    expect(t.persist).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe('bindPageLifecycle', () => {
  function page() {
    const win = new EventTarget();
    const visibility: { visibilityState: DocumentVisibilityState } = { visibilityState: 'visible' };
    const doc = Object.assign(new EventTarget(), visibility);
    return { win, doc };
  }

  it('visibilitychange→hidden i pagehide → szkic synchronicznie, potem zapis', async () => {
    const t = track(setup());
    t.saver.markSaved(t.read());
    const p = page();
    const unbind = bindPageLifecycle(t.saver, p.win, p.doc);
    t.type('Treść B');
    p.doc.visibilityState = 'hidden';
    p.doc.dispatchEvent(new Event('visibilitychange'));
    expect(t.writeDraft).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(0);
    expect(t.persist).toHaveBeenCalledTimes(1);
    // szkic (synchronicznie) przed zapisem do bazy
    expect(t.writeDraft.mock.invocationCallOrder[0]).toBeLessThan(
      t.persist.mock.invocationCallOrder[0] ?? 0,
    );

    t.type('Treść C');
    p.win.dispatchEvent(new Event('pagehide'));
    expect(t.writeDraft).toHaveBeenCalledTimes(2);
    expect(t.writeDraft.mock.calls[1]?.[0].doc).toEqual(docOf('Treść C'));
    await vi.advanceTimersByTimeAsync(0);
    expect(t.persist).toHaveBeenCalledTimes(2);
    unbind();
  });

  it('visibilitychange→visible nic nie robi; po odpięciu zdarzenia są ignorowane', () => {
    const t = track(setup());
    t.saver.markSaved(t.read());
    const p = page();
    const unbind = bindPageLifecycle(t.saver, p.win, p.doc);
    t.type('Treść B');
    p.doc.dispatchEvent(new Event('visibilitychange'));
    expect(t.writeDraft).not.toHaveBeenCalled();
    unbind();
    p.win.dispatchEvent(new Event('pagehide'));
    p.doc.visibilityState = 'hidden';
    p.doc.dispatchEvent(new Event('visibilitychange'));
    expect(t.writeDraft).not.toHaveBeenCalled();
  });
});

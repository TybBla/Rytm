import { act, fireEvent, render, screen } from '@testing-library/react';
import { useRef } from 'react';
import { createMemoryRouter, RouterProvider, useLocation } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetFocusStore, useFocusStore } from './focus/store';
import { TAB_PATHS, tabDirection, tabIndexOf, tabSectionOf } from './tabOrder';
import { isDialogOpen, isSwipeBlockedTarget, useTabSwipe } from './useTabSwipe';

// cast: atrapa sesji — hook sprawdza tylko, czy jest (null = brak, undefined = wczytuję)
const state = vi.hoisted(() => ({ session: null as { status: string } | null | undefined }));
vi.mock('./hooks', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./hooks')>()),
  useActiveSession: () => state.session,
}));

function Harness() {
  const ref = useRef<HTMLElement>(null);
  const { enabled } = useTabSwipe(ref);
  const { pathname } = useLocation();
  return (
    <main ref={ref} data-testid="main" data-enabled={String(enabled)}>
      <p data-testid="path">{pathname}</p>
      <div data-testid="plain">treść</div>
      <div data-no-swipe="" data-testid="noswipe">
        <span data-testid="noswipe-child">dzień</span>
      </div>
      <div contentEditable suppressContentEditableWarning data-testid="editable">
        tekst
      </div>
      <input aria-label="pole" data-testid="input" />
      <div data-testid="scroller" style={{ overflowX: 'auto' }}>
        <span data-testid="scroller-child">pasek</span>
      </div>
    </main>
  );
}

function renderAt(url: string) {
  const router = createMemoryRouter([{ path: '*', element: <Harness /> }], {
    initialEntries: [url],
  });
  render(<RouterProvider router={router} />);
  return router;
}

const path = () => screen.getByTestId('path').textContent;

let nextId = 1;
interface SwipeOpts {
  from?: { x: number; y: number };
  dx: number;
  dy?: number;
  pointerType?: string;
  target?: HTMLElement;
}
function swipe({
  from = { x: 200, y: 300 },
  dx,
  dy = 0,
  pointerType = 'touch',
  target,
}: SwipeOpts) {
  const el = target ?? screen.getByTestId('plain');
  const pointerId = nextId++;
  const base = { pointerId, pointerType, bubbles: true };
  fireEvent.pointerDown(el, { ...base, clientX: from.x, clientY: from.y });
  fireEvent.pointerMove(el, { ...base, clientX: from.x + dx / 2, clientY: from.y + dy / 2 });
  fireEvent.pointerMove(el, { ...base, clientX: from.x + dx, clientY: from.y + dy });
  fireEvent.pointerUp(el, { ...base, clientX: from.x + dx, clientY: from.y + dy });
}

function setWidth(w: number) {
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: w });
}

beforeEach(() => {
  state.session = null;
  resetFocusStore();
  setWidth(390);
  // gest bez animacji — zmiana zakładki od razu po puszczeniu
  document.documentElement.dataset['calm'] = 'true';
});

afterEach(() => {
  delete document.documentElement.dataset['calm'];
  document.getSelection()?.removeAllRanges();
});

describe('tabOrder', () => {
  it('tabIndexOf tylko dla dokładnych ścieżek zakładek', () => {
    expect(TAB_PATHS.map((p) => tabIndexOf(p))).toEqual([0, 1, 2, 3, 4]);
    expect(tabIndexOf('/notatki/')).toBe(2);
    expect(tabIndexOf('/notatki/abc')).toBeNull();
    expect(tabIndexOf('/notatki/abc/druk')).toBeNull();
    expect(tabIndexOf('/nie-ma-tego')).toBeNull();
  });

  it('tabSectionOf i kierunek animacji', () => {
    expect(tabSectionOf('/notatki/abc')).toBe(2);
    expect(tabSectionOf('/nie-ma-tego')).toBeNull();
    expect(tabDirection('/', 2)).toBe('forward');
    expect(tabDirection('/ustawienia', 0)).toBe('back');
    expect(tabDirection('/notatki/abc', 2)).toBe('back');
    expect(tabDirection('/nie-ma-tego', 0)).toBe('forward');
  });
});

describe('useTabSwipe: zmiana zakładki', () => {
  it('palec w lewo na Dziś → Fokus, w prawo → z powrotem', () => {
    renderAt('/');
    swipe({ dx: -150 });
    expect(path()).toBe('/fokus');
    swipe({ dx: 150 });
    expect(path()).toBe('/');
  });

  it.each([
    ['/', 150],
    ['/ustawienia', -150],
  ])('bez zawijania: %s przy dx %d zostaje', (url, dx) => {
    renderAt(url);
    swipe({ dx });
    expect(path()).toBe(url);
  });

  it('ruch poniżej progu, pionowy albo myszą nie zmienia zakładki', () => {
    renderAt('/notatki');
    swipe({ dx: -35 }); // poniżej progu szybkiego machnięcia (40 px)
    swipe({ dx: -150, dy: 200 });
    swipe({ dx: -150, pointerType: 'mouse' });
    expect(path()).toBe('/notatki');
  });

  it('start w pasie krawędzi (systemowe „wstecz”) nie zmienia zakładki', () => {
    renderAt('/notatki');
    swipe({ from: { x: 10, y: 300 }, dx: 200 });
    swipe({ from: { x: 380, y: 300 }, dx: -200 });
    expect(path()).toBe('/notatki');
  });

  it('pointercancel → powrót bez nawigacji', () => {
    renderAt('/');
    const el = screen.getByTestId('plain');
    const base = { pointerId: 99, pointerType: 'touch' };
    fireEvent.pointerDown(el, { ...base, clientX: 200, clientY: 300 });
    fireEvent.pointerMove(el, { ...base, clientX: 40, clientY: 300 });
    fireEvent.pointerCancel(el, base);
    fireEvent.pointerUp(el, { ...base, clientX: 40, clientY: 300 });
    expect(path()).toBe('/');
  });

  it('drugi palec przerywa gest', () => {
    renderAt('/');
    const el = screen.getByTestId('plain');
    const a = { pointerId: 201, pointerType: 'touch' };
    const b = { pointerId: 202, pointerType: 'touch' };
    fireEvent.pointerDown(el, { ...a, clientX: 200, clientY: 300 });
    fireEvent.pointerMove(el, { ...a, clientX: 150, clientY: 300 });
    fireEvent.pointerDown(el, { ...b, clientX: 250, clientY: 300 });
    fireEvent.pointerMove(el, { ...a, clientX: 40, clientY: 300 });
    fireEvent.pointerUp(el, { ...a, clientX: 40, clientY: 300 });
    fireEvent.pointerUp(el, { ...b, clientX: 250, clientY: 300 });
    expect(path()).toBe('/');
    // po puszczeniu obu palców gest znów działa
    swipe({ dx: -150 });
    expect(path()).toBe('/fokus');
  });
});

describe('useTabSwipe: kiedy gest jest wyłączony', () => {
  it.each(['noswipe-child', 'editable', 'input'])('start w %s', (id) => {
    renderAt('/');
    swipe({ dx: -150, target: screen.getByTestId(id) });
    expect(path()).toBe('/');
  });

  it('start w poziomo przewijalnym przodku', () => {
    renderAt('/');
    const scroller = screen.getByTestId('scroller');
    Object.defineProperty(scroller, 'scrollWidth', { configurable: true, value: 800 });
    Object.defineProperty(scroller, 'clientWidth', { configurable: true, value: 300 });
    swipe({ dx: -150, target: screen.getByTestId('scroller-child') });
    expect(path()).toBe('/');
    // nieprzewijalny (treść się mieści) — gest działa
    Object.defineProperty(scroller, 'scrollWidth', { configurable: true, value: 300 });
    swipe({ dx: -150, target: screen.getByTestId('scroller-child') });
    expect(path()).toBe('/fokus');
  });

  it('otwarty dialog', () => {
    renderAt('/');
    const dialog = document.createElement('div');
    dialog.setAttribute('role', 'dialog');
    dialog.dataset['state'] = 'open';
    document.body.append(dialog);
    try {
      expect(isDialogOpen()).toBe(true);
      swipe({ dx: -150 });
      expect(path()).toBe('/');
    } finally {
      dialog.remove();
    }
    swipe({ dx: -150 });
    expect(path()).toBe('/fokus');
  });

  it('niepuste zaznaczenie tekstu', () => {
    renderAt('/');
    const range = document.createRange();
    range.selectNodeContents(screen.getByTestId('plain'));
    document.getSelection()?.addRange(range);
    swipe({ dx: -150 });
    expect(path()).toBe('/');
  });

  it('podstrona notatki i 404', () => {
    renderAt('/notatki/abc');
    expect(screen.getByTestId('main')).toHaveAttribute('data-enabled', 'false');
    swipe({ dx: 150 });
    expect(path()).toBe('/notatki/abc');
  });

  it('sesja Fokus w toku (także wczytywana) na /fokus; inne zakładki działają', () => {
    state.session = { status: 'running' };
    const router = renderAt('/fokus');
    expect(screen.getByTestId('main')).toHaveAttribute('data-enabled', 'false');
    swipe({ dx: 150 });
    expect(path()).toBe('/fokus');
    state.session = undefined;
    act(() => {
      void router.navigate('/fokus?x=1');
    });
    expect(screen.getByTestId('main')).toHaveAttribute('data-enabled', 'false');
    state.session = { status: 'running' };
    act(() => {
      void router.navigate('/notatki');
    });
    swipe({ dx: 150 });
    expect(path()).toBe('/fokus');
  });

  it('widok przerwy na /fokus; z ?zadanie= (ustawienie sesji) gest działa', () => {
    useFocusStore.setState({ breakEndsAt: 1_000_000 });
    const router = renderAt('/fokus');
    swipe({ dx: -150 });
    expect(path()).toBe('/fokus');
    act(() => {
      void router.navigate('/fokus?zadanie=a');
    });
    expect(screen.getByTestId('main')).toHaveAttribute('data-enabled', 'true');
    swipe({ dx: -150 });
    expect(path()).toBe('/notatki');
  });

  it('szerokość ≥ 840 px (pasek boczny)', () => {
    setWidth(840);
    renderAt('/');
    swipe({ from: { x: 400, y: 300 }, dx: -400 });
    expect(path()).toBe('/');
  });

  it('isSwipeBlockedTarget zatrzymuje się na kontenerze', () => {
    const outer = document.createElement('div');
    outer.dataset['noSwipe'] = '';
    const container = document.createElement('main');
    const child = document.createElement('p');
    container.append(child);
    outer.append(container);
    expect(isSwipeBlockedTarget(child, container)).toBe(false);
  });
});

describe('useTabSwipe: z animacją', () => {
  // bez IndexedDB (useActiveSession zamockowany) — pełne fałszywe timery i rAF
  beforeEach(() => {
    vi.useFakeTimers();
    delete document.documentElement.dataset['calm'];
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  const tick = (ms: number) =>
    act(async () => {
      await vi.advanceTimersByTimeAsync(ms);
    });

  function drag(pointerId: number, x0: number, xs: number[]) {
    const el = screen.getByTestId('plain');
    const base = { pointerId, pointerType: 'touch' };
    fireEvent.pointerDown(el, { ...base, clientX: x0, clientY: 300 });
    for (const x of xs) fireEvent.pointerMove(el, { ...base, clientX: x, clientY: 300 });
    return (x: number) => {
      fireEvent.pointerUp(el, { ...base, clientX: x, clientY: 300 });
    };
  }

  it('treść idzie za palcem, po puszczeniu dociągnięcie i nawigacja', async () => {
    renderAt('/');
    const main = screen.getByTestId('main');
    const up = drag(301, 300, [250, 150]);
    await tick(20);
    expect(main.style.transform).toBe('translate3d(-150px, 0px, 0px)');
    up(150);
    // dociągnięcie (180 ms) przed nawigacją
    await tick(100);
    expect(path()).toBe('/');
    await tick(100);
    expect(path()).toBe('/fokus');
    await tick(200);
    expect(main.style.transform).toBe('');
    expect(main.style.opacity).toBe('');
  });

  it('opór na pierwszej zakładce i powrót', async () => {
    renderAt('/');
    const main = screen.getByTestId('main');
    const up = drag(302, 100, [200]);
    await tick(20);
    expect(main.style.transform).toBe('translate3d(30px, 0px, 0px)');
    up(200);
    await tick(200);
    expect(main.style.transform).toBe('');
    expect(path()).toBe('/');
  });

  it('cudza nawigacja w trakcie dociągnięcia wygrywa i czyści style', async () => {
    const router = renderAt('/');
    const main = screen.getByTestId('main');
    const up = drag(303, 300, [250, 150]);
    await tick(20);
    up(150);
    await tick(50);
    expect(main.style.opacity).toBe('0');
    // np. stuknięcie w NavBar albo „wstecz” przeglądarki
    await act(async () => {
      await router.navigate('/statystyki');
    });
    expect(main.style.opacity).toBe('');
    expect(main.style.transform).toBe('');
    await tick(1500);
    expect(path()).toBe('/statystyki');
    expect(main.style.opacity).toBe('');
  });
});

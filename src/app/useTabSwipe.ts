import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react';
import { useLocation, useNavigate, type NavigateFunction } from 'react-router';
import {
  clampDrag,
  decideSwipe,
  dragBounds,
  inEdgeZone,
  lockAxis,
  SETTLE_MS,
  swipeTarget,
  type SwipeAxis,
} from '@/domain/tabSwipe';
import { useFocusStore } from './focus/store';
import { useActiveSession } from './hooks';
import { isMotionReduced } from './motion';
import { ROUTES } from './routes';
import { TAB_PATHS, tabIndexOf } from './tabOrder';

/** Od tej szerokości nawigacja to pasek boczny (komputer) — bez gestu. */
export const SWIPE_MAX_WIDTH = 840;
/** Wejście nowej zakładki po dociągnięciu: przesunięcie i czas (jak animacja kliknięcia). */
const ENTER_SHIFT_PX = 24;
const ENTER_MS = 120;
const ENTER_FAILSAFE_MS = 1000;
const EASE = 'cubic-bezier(.2,.8,.2,1)';
const shift = (px: number): string => `translate3d(${String(px)}px,0,0)`;
const fade = (ms: number): string =>
  `transform ${String(ms)}ms ${EASE}, opacity ${String(ms)}ms ${EASE}`;
/** Klik tuż po przeciągnięciu (palec puszczony na przycisku) nie jest kliknięciem. */
const CLICK_GUARD_MS = 350;

const BLOCKING = '[data-no-swipe], [contenteditable], input, textarea, select, [role="slider"]';
const PASSIVE_CAPTURE: AddEventListenerOptions = { capture: true, passive: true };
const OPEN_DIALOG = '[role="dialog"][data-state="open"], [role="alertdialog"]';

function isHorizontallyScrollable(el: Element): boolean {
  if (el.scrollWidth <= el.clientWidth) return false;
  const ox = getComputedStyle(el).overflowX;
  return ox === 'auto' || ox === 'scroll';
}

/**
 * Start dotyku w elemencie, który sam obsługuje poziomy ruch albo tekst: `[data-no-swipe]`,
 * pola i `contenteditable`, suwaki, poziomo przewijalny przodek (do kontenera włącznie).
 */
export function isSwipeBlockedTarget(target: Element, container: Element): boolean {
  for (let el: Element | null = target; el !== null; el = el.parentElement) {
    if (el.matches(BLOCKING) || isHorizontallyScrollable(el)) return true;
    if (el === container) return false;
  }
  return false;
}

/** Otwarty dialog/arkusz Radix (albo alert) — gest nie przewija tła pod nim. */
export function isDialogOpen(doc: Document = document): boolean {
  return doc.querySelector(OPEN_DIALOG) !== null;
}

function hasTextSelection(): boolean {
  const s = document.getSelection();
  return s !== null && !s.isCollapsed && s.toString() !== '';
}

function viewTransitionAnimations(): Animation[] {
  if (!('getAnimations' in document)) return [];
  return document.getAnimations().filter((a) => {
    const effect = a.effect;
    return (
      effect instanceof KeyframeEffect &&
      effect.pseudoElement !== null &&
      effect.pseudoElement.startsWith('::view-transition')
    );
  });
}

/** Kończy trwające View Transition (np. po kliknięciu zakładki); `true`, jeśli jakieś było. */
export function skipViewTransition(): boolean {
  const active = 'activeViewTransition' in document ? document.activeViewTransition : null;
  if (active !== null) {
    active.skipTransition();
    return true;
  }
  const anims = viewTransitionAnimations();
  for (const a of anims) a.finish();
  return anims.length > 0;
}

interface Gesture {
  pointerId: number;
  x0: number;
  y0: number;
  t0: number;
  width: number;
  index: number;
  axis: SwipeAxis | null;
  dx: number;
  dy: number;
  animate: boolean;
  rtl: boolean;
}

interface Live {
  enabled: boolean;
  index: number | null;
  navigate: NavigateFunction;
}

/**
 * Gest przesunięcia między zakładkami (Task 12): Pointer Events (dotyk/pióro, bez myszy),
 * blokada osi po 10 px, treść za palcem (`transform`, `requestAnimationFrame`, bez renderów
 * Reacta), po puszczeniu dociągnięcie ≤ 180 ms i `navigate` bez View Transition albo powrót.
 * Przy „Spokojnym widoku”/`prefers-reduced-motion` nic się nie przesuwa, a zakładka zmienia
 * się od razu po puszczeniu. Zwraca `enabled` — kontener ustawia wtedy `touch-action: pan-y`.
 */
export function useTabSwipe(ref: RefObject<HTMLElement | null>): { enabled: boolean } {
  const { pathname, search } = useLocation();
  const navigate = useNavigate();
  const session = useActiveSession();
  const breakEndsAt = useFocusStore((s) => s.breakEndsAt);
  const index = tabIndexOf(pathname);
  // pełny ekran sesji (także zanim się wczyta: `undefined`) i widok przerwy — jak FocusScreen:
  // z `?zadanie=` przerwa ustępuje ustawieniu sesji
  const onBreak = breakEndsAt !== null && !new URLSearchParams(search).has('zadanie');
  const focusLocked = pathname === ROUTES.focus && (session !== null || onBreak);
  const enabled = index !== null && !focusLocked;

  const live = useRef<Live>({ enabled, index, navigate });
  const abortRef = useRef<() => void>(() => undefined);
  const enterRef = useRef<() => void>(() => undefined);
  useLayoutEffect(() => {
    live.current = { enabled, index, navigate };
  }, [enabled, index, navigate]);
  // nowa zakładka jest już w DOM (przed malowaniem) — teraz wejście, bez mignięcia starej
  useLayoutEffect(() => {
    enterRef.current();
  }, [pathname]);

  // zmiana trasy z zewnątrz (wstecz przeglądarki, link) w trakcie gestu → powrót
  useEffect(() => {
    abortRef.current();
  }, [pathname, enabled]);

  useEffect(() => {
    let g: Gesture | null = null;
    const touches = new Set<number>();
    let multi = false;
    let settling = false;
    let raf = 0;
    let timers: ReturnType<typeof setTimeout>[] = [];
    let clickGuardUntil = 0;
    /** Kierunek wejścia po dociągnięciu, do zatwierdzenia nowej trasy. */
    let pendingEnter: number | null = null;

    const el = (): HTMLElement | null => ref.current;

    const later = (fn: () => void, ms: number): void => {
      timers.push(setTimeout(fn, ms));
    };
    const frame = (fn: () => void): void => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(fn);
    };
    const clearStyles = (): void => {
      const c = el();
      if (c === null) return;
      c.style.transform = '';
      c.style.transition = '';
      c.style.opacity = '';
      c.style.willChange = '';
    };
    const reset = (): void => {
      cancelAnimationFrame(raf);
      for (const t of timers) clearTimeout(t);
      timers = [];
      clearStyles();
      settling = false;
    };

    const snapBack = (gesture: Gesture): void => {
      g = null;
      const c = el();
      if (!gesture.animate || gesture.axis !== 'x' || c === null) {
        reset();
        return;
      }
      cancelAnimationFrame(raf);
      settling = true;
      c.style.transition = fade(SETTLE_MS);
      c.style.transform = shift(0);
      later(reset, SETTLE_MS);
    };
    const abort = (): void => {
      if (g !== null) snapBack(g);
    };
    abortRef.current = abort;

    const commit = (gesture: Gesture, target: number): void => {
      g = null;
      const path = TAB_PATHS[target];
      const c = el();
      if (path === undefined) return;
      if (!gesture.animate || c === null) {
        reset();
        void live.current.navigate(path);
        return;
      }
      cancelAnimationFrame(raf);
      settling = true;
      const sign = gesture.dx < 0 ? -1 : 1;
      c.style.transition = fade(SETTLE_MS);
      c.style.transform = shift(sign * gesture.width);
      c.style.opacity = '0';
      later(() => {
        pendingEnter = sign;
        void live.current.navigate(path);
        // nawigacja nie doszła (np. przerwana) — nie zostawiaj treści przezroczystej
        later(() => {
          if (pendingEnter === null) return;
          pendingEnter = null;
          reset();
        }, ENTER_FAILSAFE_MS);
      }, SETTLE_MS);
    };

    /**
     * Po zatwierdzeniu nowej trasy w DOM (`useLayoutEffect`): wejście nowej zakładki. Cudza
     * zmiana trasy (NavBar, „wstecz”) w trakcie dociągnięcia/powrotu wygrywa: porzucamy
     * odroczone `navigate` i czyścimy style (inaczej `<main>` zostałby przezroczysty).
     */
    enterRef.current = () => {
      const c = el();
      if (pendingEnter === null) {
        if (settling) reset();
        return;
      }
      if (c === null) return;
      const sign = pendingEnter;
      pendingEnter = null;
      c.style.transition = 'none';
      c.style.transform = shift(-sign * ENTER_SHIFT_PX);
      c.getBoundingClientRect(); // wymuszenie stylu startowego, żeby przejście ruszyło od niego
      c.style.transition = fade(ENTER_MS);
      c.style.transform = shift(0);
      c.style.opacity = '1';
      later(reset, ENTER_MS);
    };

    const onDown = (e: PointerEvent): void => {
      if (e.pointerType !== 'touch' && e.pointerType !== 'pen') return;
      // pierwszy palec nowego dotyku: zgubione `pointerup` nie blokują gestu na zawsze
      if (e.isPrimary) {
        touches.clear();
        multi = false;
      }
      touches.add(e.pointerId);
      if (touches.size > 1) {
        // drugi palec (pinch) — to nie jest przesunięcie zakładki
        multi = true;
        abort();
        return;
      }
      const { enabled: on, index: i } = live.current;
      const c = el();
      if (settling || !on || i === null || c === null) return;
      const width = window.innerWidth;
      if (width >= SWIPE_MAX_WIDTH || inEdgeZone(e.clientX, width)) return;
      if (isDialogOpen() || hasTextSelection()) return;
      // w trakcie View Transition dotyk trafia w żywy DOM (`::view-transition` bez pointer-events)
      const target = e.target instanceof Element ? e.target : null;
      if (target === null || !c.contains(target) || isSwipeBlockedTarget(target, c)) return;
      const rtl = document.documentElement.dir === 'rtl' || getComputedStyle(c).direction === 'rtl';
      g = {
        pointerId: e.pointerId,
        x0: e.clientX,
        y0: e.clientY,
        t0: e.timeStamp,
        width,
        index: i,
        axis: null,
        dx: 0,
        dy: 0,
        animate: !isMotionReduced(),
        rtl,
      };
    };

    const onMove = (e: PointerEvent): void => {
      if (g === null || e.pointerId !== g.pointerId) return;
      const gesture = g;
      gesture.dx = e.clientX - gesture.x0;
      gesture.dy = e.clientY - gesture.y0;
      const c = el();
      if (c === null) return;
      if (gesture.axis === null) {
        const axis = lockAxis(gesture.dx, gesture.dy);
        if (axis === null) return;
        if (axis === 'y') {
          g = null; // przewijanie pionowe — nie przeszkadzamy
          return;
        }
        gesture.axis = 'x';
        skipViewTransition();
        if (gesture.animate) {
          c.style.transition = 'none';
          c.style.willChange = 'transform';
        }
      }
      if (!gesture.animate) return;
      const { isFirst, isLast } = dragBounds(gesture.index, TAB_PATHS.length, gesture.rtl);
      const x = clampDrag(gesture.dx, isFirst, isLast);
      frame(() => {
        c.style.transform = shift(x);
      });
    };

    const onUp = (e: PointerEvent): void => {
      const wasMulti = multi;
      touches.delete(e.pointerId);
      if (touches.size === 0) multi = false;
      if (wasMulti || g === null || e.pointerId !== g.pointerId) return;
      const gesture = g;
      if (gesture.axis !== 'x') {
        g = null;
        return;
      }
      gesture.dx = e.clientX - gesture.x0;
      gesture.dy = e.clientY - gesture.y0;
      clickGuardUntil = e.timeStamp + CLICK_GUARD_MS;
      const decision = decideSwipe({
        dx: gesture.dx,
        dy: gesture.dy,
        dtMs: e.timeStamp - gesture.t0,
        width: gesture.width,
        startX: gesture.x0,
      });
      const target = swipeTarget(decision, gesture.index, TAB_PATHS.length, gesture.rtl);
      if (target === null) snapBack(gesture);
      else commit(gesture, target);
    };

    const onCancel = (e: PointerEvent): void => {
      touches.delete(e.pointerId);
      if (touches.size === 0) multi = false;
      if (g !== null && e.pointerId === g.pointerId) abort();
    };

    const onClick = (e: MouseEvent): void => {
      if (clickGuardUntil === 0) return;
      const guarded = e.timeStamp <= clickGuardUntil;
      clickGuardUntil = 0;
      const c = el();
      if (guarded && c !== null && e.target instanceof Node && c.contains(e.target)) {
        e.preventDefault();
        e.stopPropagation();
      }
    };

    const onResize = (): void => {
      if (g !== null && window.innerWidth !== g.width) abort();
    };
    const onHidden = (): void => {
      if (document.visibilityState === 'hidden') abort();
    };

    const offs: (() => void)[] = [];
    const listen = <K extends keyof DocumentEventMap>(
      type: K,
      fn: (e: DocumentEventMap[K]) => void,
      opts: AddEventListenerOptions = PASSIVE_CAPTURE,
    ): void => {
      document.addEventListener(type, fn, opts);
      offs.push(() => {
        document.removeEventListener(type, fn, opts);
      });
    };
    listen('pointerdown', onDown);
    listen('pointermove', onMove);
    listen('pointerup', onUp);
    listen('pointercancel', onCancel);
    listen('click', onClick, { capture: true });
    listen('visibilitychange', onHidden);
    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', abort);
    return () => {
      for (const off of offs) off();
      window.removeEventListener('resize', onResize);
      window.removeEventListener('orientationchange', abort);
      abortRef.current = () => undefined;
      enterRef.current = () => undefined;
      pendingEnter = null;
      g = null;
      reset();
    };
  }, [ref]);

  return { enabled };
}

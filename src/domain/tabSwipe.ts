/**
 * Gest przesunięcia między zakładkami (Task 12 planu 1e): czysta decyzja na podstawie
 * przesunięcia i czasu. Bez DOM i zegara — wszystko przychodzi parametrami.
 */

/** Ruch, po którym blokujemy oś (pion = przewijanie, poziom = gest). */
export const AXIS_LOCK_PX = 10;
/** Pas przy lewej/prawej krawędzi zostawiony systemowemu gestowi „wstecz” (iOS/Android). */
export const EDGE_PX = 24;
/** Próg odległości: ułamek szerokości ekranu. */
export const DISTANCE_RATIO = 0.3;
/** Próg prędkości (px/ms) — działa tylko przy |dx| ≥ `FLICK_MIN_PX`. */
export const FLICK_VELOCITY = 0.5;
export const FLICK_MIN_PX = 40;
/** Opór przy przeciąganiu poza pierwszą/ostatnią zakładkę. */
export const EDGE_RESISTANCE = 0.3;
/** Dociągnięcie lub powrót po puszczeniu. */
export const SETTLE_MS = 180;

export type SwipeDecision = 'next' | 'prev' | 'cancel' | 'none';
export type SwipeAxis = 'x' | 'y';

export interface SwipeInput {
  dx: number;
  dy: number;
  dtMs: number;
  width: number;
  startX: number;
}

const finite = (...xs: number[]): boolean => xs.every((x) => Number.isFinite(x));

/** Start w pasie krawędzi (albo bez sensownej szerokości) — gest należy do systemu. */
export function inEdgeZone(startX: number, width: number): boolean {
  if (!finite(startX, width) || width <= 2 * EDGE_PX) return true;
  return startX < EDGE_PX || startX > width - EDGE_PX;
}

/** Oś ruchu po pierwszych `AXIS_LOCK_PX`; `null` = jeszcze za mało ruchu. Remis → pion. */
export function lockAxis(dx: number, dy: number): SwipeAxis | null {
  if (!finite(dx, dy)) return null;
  const ax = Math.abs(dx);
  const ay = Math.abs(dy);
  if (Math.max(ax, ay) < AXIS_LOCK_PX) return null;
  return ax > ay ? 'x' : 'y';
}

/**
 * `'none'` — to nie był gest poziomy (pion, pas krawędzi, za mały ruch); `'cancel'` —
 * gest poziomy poniżej progów (powrót); `'next'`/`'prev'` — zmiana zakładki. Palec w lewo
 * (`dx < 0`) → `'next'`.
 */
export function decideSwipe({ dx, dy, dtMs, width, startX }: SwipeInput): SwipeDecision {
  if (!finite(dx, dy, dtMs) || inEdgeZone(startX, width)) return 'none';
  if (lockAxis(dx, dy) !== 'x') return 'none';
  const ax = Math.abs(dx);
  const far = ax >= DISTANCE_RATIO * width;
  const fast = dtMs > 0 && ax >= FLICK_MIN_PX && ax / dtMs >= FLICK_VELOCITY;
  if (!far && !fast) return 'cancel';
  return dx < 0 ? 'next' : 'prev';
}

/** Przesunięcie treści za palcem; poza pierwszą/ostatnią zakładkę z oporem ×0,3. */
export function clampDrag(dx: number, isFirst: boolean, isLast: boolean): number {
  if (!Number.isFinite(dx)) return 0;
  if ((dx > 0 && isFirst) || (dx < 0 && isLast)) return dx * EDGE_RESISTANCE;
  return dx;
}

/**
 * Indeks docelowej zakładki albo `null` (brak zmiany, kraniec — bez zawijania). `'next'`
 * to zakładka wizualnie po prawej: w RTL kolejność na ekranie jest odwrócona.
 */
export function swipeTarget(
  decision: SwipeDecision,
  index: number,
  count: number,
  rtl: boolean,
): number | null {
  if (decision !== 'next' && decision !== 'prev') return null;
  const step = (decision === 'next') !== rtl ? 1 : -1;
  const target = index + step;
  return target >= 0 && target < count ? target : null;
}

/** Czy przeciągnięcie w kierunku `dx` wychodzi poza krańce (dla `clampDrag`) — z RTL. */
export function dragBounds(
  index: number,
  count: number,
  rtl: boolean,
): { isFirst: boolean; isLast: boolean } {
  // palec w prawo (dx > 0) cofa w LTR; w RTL idzie dalej
  const atStart = index <= 0;
  const atEnd = index >= count - 1;
  return rtl ? { isFirst: atEnd, isLast: atStart } : { isFirst: atStart, isLast: atEnd };
}

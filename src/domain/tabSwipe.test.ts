import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  clampDrag,
  decideSwipe,
  dragBounds,
  inEdgeZone,
  lockAxis,
  swipeTarget,
  type SwipeInput,
} from './tabSwipe';

const W = 390;
const base: SwipeInput = { dx: 0, dy: 0, dtMs: 1000, width: W, startX: 200 };
const swipe = (p: Partial<SwipeInput>) => decideSwipe({ ...base, ...p });

describe('decideSwipe', () => {
  it('próg odległości 30% szerokości', () => {
    expect(swipe({ dx: -117 })).toBe('next'); // 0,3 × 390
    expect(swipe({ dx: -116 })).toBe('cancel');
    expect(swipe({ dx: 117 })).toBe('prev');
    expect(swipe({ dx: 116 })).toBe('cancel');
  });

  it('próg prędkości 0,5 px/ms przy |dx| ≥ 40 px', () => {
    expect(swipe({ dx: -50, dtMs: 100 })).toBe('next');
    expect(swipe({ dx: 50, dtMs: 100 })).toBe('prev');
    expect(swipe({ dx: -50, dtMs: 101 })).toBe('cancel');
    // szybko, ale za krótko
    expect(swipe({ dx: -39, dtMs: 10 })).toBe('cancel');
    expect(swipe({ dx: -40, dtMs: 80 })).toBe('next');
    // dt = 0 nie liczy prędkości
    expect(swipe({ dx: -50, dtMs: 0 })).toBe('cancel');
  });

  it('ruch pionowy → none', () => {
    expect(swipe({ dx: -150, dy: 151 })).toBe('none');
    expect(swipe({ dx: 20, dy: -40 })).toBe('none');
    // remis = pion (przewijanie ma pierwszeństwo)
    expect(swipe({ dx: -200, dy: 200 })).toBe('none');
  });

  it('za mały ruch (tap) → none', () => {
    expect(swipe({ dx: -9, dy: 3 })).toBe('none');
  });

  it('start w pasie 24 px przy krawędzi → none', () => {
    expect(swipe({ dx: 200, startX: 23 })).toBe('none');
    expect(swipe({ dx: -200, startX: W - 23 })).toBe('none');
    expect(swipe({ dx: 200, startX: 24 })).toBe('prev');
    expect(swipe({ dx: -200, startX: W - 24 })).toBe('next');
  });

  it('nieskończone wartości i zerowa szerokość → none', () => {
    expect(swipe({ dx: Number.NaN })).toBe('none');
    expect(swipe({ dtMs: Number.POSITIVE_INFINITY, dx: -200 })).toBe('none');
    expect(swipe({ width: 0, dx: -200 })).toBe('none');
  });
});

describe('lockAxis i inEdgeZone', () => {
  it('blokuje oś po 10 px', () => {
    expect(lockAxis(9, 0)).toBeNull();
    expect(lockAxis(10, 2)).toBe('x');
    expect(lockAxis(-3, -10)).toBe('y');
    expect(lockAxis(Number.NaN, 20)).toBeNull();
  });

  it('pas krawędzi', () => {
    expect(inEdgeZone(0, W)).toBe(true);
    expect(inEdgeZone(100, W)).toBe(false);
    expect(inEdgeZone(100, 40)).toBe(true);
  });
});

describe('clampDrag', () => {
  it('opór ×0,3 tylko poza krańcem', () => {
    expect(clampDrag(100, true, false)).toBeCloseTo(30);
    expect(clampDrag(-100, true, false)).toBe(-100);
    expect(clampDrag(-100, false, true)).toBeCloseTo(-30);
    expect(clampDrag(100, false, true)).toBe(100);
    expect(clampDrag(50, false, false)).toBe(50);
    expect(clampDrag(Number.NaN, false, false)).toBe(0);
  });
});

describe('swipeTarget i dragBounds', () => {
  it('bez zawijania na krańcach', () => {
    expect(swipeTarget('next', 0, 5, false)).toBe(1);
    expect(swipeTarget('prev', 0, 5, false)).toBeNull();
    expect(swipeTarget('next', 4, 5, false)).toBeNull();
    expect(swipeTarget('prev', 4, 5, false)).toBe(3);
    expect(swipeTarget('cancel', 2, 5, false)).toBeNull();
    expect(swipeTarget('none', 2, 5, false)).toBeNull();
  });

  it('RTL odwraca kierunek', () => {
    expect(swipeTarget('next', 2, 5, true)).toBe(1);
    expect(swipeTarget('prev', 2, 5, true)).toBe(3);
    expect(dragBounds(0, 5, false)).toEqual({ isFirst: true, isLast: false });
    expect(dragBounds(0, 5, true)).toEqual({ isFirst: false, isLast: true });
    expect(dragBounds(4, 5, true)).toEqual({ isFirst: true, isLast: false });
  });
});

describe('właściwości', () => {
  const inputArb = fc.record({
    dx: fc.double({ min: -2000, max: 2000, noNaN: true }),
    dy: fc.double({ min: -2000, max: 2000, noNaN: true }),
    dtMs: fc.double({ min: 0, max: 5000, noNaN: true }),
    width: fc.double({ min: 0, max: 2000, noNaN: true }),
    startX: fc.double({ min: -100, max: 2100, noNaN: true }),
  });

  it('nigdy „next” przy dx > 0 ani „prev” przy dx < 0', async () => {
    await fc.assert(
      fc.property(inputArb, (input) => {
        const d = decideSwipe(input);
        if (input.dx > 0) expect(d).not.toBe('next');
        if (input.dx < 0) expect(d).not.toBe('prev');
        if (input.dx === 0) expect(['none', 'cancel']).toContain(d);
      }),
    );
  });

  it('clampDrag jest monotoniczne i zachowuje znak', async () => {
    await fc.assert(
      fc.property(
        fc.double({ min: -5000, max: 5000, noNaN: true }),
        fc.double({ min: -5000, max: 5000, noNaN: true }),
        fc.boolean(),
        fc.boolean(),
        (a, b, isFirst, isLast) => {
          const [lo, hi] = a <= b ? [a, b] : [b, a];
          expect(clampDrag(lo, isFirst, isLast)).toBeLessThanOrEqual(
            clampDrag(hi, isFirst, isLast),
          );
          expect(clampDrag(a, isFirst, isLast) * a).toBeGreaterThanOrEqual(0);
          expect(Math.abs(clampDrag(a, isFirst, isLast))).toBeLessThanOrEqual(Math.abs(a));
        },
      ),
    );
  });

  it('swipeTarget zawsze w zakresie albo null', async () => {
    await fc.assert(
      fc.property(
        fc.constantFrom('next', 'prev', 'cancel', 'none' as const),
        fc.integer({ min: 0, max: 9 }),
        fc.integer({ min: 1, max: 10 }),
        fc.boolean(),
        (d, i, count, rtl) => {
          fc.pre(i < count);
          const t = swipeTarget(d, i, count, rtl);
          if (t !== null) {
            expect(t).toBeGreaterThanOrEqual(0);
            expect(t).toBeLessThan(count);
            expect(Math.abs(t - i)).toBe(1);
          }
        },
      ),
    );
  });
});

import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react';
import { getVisualViewport } from './useKeyboardInset';
import { computePosition, flip, offset, shift, size, type Rect } from '@floating-ui/dom';

export interface PopupOption {
  key: string;
  text: string;
  icon?: ReactNode;
}

export interface SuggestionPopupProps {
  options: readonly PopupOption[];
  selected: number;
  onSelect: (index: number) => void;
  onHover: (index: number) => void;
  /** Prostokąt dekoracji zapytania z Suggestion; `null`/`undefined` → ukryte. */
  clientRect: (() => DOMRect | null) | null | undefined;
  label: string;
  /** Tekst przy braku pozycji; `undefined` → przy braku pozycji nic nie pokazujemy. */
  emptyText?: string | undefined;
  listId: string;
}

const MAX_HEIGHT = 288; // 6 × 48 px
const EDGE = 8;

/** Widoczny obszar (bez klawiatury ekranowej): `visualViewport`, a bez niego okno. */
function visibleRect(): Rect {
  const vv = getVisualViewport(window);
  return vv === null
    ? { x: 0, y: 0, width: window.innerWidth, height: window.innerHeight }
    : { x: vv.offsetLeft, y: vv.offsetTop, width: vv.width, height: vv.height };
}

/**
 * Lista podpowiedzi (menu `/`, wyszukiwarka `[[`) w portalu `body`, ustawiana przez
 * `@floating-ui/dom` względem kursora: `flip` (nad kursorem, gdy brakuje miejsca pod),
 * `shift` (nie wychodzi poza ekran), `size` (maksymalna wysokość = wolne miejsce w widocznym
 * obszarze, więc klawiatura ekranowa jej nie zasłania). Fokus zostaje w edytorze —
 * `aria-activedescendant` ustawia na nim kontroler (`suggestionRender`).
 */
export function SuggestionPopup({
  options,
  selected,
  onSelect,
  onHover,
  clientRect,
  label,
  emptyText,
  listId,
}: SuggestionPopupProps) {
  const ref = useRef<HTMLDivElement | null>(null);
  const empty = options.length === 0;

  useLayoutEffect(() => {
    const el = ref.current;
    if (el === null) return;
    const place = (): void => {
      const rect = clientRect?.() ?? null;
      if (rect === null) {
        el.style.visibility = 'hidden';
        return;
      }
      const boundary = visibleRect();
      void computePosition({ getBoundingClientRect: () => rect }, el, {
        strategy: 'fixed',
        placement: 'bottom-start',
        middleware: [
          offset(6),
          flip({ rootBoundary: boundary, padding: EDGE }),
          shift({ rootBoundary: boundary, padding: EDGE }),
          size({
            rootBoundary: boundary,
            padding: EDGE,
            apply({ availableHeight, availableWidth }) {
              el.style.maxHeight = `${String(Math.max(96, Math.min(MAX_HEIGHT, availableHeight)))}px`;
              el.style.maxWidth = `${String(Math.max(160, availableWidth))}px`;
            },
          }),
        ],
      }).then(({ x, y }) => {
        el.style.left = `${String(x)}px`;
        el.style.top = `${String(y)}px`;
        el.style.visibility = 'visible';
      });
    };
    place();
    const vv = getVisualViewport(window);
    vv?.addEventListener('resize', place);
    vv?.addEventListener('scroll', place);
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      vv?.removeEventListener('resize', place);
      vv?.removeEventListener('scroll', place);
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [clientRect, options]);

  // aktywna pozycja zawsze widoczna (długa lista przewija się wewnątrz)
  useEffect(() => {
    document.getElementById(`${listId}-${String(selected)}`)?.scrollIntoView({ block: 'nearest' });
  }, [selected, listId]);

  if (empty && emptyText === undefined) return null;
  return (
    <div
      ref={ref}
      // przewijany obszar musi dać się sfokusować (axe: scrollable-region-focusable); mysz
      // fokusu nie zabiera (`onMouseDown` niżej), a menu obsługują strzałki w edytorze
      tabIndex={empty ? undefined : 0}
      className="fixed z-50 flex w-72 max-w-[calc(100vw-1rem)] flex-col overflow-y-auto overscroll-contain rounded-[14px] border border-hairline bg-surface p-1 shadow-lg"
      style={{ left: 0, top: 0, visibility: 'hidden' }}
      // fokus zostaje w edytorze: wciśnięcie na liście nie odbiera go kursorowi
      onMouseDown={(e) => {
        e.preventDefault();
      }}
    >
      {empty ? (
        <p className="px-3 py-3 text-sm text-muted" role="status">
          {emptyText}
        </p>
      ) : (
        <ul id={listId} role="listbox" aria-label={label} className="flex flex-col">
          {options.map((o, i) => (
            <li
              key={o.key}
              id={`${listId}-${String(i)}`}
              role="option"
              aria-selected={i === selected}
              title={o.text}
              className="flex min-h-11 cursor-pointer items-center gap-2 rounded-[10px] px-3 text-sm text-ink aria-selected:bg-field-tint aria-selected:font-semibold"
              onMouseEnter={() => {
                onHover(i);
              }}
              onClick={() => {
                onSelect(i);
              }}
            >
              {o.icon !== undefined && (
                <span aria-hidden className="flex shrink-0 items-center text-muted">
                  {o.icon}
                </span>
              )}
              <span className="min-w-0 truncate">{o.text}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

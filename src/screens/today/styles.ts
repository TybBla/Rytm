/** Wspólne klasy ekranu Dziś/Tydzień (jedno źródło zamiast kopii w komponentach). */

/** Akcja tekstowa w wierszu (≥44 px). */
export const ACTION =
  'text-xs flex min-h-11 items-center px-2 font-semibold text-field-deep underline underline-offset-[3px]';

/** Chip w arkuszach (ToggleGroupItem). */
export const CHIP =
  'rounded-pill min-h-11 border border-control px-4 text-base font-medium data-[state=on]:border-field data-[state=on]:bg-field data-[state=on]:text-on-field';

/** Klasy listy zadań dla widoku blokowego / osi czasu. */
export function taskListClass(view: 'blocks' | 'timeline'): string {
  return view === 'timeline'
    ? 'border-axis relative mt-2 ml-3 flex flex-col gap-1 border-l-2 border-dotted'
    : 'mt-2 flex flex-col gap-2';
}

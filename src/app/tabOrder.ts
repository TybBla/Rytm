import { ROUTES } from './routes';

/** Kolejność zakładek dolnej nawigacji — jedno źródło dla `NavBar` i gestu przesunięcia. */
export const TAB_PATHS = [
  ROUTES.today,
  ROUTES.focus,
  ROUTES.notes,
  ROUTES.stats,
  ROUTES.settings,
] as const;

export type TabPath = (typeof TAB_PATHS)[number];

function normalize(pathname: string): string {
  return pathname.length > 1 && pathname.endsWith('/') ? pathname.slice(0, -1) : pathname;
}

/** Indeks zakładki tylko dla dokładnej ścieżki zakładki; podstrony i 404 → `null`. */
export function tabIndexOf(pathname: string): number | null {
  const p = normalize(pathname);
  const i = TAB_PATHS.findIndex((t) => t === p);
  return i === -1 ? null : i;
}

/**
 * Zakładka, do której należy ścieżka (także podstrona, np. `/notatki/:id` → Notatki) — tylko
 * do kierunku animacji kliknięcia. Nieznana ścieżka → `null`.
 */
export function tabSectionOf(pathname: string): number | null {
  const exact = tabIndexOf(pathname);
  if (exact !== null) return exact;
  const p = normalize(pathname);
  const i = TAB_PATHS.findIndex((t) => t !== ROUTES.today && p.startsWith(`${t}/`));
  return i === -1 ? null : i;
}

export type TabDir = 'forward' | 'back';

/** Kierunek animacji kliknięcia: do zakładki dalej → `forward`, wcześniej/w górę → `back`. */
export function tabDirection(fromPathname: string, toIndex: number): TabDir {
  const from = tabSectionOf(fromPathname);
  if (from === null) return 'forward';
  return toIndex > from ? 'forward' : 'back';
}

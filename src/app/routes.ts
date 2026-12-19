import { z } from 'zod';

export const ROUTES = {
  today: '/',
  focus: '/fokus',
  notes: '/notatki',
  stats: '/statystyki',
  settings: '/ustawienia',
} as const;

export const TodaySearchSchema = z.object({
  widok: z.enum(['dzis', 'tydzien']).catch('dzis'),
});

/** Parametry ekranu Fokus (czyta je 1d): `?zadanie=<id>&czas=zmien`. */
export const FocusSearchSchema = z.object({
  zadanie: z.string().min(1).optional().catch(undefined),
  czas: z.literal('zmien').optional().catch(undefined),
  /** Podsumowanie zakończonej sesji: `/fokus?sesja=<id>`. */
  sesja: z.string().min(1).optional().catch(undefined),
});

/** Parsuje parametry wyszukiwania; nieznane klucze ignoruje, błędne wartości → domyślne (`.catch`). */
export function parseSearch<S extends z.ZodType>(schema: S, params: URLSearchParams): z.output<S> {
  return schema.parse(Object.fromEntries(params));
}

export function focusHref(taskId: string, opts: { changeTime?: boolean } = {}): string {
  const base = `${ROUTES.focus}?zadanie=${encodeURIComponent(taskId)}`;
  return opts.changeTime === true ? `${base}&czas=zmien` : base;
}

export function focusSummaryHref(sessionId: string): string {
  return `${ROUTES.focus}?sesja=${encodeURIComponent(sessionId)}`;
}

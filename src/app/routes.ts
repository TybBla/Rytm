import { z } from 'zod';
import type { NoteStatus } from '@/data/schemas';
import { isDayKey, type DayKey } from '@/domain/day';
import { weekStart } from '@/domain/stats';

export const ROUTES = {
  today: '/',
  focus: '/fokus',
  notes: '/notatki',
  note: '/notatki/:id',
  notePrint: '/notatki/:id/druk',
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

/** Wartości `?status=` listy notatek (Ruling 19 planu 1e). */
export const STATUS_PARAM = {
  seedling: 'nasiono',
  shrub: 'krzew',
  tree: 'drzewo',
} as const satisfies Record<NoteStatus, string>;

export type StatusParam = (typeof STATUS_PARAM)[NoteStatus];

/** Lista notatek: `?q=<fraza>&status=nasiono|krzew|drzewo`. */
export const NotesSearchSchema = z.object({
  q: z.string().max(200).optional().catch(undefined),
  status: z.enum(['nasiono', 'krzew', 'drzewo']).optional().catch(undefined),
});

/** Edytor notatki: `?nowa=1` — szkic z gotowym id, jeszcze bez rekordu (Ruling 9). */
export const NoteSearchSchema = z.object({
  nowa: z.literal('1').optional().catch(undefined),
});

export const NoteParamsSchema = z.object({ id: z.string().min(1).max(64) });

export function statusFromParam(p: StatusParam | undefined): NoteStatus | null {
  switch (p) {
    case 'nasiono':
      return 'seedling';
    case 'krzew':
      return 'shrub';
    case 'drzewo':
      return 'tree';
    case undefined:
      return null;
  }
}

export function noteHref(id: string): string {
  return `${ROUTES.notes}/${encodeURIComponent(id)}`;
}

export function newNoteHref(id: string): string {
  return `${noteHref(id)}?nowa=1`;
}

export function notePrintHref(id: string): string {
  return `${noteHref(id)}/druk`;
}

/** Statystyki: `?tydzien=YYYY-MM-DD` (dowolny dzień tygodnia; normalizuje `statsWeekFromParam`). */
export const StatsSearchSchema = z.object({ tydzien: z.string().optional() });

/** Poniedziałek wybranego tygodnia; brak, śmieci i przyszłość → bieżący tydzień (Ruling 3). */
export function statsWeekFromParam(raw: string | undefined, today: DayKey): DayKey {
  const current = weekStart(today);
  if (raw === undefined || !isDayKey(raw)) return current;
  const week = weekStart(raw);
  return week > current ? current : week;
}

export function statsHref(week?: DayKey): string {
  return week === undefined ? ROUTES.stats : `${ROUTES.stats}?tydzien=${week}`;
}

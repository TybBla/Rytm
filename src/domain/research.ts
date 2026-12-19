/**
 * Tryb badawczy (pilotaż): dzień i faza badania, kody uczestników, eksport bez treści.
 *
 * Prywatność (RODO, metodologia §7.7): eksport zawiera wyłącznie liczby, wyliczenia
 * i losowe identyfikatory. Żadnego wolnego tekstu (tytuły, pierwszy krok, kroki, notatki,
 * nazwy kategorii użytkownika) ani dat kalendarzowych / znaczników czasu — czas wyrażony
 * jako dzień badania (1-based) i godzina lokalna 0–23.
 */
import { TZDate } from '@date-fns/tz';
import { z } from 'zod';
import type { Category, FocusSession, Note, Task } from '../data/schemas';
import { toDayKey, type DayKey } from './day';
import { liveLinkTargets } from './noteSearch';
import { MIN_COUNTED_MS } from './session';

export const RESEARCH_SCHEMA_VERSION = 1;

const DAY_MS = 86_400_000;
const MIN_MS = 60_000;

// ---------- Dzień i faza ----------

function dayNumber(day: DayKey): number {
  return Date.UTC(Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 1, Number(day.slice(8, 10)));
}

/**
 * Dzień badania (1 = dzień zapisu), liczony po dniach kalendarzowych w strefie `timeZone`
 * (niezależnie od DST). Dla `now` z dnia przed zapisem wynik ≤ 0.
 */
export function studyDay(enrolledAt: number, now: number, timeZone: string): number {
  const diff = dayNumber(toDayKey(now, timeZone)) - dayNumber(toDayKey(enrolledAt, timeZone));
  return Math.round(diff / DAY_MS) + 1;
}

export type StudyPhase = 'A' | 'B' | 'ended';

/** 1–2 → A (bez sugestii), 3–7 → B (z sugestią), > 7 → ended. */
export function studyPhase(day: number): StudyPhase {
  if (!Number.isInteger(day) || day < 1) {
    throw new RangeError(`Dzień badania musi być liczbą całkowitą ≥ 1: ${String(day)}`);
  }
  if (day <= 2) return 'A';
  if (day <= 7) return 'B';
  return 'ended';
}

/** Ankieta należna od dnia 6, dopóki nieukończona. */
export function surveyDue(day: number, completed: boolean): boolean {
  return day >= 6 && !completed;
}

// ---------- Kody badania ----------

/** 31 znaków: bez I, L, O, 0, 1 (mylone przy przepisywaniu). */
export const STUDY_CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const BASE = STUDY_CODE_ALPHABET.length;
const BODY_LEN = 7;

function checkChar(indices: readonly number[]): string {
  const sum = indices.reduce((acc, idx, i) => acc + (i + 1) * idx, 0);
  return STUDY_CODE_ALPHABET.charAt(sum % BASE);
}

/** 7 znaków z alfabetu + znak kontrolny (Σ (i+1)·idx mod 31). Tylko wielkie litery, bez trim. */
export function isValidStudyCode(code: string): boolean {
  if (code.length !== BODY_LEN + 1) return false;
  const indices: number[] = [];
  for (const ch of code) {
    const idx = STUDY_CODE_ALPHABET.indexOf(ch);
    if (idx < 0) return false;
    indices.push(idx);
  }
  return checkChar(indices.slice(0, BODY_LEN)) === code.charAt(BODY_LEN);
}

/** Losowy kod; `random()` ∈ [0, 1) (np. z `crypto.getRandomValues` w warstwie UI). */
export function makeStudyCode(random: () => number): string {
  const indices: number[] = [];
  for (let i = 0; i < BODY_LEN; i++) {
    const r = random();
    if (!(r >= 0 && r < 1)) throw new RangeError(`random() poza [0, 1): ${String(r)}`);
    indices.push(Math.floor(r * BASE));
  }
  return indices.map((i) => STUDY_CODE_ALPHABET.charAt(i)).join('') + checkChar(indices);
}

// ---------- Pseudonim zdarzenia ----------

const FNV_OFFSET = 0xcbf29ce484222325n;
const FNV_PRIME = 0x100000001b3n;
const MASK_64 = 0xffffffffffffffffn;
const utf8 = new TextEncoder();

/** FNV-1a 64 (bajty UTF-8), 16 znaków hex. Niekryptograficzny — tylko pseudonimizacja id. */
export function fnv1a64Hex(input: string): string {
  let h = FNV_OFFSET;
  for (const byte of utf8.encode(input)) {
    h ^= BigInt(byte);
    h = (h * FNV_PRIME) & MASK_64;
  }
  return h.toString(16).padStart(16, '0');
}

/**
 * `event_id` = FNV-1a 64 z `${studyCode}:${recordId}`. Deterministyczny (powtórne eksporty
 * scalają się bez duplikatów), a znacznik czasu z UUIDv7 rekordu nie jest odtwarzalny.
 */
export function researchEventId(studyCode: string, recordId: string): string {
  return fnv1a64Hex(`${studyCode}:${recordId}`);
}

// ---------- Schemat eksportu ----------

const NonNegInt = z.number().int().nonnegative();
const NonNeg = z.number().nonnegative();
const NullableMin = z.number().positive().nullable();

const EventBase = {
  /** `researchEventId(study_code, recordId)` — nie surowe id rekordu. */
  event_id: z.string().regex(/^[0-9a-f]{16}$/),
  study_day: z.number().int().min(1),
  local_hour: z.number().int().min(0).max(23),
  phase: z.enum(['A', 'B', 'ended']),
};

export const ResearchTaskEventSchema = z.strictObject({
  type: z.literal('task'),
  ...EventBase,
  estimate_initial_min: NullableMin,
  estimate_final_min: NullableMin,
  suggested_min: NullableMin,
  suggestion_decision: z.enum(['accepted', 'rejected', 'none']).nullable(),
  actual_min: NonNeg,
  done: z.boolean(),
  category: z.enum(['study', 'work', 'reading', 'custom']).nullable(),
  source: z.enum(['user', 'ai']),
});

export const ResearchSessionEventSchema = z.strictObject({
  type: z.literal('session'),
  ...EventBase,
  planned_min: NonNeg,
  active_min: NonNeg,
  status: z.enum(['running', 'paused', 'completed', 'abandoned']),
  distractions: z.array(
    z.strictObject({ duration_s: NonNegInt, reason: z.enum(['study', 'other']).nullable() }),
  ),
  clock_suspect: z.boolean(),
});

export const ResearchExportSchema = z.strictObject({
  schema_version: z.literal(RESEARCH_SCHEMA_VERSION),
  app_version: z.string().min(1),
  study_code: z.string().refine(isValidStudyCode, { error: 'Niepoprawny kod badania' }),
  events: z.array(
    z.discriminatedUnion('type', [ResearchTaskEventSchema, ResearchSessionEventSchema]),
  ),
  notes: z.strictObject({
    count: NonNegInt,
    by_status: z.strictObject({ seedling: NonNegInt, shrub: NonNegInt, tree: NonNegInt }),
    links: NonNegInt,
  }),
});
export type ResearchExport = z.infer<typeof ResearchExportSchema>;
type ResearchEvent = ResearchExport['events'][number];

// ---------- Budowa eksportu ----------

export interface ResearchExportInput {
  code: string;
  enrolledAt: number;
  timeZone: string;
  appVersion: string;
  tasks: readonly Task[];
  sessions: readonly FocusSession[];
  notes: readonly Note[];
  categories: readonly Category[];
}

/** Minuty z ms, zaokrąglone do 0,1 min. */
function toMin(ms: number): number {
  return Math.round((ms / MIN_MS) * 10) / 10;
}

/**
 * Eksport badawczy: tylko rekordy nieusunięte, z czasem ≥ `enrolledAt`
 * (zadanie: `doneAt` jeśli ukończone, inaczej `createdAt`; sesja: `startedAt`). Zakończone
 * sesje z `accumulatedActiveMs < MIN_COUNTED_MS` pomijane (§7.1).
 * Wynik walidowany `ResearchExportSchema` — rzuca przy niepoprawnym kodzie.
 */
export function buildResearchExport(input: ResearchExportInput): ResearchExport {
  const { enrolledAt, timeZone } = input;
  const categoryKey = new Map(input.categories.map((c) => [c.id, c.key]));
  const stamped: { at: number; event: ResearchEvent }[] = [];

  const base = (id: string, at: number) => {
    const day = studyDay(enrolledAt, at, timeZone);
    return {
      event_id: researchEventId(input.code, id),
      study_day: day,
      local_hour: new TZDate(at, timeZone).getHours(),
      phase: studyPhase(day),
    };
  };

  for (const t of input.tasks) {
    const at = t.done && t.doneAt !== undefined ? t.doneAt : t.createdAt;
    if (t.deletedAt !== undefined || at < enrolledAt) continue;
    stamped.push({
      at,
      event: {
        type: 'task',
        ...base(t.id, at),
        estimate_initial_min: t.estimateInitialMin ?? null,
        estimate_final_min: t.estimateMin ?? null,
        suggested_min: t.suggestedMin ?? null,
        suggestion_decision: t.suggestionDecision ?? null,
        actual_min: t.actualMin,
        done: t.done,
        category: (t.categoryId !== undefined ? categoryKey.get(t.categoryId) : undefined) ?? null,
        source: t.source,
      },
    });
  }

  for (const s of input.sessions) {
    if (s.deletedAt !== undefined || s.startedAt < enrolledAt) continue;
    // §7.1: zakończone sesje < 1 min nie są liczone; trwające (running/paused) zostają
    const terminal = s.status === 'completed' || s.status === 'abandoned';
    if (terminal && s.accumulatedActiveMs < MIN_COUNTED_MS) continue;
    stamped.push({
      at: s.startedAt,
      event: {
        type: 'session',
        ...base(s.id, s.startedAt),
        planned_min: toMin(s.plannedMs),
        active_min: toMin(s.accumulatedActiveMs),
        status: s.status,
        distractions: s.distractions.map((d) => ({
          duration_s: Math.round(d.durationMs / 1000),
          reason: d.reason ?? null,
        })),
        clock_suspect: s.clockSuspect,
      },
    });
  }

  stamped.sort(
    (a, b) =>
      a.at - b.at ||
      (a.event.event_id < b.event.event_id ? -1 : a.event.event_id > b.event.event_id ? 1 : 0),
  );

  const liveNotes = input.notes.filter((n) => n.deletedAt === undefined);
  const byStatus = { seedling: 0, shrub: 0, tree: 0 };
  // Ruling 29 (1e): pary żywa notatka → żywy cel ≠ ona sama; martwe linki się nie liczą.
  const liveIds = new Set(liveNotes.map((n) => n.id));
  let links = 0;
  for (const n of liveNotes) {
    byStatus[n.status]++;
    links += liveLinkTargets(n, liveIds).size;
  }

  return ResearchExportSchema.parse({
    schema_version: RESEARCH_SCHEMA_VERSION,
    app_version: input.appVersion,
    study_code: input.code,
    events: stamped.map((s) => s.event),
    notes: { count: liveNotes.length, by_status: byStatus, links },
  });
}

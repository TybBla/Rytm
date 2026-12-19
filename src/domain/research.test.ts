import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import type { Category, FocusSession, Note, Task } from '../data/schemas';
import type { DayKey } from './day';
import {
  RESEARCH_SCHEMA_VERSION,
  ResearchExportSchema,
  STUDY_CODE_ALPHABET,
  buildResearchExport,
  isValidStudyCode,
  fnv1a64Hex,
  makeStudyCode,
  researchEventId,
  studyDay,
  studyPhase,
  surveyDue,
  type ResearchExport,
} from './research';

const TZ = 'Europe/Warsaw';
const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

/** 2026-12-18 23:50 w Warszawie (UTC+1). */
const ENROLL = Date.UTC(2026, 11, 18, 22, 50);

/** Deterministyczny generator [0,1) z listy. */
function seq(values: readonly number[]): () => number {
  let i = 0;
  return () => {
    const v = values[i % values.length];
    i++;
    if (v === undefined) throw new Error('empty');
    return v;
  };
}

const meta = (id: string, createdAt: number) => ({
  id,
  createdAt,
  updatedAt: createdAt,
  fieldClock: {},
});

describe('studyDay', () => {
  it('zapis 23:50, now następnego dnia 00:10 → dzień 2', () => {
    expect(studyDay(ENROLL, ENROLL + 20 * MIN, TZ)).toBe(2);
  });
  it('ten sam dzień → 1', () => {
    expect(studyDay(ENROLL, ENROLL, TZ)).toBe(1);
    expect(studyDay(ENROLL, ENROLL + 9 * MIN, TZ)).toBe(1);
  });
  it('liczy dni kalendarzowe także przez zmianę czasu (DST)', () => {
    // 2027-03-27 12:00 lokalnie (UTC+1) → 2027-03-29 12:00 lokalnie (UTC+2): 47 h, 3 dni kalendarzowe.
    const start = Date.UTC(2027, 2, 27, 11, 0);
    const end = Date.UTC(2027, 2, 29, 10, 0);
    expect(studyDay(start, end, TZ)).toBe(3);
  });
  it('w innej strefie ta sama chwila daje inny dzień', () => {
    // ENROLL = 22:50Z: w UTC to 18 XII, now 23:10Z to nadal 18 XII → dzień 1.
    expect(studyDay(ENROLL, ENROLL + 20 * MIN, 'UTC')).toBe(1);
  });
  it('przed zapisem → ≤ 0', () => {
    expect(studyDay(ENROLL, ENROLL - DAY, TZ)).toBe(0);
  });
});

describe('studyPhase', () => {
  it.each([
    [1, 'A'],
    [2, 'A'],
    [3, 'B'],
    [7, 'B'],
    [8, 'ended'],
    [30, 'ended'],
  ] as const)('dzień %i → %s', (day, phase) => {
    expect(studyPhase(day)).toBe(phase);
  });
  it.each([0, -1, 1.5, Number.NaN])('dzień %d → błąd', (day) => {
    expect(() => studyPhase(day)).toThrow(RangeError);
  });
});

describe('surveyDue', () => {
  it.each([
    [5, false, false],
    [6, false, true],
    [7, false, true],
    [6, true, false],
    [8, false, true],
  ] as const)('dzień %i, ukończona=%s → %s', (day, done, due) => {
    expect(surveyDue(day, done)).toBe(due);
  });
});

describe('kody badania', () => {
  it('alfabet ma 31 znaków bez I, L, O, 0, 1', () => {
    expect(STUDY_CODE_ALPHABET).toBe('ABCDEFGHJKMNPQRSTUVWXYZ23456789');
    expect(STUDY_CODE_ALPHABET).toHaveLength(31);
  });

  it('makeStudyCode → 8 znaków, isValidStudyCode === true', () => {
    const code = makeStudyCode(seq([0, 0.1, 0.2, 0.3, 0.5, 0.7, 0.99]));
    expect(code).toHaveLength(8);
    expect(isValidStudyCode(code)).toBe(true);
  });

  it('cyfra kontrolna = alfabet[Σ(i+1)·idx mod 31]', () => {
    // Siedem razy 'A' (idx 0) → suma 0 → 'A'.
    expect(makeStudyCode(() => 0)).toBe('AAAAAAAA');
    // 'B' (idx 1) ×7 → 1+2+…+7 = 28 → alfabet[28] = '7'.
    expect(makeStudyCode(() => 1.5 / 31)).toBe('BBBBBBB7');
  });

  it('każdy wygenerowany kod jest poprawny, a zamiana jednego znaku go unieważnia', async () => {
    await fc.assert(
      fc.property(
        fc.array(fc.double({ min: 0, max: 1, maxExcluded: true, noNaN: true }), {
          minLength: 7,
          maxLength: 7,
        }),
        fc.integer({ min: 0, max: 7 }),
        fc.integer({ min: 1, max: 30 }),
        (rs, pos, shift) => {
          const code = makeStudyCode(seq(rs));
          expect(isValidStudyCode(code)).toBe(true);
          const ch = code.charAt(pos);
          const idx = STUDY_CODE_ALPHABET.indexOf(ch);
          const other = STUDY_CODE_ALPHABET.charAt((idx + shift) % 31);
          const mutated = code.slice(0, pos) + other + code.slice(pos + 1);
          expect(isValidStudyCode(mutated)).toBe(false);
        },
      ),
    );
  });

  it.each([
    ['za krótki', 'AAAAAAA'],
    ['za długi', 'AAAAAAAAA'],
    ['małe litery', 'aaaaaaaa'],
    ['znak spoza alfabetu (O)', 'OAAAAAAA'],
    ['znak spoza alfabetu (0)', 'AAAAAAA0'],
    ['spacje', ' AAAAAAAA'],
    ['pusty', ''],
  ])('odrzuca: %s', (_, code) => {
    expect(isValidStudyCode(code)).toBe(false);
  });

  it('makeStudyCode odrzuca random() spoza [0,1)', () => {
    expect(() => makeStudyCode(() => 1)).toThrow(RangeError);
    expect(() => makeStudyCode(() => -0.1)).toThrow(RangeError);
    expect(() => makeStudyCode(() => Number.NaN)).toThrow(RangeError);
  });
});

// ---------- Eksport ----------

const CODE = makeStudyCode(seq([0.11, 0.22, 0.33, 0.44, 0.55, 0.66, 0.77]));

const SENSITIVE = [
  'Wizyta u dr Kowalskiego',
  'Zadzwonić do przychodni',
  'Wziąć skierowanie',
  'Zapytać o wyniki',
  'Terapia',
  'Notatka prywatna',
  'Treść notatki o zdrowiu',
] as const;

const categories: Category[] = [
  { ...meta('cat-study', ENROLL - DAY), key: 'study', color: 'sage', icon: 'book' },
  { ...meta('cat-custom', ENROLL - DAY), key: 'custom', name: 'Terapia', color: 'blue', icon: 'x' },
];

const sensitiveTask: Task = {
  ...meta('task-sensitive', ENROLL + HOUR),
  title: 'Wizyta u dr Kowalskiego',
  firstStep: 'Zadzwonić do przychodni',
  categoryId: 'cat-custom',
  plannedFor: '2026-12-19' as DayKey, // cast: test fixture, format YYYY-MM-DD
  plannedStart: '10:30',
  estimateInitialMin: 30,
  estimateMin: 40,
  suggestedMin: 40,
  suggestionDecision: 'accepted',
  actualMin: 45,
  done: true,
  doneAt: ENROLL + 2 * DAY,
  steps: [
    { id: 's1', text: 'Wziąć skierowanie', done: true, source: 'user' },
    { id: 's2', text: 'Zapytać o wyniki', done: false, source: 'ai' },
  ],
  source: 'user',
};

const studyTask: Task = {
  ...meta('task-study', ENROLL + 30 * MIN),
  title: 'Rozdział 2',
  categoryId: 'cat-study',
  actualMin: 0,
  done: false,
  source: 'ai',
};

const noCategoryTask: Task = {
  ...meta('task-nocat', ENROLL + 40 * MIN),
  title: 'Bez kategorii',
  categoryId: 'cat-missing',
  actualMin: 0,
  done: false,
  source: 'user',
};

const beforeEnrollTask: Task = {
  ...meta('task-before', ENROLL - HOUR),
  title: 'Przed zapisem',
  actualMin: 0,
  done: false,
  source: 'user',
};

const deletedTask: Task = {
  ...meta('task-deleted', ENROLL + HOUR),
  deletedAt: ENROLL + 2 * HOUR,
  title: 'Usunięte',
  actualMin: 0,
  done: false,
  source: 'user',
};

const session: FocusSession = {
  ...meta('session-1', ENROLL + 3 * DAY),
  taskId: 'task-sensitive',
  deviceId: 'device-xyz',
  status: 'completed',
  plannedMs: 25 * MIN,
  accumulatedActiveMs: 24 * MIN + 30_000,
  lastResumeEpoch: null,
  lastResumePerf: null,
  startedAt: ENROLL + 3 * DAY, // 2026-12-21 23:50 lokalnie → dzień 4, godzina 23
  endedAt: ENROLL + 3 * DAY + 25 * MIN,
  clockSuspect: true,
  distractions: [
    { at: ENROLL + 3 * DAY + 5 * MIN, durationMs: 12_400, reason: 'study' },
    { at: ENROLL + 3 * DAY + 9 * MIN, durationMs: 3_000 },
  ],
  noteId: 'note-1',
};

const beforeSession: FocusSession = {
  ...session,
  id: 'session-before',
  startedAt: ENROLL - MIN,
  endedAt: ENROLL + 24 * MIN,
};
const deletedSession: FocusSession = { ...session, id: 'session-deleted', deletedAt: ENROLL };

const notes: Note[] = [
  {
    ...meta('note-1', ENROLL + HOUR),
    title: 'Notatka prywatna',
    doc: {
      type: 'doc',
      content: [
        { type: 'paragraph', content: [{ type: 'text', text: 'Treść notatki o zdrowiu' }] },
      ],
    },
    status: 'seedling',
    linkedNoteIds: ['note-2', 'note-3'],
  },
  {
    ...meta('note-2', ENROLL - DAY),
    title: 'Druga',
    doc: { type: 'doc' },
    status: 'tree',
    linkedNoteIds: ['note-1'],
  },
  {
    ...meta('note-3', ENROLL),
    deletedAt: ENROLL + MIN,
    title: 'Usunięta',
    doc: { type: 'doc' },
    status: 'shrub',
    linkedNoteIds: ['note-1', 'note-2'],
  },
];

const eid = (recordId: string): string => researchEventId(CODE, recordId);

function build(): ResearchExport {
  return buildResearchExport({
    code: CODE,
    enrolledAt: ENROLL,
    timeZone: TZ,
    appVersion: '0.1.0',
    tasks: [sensitiveTask, studyTask, noCategoryTask, beforeEnrollTask, deletedTask],
    sessions: [session, beforeSession, deletedSession],
    notes,
    categories,
  });
}

function allStrings(v: unknown): string[] {
  if (typeof v === 'string') return [v];
  if (Array.isArray(v)) return v.flatMap(allStrings);
  if (v !== null && typeof v === 'object') return Object.values(v).flatMap(allStrings);
  return [];
}

describe('buildResearchExport', () => {
  it('nie zawiera wolnego tekstu ani nazw kategorii użytkownika', () => {
    const json = JSON.stringify(build());
    for (const s of SENSITIVE) expect(json).not.toContain(s);
    expect(json).not.toContain('device-xyz');
  });

  it('nie zawiera dat kalendarzowych ani znaczników czasu', () => {
    const exp = build();
    for (const s of allStrings(exp)) expect(s).not.toMatch(/\d{4}-\d{2}-\d{2}/);
    expect(JSON.stringify(exp)).not.toMatch(/\d{4}-\d{2}-\d{2}/);
    // Żadna liczba nie wygląda na epoch ms.
    expect(JSON.stringify(exp)).not.toMatch(/\d{12,}/);
  });

  it('przechodzi ResearchExportSchema.parse', () => {
    const exp = build();
    expect(ResearchExportSchema.parse(exp)).toEqual(exp);
  });

  it('nagłówek: wersja schematu, wersja aplikacji, kod', () => {
    const exp = build();
    expect(RESEARCH_SCHEMA_VERSION).toBe(1);
    expect(exp.schema_version).toBe(1);
    expect(exp.app_version).toBe('0.1.0');
    expect(exp.study_code).toBe(CODE);
  });

  it('pomija rekordy usunięte i sprzed zapisu', () => {
    const ids = build().events.map((e) => e.event_id);
    expect(ids).toEqual(['task-study', 'task-nocat', 'task-sensitive', 'session-1'].map(eid));
  });

  it('zadanie: liczby, decyzja, kategoria custom, dzień i godzina z doneAt', () => {
    const t = build().events.find((e) => e.event_id === eid('task-sensitive'));
    expect(t).toEqual({
      type: 'task',
      event_id: eid('task-sensitive'),
      study_day: 3, // doneAt = 2026-12-20 23:50
      local_hour: 23,
      phase: 'B',
      estimate_initial_min: 30,
      estimate_final_min: 40,
      suggested_min: 40,
      suggestion_decision: 'accepted',
      actual_min: 45,
      done: true,
      category: 'custom',
      source: 'user',
    });
  });

  it('zadanie nieukończone: czas z createdAt, brakujące pola → null', () => {
    const exp = build();
    expect(exp.events.find((e) => e.event_id === eid('task-study'))).toEqual({
      type: 'task',
      event_id: eid('task-study'),
      study_day: 2, // createdAt = 2026-12-19 00:20
      local_hour: 0,
      phase: 'A',
      estimate_initial_min: null,
      estimate_final_min: null,
      suggested_min: null,
      suggestion_decision: null,
      actual_min: 0,
      done: false,
      category: 'study',
      source: 'ai',
    });
    const nocat = exp.events.find((e) => e.event_id === eid('task-nocat'));
    expect(nocat).toMatchObject({ category: null });
  });

  it('zadanie ukończone bez doneAt: czas z createdAt', () => {
    const exp = buildResearchExport({
      code: CODE,
      enrolledAt: ENROLL,
      timeZone: TZ,
      appVersion: '0.1.0',
      tasks: [{ ...studyTask, done: true }],
      sessions: [],
      notes: [],
      categories: [],
    });
    expect(exp.events).toEqual([
      expect.objectContaining({ study_day: 2, local_hour: 0, done: true, category: null }),
    ]);
    expect(exp.notes).toEqual({
      count: 0,
      by_status: { seedling: 0, shrub: 0, tree: 0 },
      links: 0,
    });
  });

  it('zadanie bez categoryId → null; równy czas sortowany po event_id', () => {
    const noCat: Task = {
      ...meta('b-task', ENROLL + HOUR),
      title: 'x',
      actualMin: 0,
      done: false,
      source: 'user',
    };
    const exp = buildResearchExport({
      code: CODE,
      enrolledAt: ENROLL,
      timeZone: TZ,
      appVersion: '0.1.0',
      tasks: [
        noCat,
        { ...noCat, id: 'c-task' },
        { ...noCat, id: 'a-task' },
        { ...noCat, id: 'b-task' },
      ],
      sessions: [],
      notes: [],
      categories,
    });
    const expected = ['a-task', 'b-task', 'b-task', 'c-task'].map(eid).sort();
    expect(exp.events.map((e) => e.event_id)).toEqual(expected);
    expect(exp.events[0]).toMatchObject({ category: null });
  });

  it('sesja: minuty, rozproszenia w sekundach, clock_suspect', () => {
    const s = build().events.find((e) => e.event_id === eid('session-1'));
    expect(s).toEqual({
      type: 'session',
      event_id: eid('session-1'),
      study_day: 4,
      local_hour: 23,
      phase: 'B',
      planned_min: 25,
      active_min: 24.5,
      status: 'completed',
      distractions: [
        { duration_s: 12, reason: 'study' },
        { duration_s: 3, reason: null },
      ],
      clock_suspect: true,
    });
  });

  it('sesje zakończone krótsze niż MIN_COUNTED_MS pominięte; trwające zostają (§7.1)', () => {
    const at = ENROLL + HOUR;
    const mk = (id: string, status: FocusSession['status'], ms: number): FocusSession => ({
      ...session,
      ...meta(id, at),
      status,
      accumulatedActiveMs: ms,
      startedAt: at,
      endedAt: status === 'completed' || status === 'abandoned' ? at + ms : null,
    });
    const exp = buildResearchExport({
      code: CODE,
      enrolledAt: ENROLL,
      timeZone: TZ,
      appVersion: '0.1.0',
      tasks: [],
      sessions: [
        mk('s-short-done', 'completed', MIN - 1),
        mk('s-short-abandoned', 'abandoned', 10_000),
        mk('s-min-done', 'completed', MIN),
        mk('s-short-running', 'running', 5_000),
        mk('s-short-paused', 'paused', 0),
      ],
      notes: [],
      categories,
    });
    expect(exp.events.map((e) => e.event_id).sort()).toEqual(
      ['s-min-done', 's-short-running', 's-short-paused'].map(eid).sort(),
    );
  });

  it('notatki: tylko liczniki z nieusuniętych (linki tylko do żywych celów)', () => {
    expect(build().notes).toEqual({
      count: 2,
      by_status: { seedling: 1, shrub: 0, tree: 1 },
      links: 2,
    });
  });

  it('notatki: links liczy pary żywa → żywa ≠ ona sama, bez tytułów i treści', () => {
    const body = (s: string): Note['doc'] => ({
      type: 'doc',
      content: [{ type: 'paragraph', content: [{ type: 'text', text: s }] }],
    });
    const base: { status: Note['status'] } = { status: 'seedling' };
    const exp = buildResearchExport({
      code: CODE,
      enrolledAt: ENROLL,
      timeZone: TZ,
      appVersion: '0.1.0',
      tasks: [],
      sessions: [],
      notes: [
        {
          ...meta('note-a', ENROLL),
          ...base,
          title: 'Notatka A',
          doc: body('Treść A'),
          linkedNoteIds: ['note-b', 'note-x', 'note-a', 'note-b'],
        },
        {
          ...meta('note-b', ENROLL),
          ...base,
          title: 'Notatka B',
          doc: body('Treść B'),
          linkedNoteIds: ['note-a'],
        },
        {
          ...meta('note-x', ENROLL),
          ...base,
          deletedAt: ENROLL,
          title: 'Notatka X',
          doc: body('Treść X'),
          linkedNoteIds: ['note-a'],
        },
      ],
      categories: [],
    });
    expect(exp.notes).toEqual({
      count: 2,
      by_status: { seedling: 2, shrub: 0, tree: 0 },
      links: 2,
    });
    const json = JSON.stringify(exp);
    for (const s of ['Notatka A', 'Notatka B', 'Notatka X', 'Treść', 'note-']) {
      expect(json).not.toContain(s);
    }
  });

  it('odrzuca niepoprawny kod badania', () => {
    expect(() =>
      buildResearchExport({
        code: 'AAAAAAAB',
        enrolledAt: ENROLL,
        timeZone: TZ,
        appVersion: '0.1.0',
        tasks: [],
        sessions: [],
        notes: [],
        categories: [],
      }),
    ).toThrow();
  });

  it('schemat odrzuca dodatkowe pola (np. tytuł)', () => {
    const exp = build();
    const first = exp.events[0];
    expect(first).toBeDefined();
    const bad = { ...exp, events: [{ ...first, title: 'x' }] };
    expect(ResearchExportSchema.safeParse(bad).success).toBe(false);
    expect(ResearchExportSchema.safeParse({ ...exp, extra: 1 }).success).toBe(false);
  });
});

describe('event_id (pseudonim rekordu)', () => {
  it('FNV-1a 64: wektory referencyjne', () => {
    expect(fnv1a64Hex('')).toBe('cbf29ce484222325');
    expect(fnv1a64Hex('a')).toBe('af63dc4c8601ec8c');
    expect(fnv1a64Hex('foobar')).toBe('85944171f73967e8');
  });

  it('FNV-1a 64 koduje znaki spoza ASCII jako UTF-8', () => {
    expect(fnv1a64Hex('ą')).toBe(fnv1a64Hex('\u0105'));
    expect(fnv1a64Hex('ą')).not.toBe(fnv1a64Hex('a'));
    expect(fnv1a64Hex('ą')).toMatch(/^[0-9a-f]{16}$/);
  });

  it('= hash `${kod}:${id}`, 16 znaków hex', () => {
    expect(researchEventId(CODE, 'task-1')).toBe(fnv1a64Hex(`${CODE}:task-1`));
    expect(researchEventId(CODE, 'task-1')).toMatch(/^[0-9a-f]{16}$/);
  });

  it('nigdy nie równa się ani nie zawiera id rekordu', () => {
    const exp = build();
    const recordIds = ['task-sensitive', 'task-study', 'task-nocat', 'session-1'];
    for (const e of exp.events) {
      for (const id of recordIds) {
        expect(e.event_id).not.toBe(id);
        expect(e.event_id).not.toContain(id);
      }
    }
    const json = JSON.stringify(exp);
    for (const id of recordIds) expect(json).not.toContain(id);
  });

  it('UUIDv7 rekordu (ze znacznikiem czasu) nie przecieka do eksportu', () => {
    const uuid = '019b3a2f-6c00-7abc-8def-0123456789ab';
    const exp = buildResearchExport({
      code: CODE,
      enrolledAt: ENROLL,
      timeZone: TZ,
      appVersion: '0.1.0',
      tasks: [{ ...studyTask, id: uuid }],
      sessions: [],
      notes: [],
      categories: [],
    });
    const json = JSON.stringify(exp);
    expect(json).not.toContain(uuid);
    expect(json).not.toContain(uuid.slice(0, 8));
    expect(json).not.toContain(uuid.replaceAll('-', '').slice(0, 12));
  });

  it('ten sam rekord → ten sam event_id w dwóch eksportach', () => {
    expect(build().events.map((e) => e.event_id)).toEqual(build().events.map((e) => e.event_id));
  });

  it('inny kod badania → inny event_id dla tego samego rekordu', async () => {
    const other = makeStudyCode(seq([0.9, 0.8, 0.7, 0.6, 0.5, 0.4, 0.3]));
    expect(other).not.toBe(CODE);
    const ids = (code: string) =>
      buildResearchExport({
        code,
        enrolledAt: ENROLL,
        timeZone: TZ,
        appVersion: '0.1.0',
        tasks: [studyTask],
        sessions: [session],
        notes: [],
        categories: [],
      }).events.map((e) => e.event_id);
    const a = ids(CODE);
    const b = ids(other);
    expect(a).toHaveLength(2);
    for (const x of a) expect(b).not.toContain(x);
    await fc.assert(
      fc.property(fc.string({ minLength: 1 }), (recordId) => {
        expect(researchEventId(CODE, recordId)).not.toBe(researchEventId(other, recordId));
      }),
    );
  });
});

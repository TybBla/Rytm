/** Shared fast-check generators. Later tasks add entity arbitraries here. */
import * as fc from 'fast-check';
import type { BackupTables } from '../data/backup';
import {
  DEFAULT_CATEGORIES,
  DEFAULT_CATEGORY_ID,
  PLANT_ID,
  RESEARCH_ID,
  SETTINGS_ID,
  type Category,
  type Deadline,
  type FocusSession,
  type Note,
  type PlantStateRecord,
  type RecordMeta,
  type ResearchState,
  type Settings,
  type Task,
} from '../data/schemas';
import { addDays, type DayKey } from '../domain/day';
import {
  CALLOUT_COLORS,
  CALLOUT_EMOJI,
  extractLinkedNoteIds,
  NOTE_HIGHLIGHTS,
  NOTE_TEXT_COLORS,
  ORDERED_LIST_TYPES,
  TEXT_ALIGNS,
  WIKI_LINK,
  type NoteDoc,
  type NoteMark,
  type NoteNode,
} from '../domain/noteDoc';
import type { CompletedEstimate } from '../domain/realism';
import type { SessionCommand } from '../domain/session';
import type { StatsSession } from '../domain/stats';

const MIN = 60_000;

/** Planned session length: 1–120 min, whole minutes. */
export const plannedMsArb: fc.Arbitrary<number> = fc
  .integer({ min: 1, max: 120 })
  .map((m) => m * MIN);

type StepKind = 'pause' | 'resume' | 'extend' | 'finish' | 'abandon' | 'tick';

interface Step {
  kind: StepKind;
  dNow: number;
  dPerf: number;
  ms: number;
}

function stepArb(allowBackwards: boolean): fc.Arbitrary<Step> {
  const small = fc.integer({ min: 0, max: 10 * MIN });
  // Mostly small steps, sometimes a big wall-clock jump (sleep / manual change).
  const dNow = allowBackwards
    ? fc.oneof(small, fc.integer({ min: -3 * 60 * MIN, max: 3 * 60 * MIN }))
    : fc.oneof(small, fc.integer({ min: 0, max: 3 * 60 * MIN }));
  return fc.record({
    kind: fc.constantFrom<StepKind>(
      'tick',
      'tick',
      'tick',
      'pause',
      'resume',
      'extend',
      'finish',
      'abandon',
    ),
    dNow,
    dPerf: small,
    ms: fc.integer({ min: 1, max: 30 }).map((m) => m * MIN),
  });
}

function toCommands(start: number, steps: readonly Step[]): SessionCommand[] {
  let now = start;
  let perf = 0;
  return steps.map((st): SessionCommand => {
    now += st.dNow;
    perf += st.dPerf;
    switch (st.kind) {
      case 'extend':
        return { type: 'extend', ms: st.ms };
      default:
        return { type: st.kind, now, perf };
    }
  });
}

export interface SessionScenario {
  plannedMs: number;
  startNow: number;
  commands: SessionCommand[];
}

/**
 * Random command sequences for a session started at `startNow` with perf 0.
 * Default: `now` and `perf` never decrease (but may diverge — clock jumps forward).
 * With `allowBackwards`, `now` may also move back.
 */
export function sessionScenarioArb(
  opts: { allowBackwards?: boolean } = {},
): fc.Arbitrary<SessionScenario> {
  const allowBackwards = opts.allowBackwards ?? false;
  return fc
    .record({
      plannedMs: plannedMsArb,
      startNow: fc.integer({ min: 1_700_000_000_000, max: 1_900_000_000_000 }),
      steps: fc.array(stepArb(allowBackwards), { maxLength: 40 }),
    })
    .map(({ plannedMs, startNow, steps }) => ({
      plannedMs,
      startNow,
      commands: toCommands(startNow, steps),
    }));
}

/** A completed task with an estimate (some invalid: missing/zero estimate, zero actual, wild ratios). */
const completedEstimateFieldsArb = fc.record({
  estimateMin: fc.option(fc.oneof(fc.constant(0), fc.integer({ min: 1, max: 240 })), {
    nil: undefined,
  }),
  actualMin: fc.oneof(fc.constant(0), fc.double({ min: 0.1, max: 1500, noNaN: true })),
  categoryId: fc.option(fc.constantFrom('a', 'b', 'c'), { nil: undefined }),
});

/** History of completed tasks with pairwise distinct `doneAt`. */
export const completedHistoryArb: fc.Arbitrary<CompletedEstimate[]> = fc
  .uniqueArray(fc.integer({ min: 1_700_000_000_000, max: 1_900_000_000_000 }), {
    maxLength: 25,
  })
  .chain((times) =>
    fc
      .array(completedEstimateFieldsArb, { minLength: times.length, maxLength: times.length })
      .map((fields) => fields.map((f, i): CompletedEstimate => ({ ...f, doneAt: times[i] ?? 0 }))),
  );

// ---------- Statystyki ----------

/** Środek zakresu dat dla statystyk (2026-06-15 12:00 UTC). */
export const STATS_ANCHOR_MS = Date.UTC(2026, 5, 15, 12);
const DAY_MS = 86_400_000;
const statsEpochArb = fc.integer({
  min: STATS_ANCHOR_MS - 60 * DAY_MS,
  max: STATS_ANCHOR_MS + 60 * DAY_MS,
});

/** Sesja do statystyk: wszystkie statusy, 0–3 h aktywnie, ±60 dni od kotwicy, czasem usunięta. */
export const statsSessionArb: fc.Arbitrary<StatsSession> = fc.record(
  {
    status: fc.constantFrom('running', 'paused', 'completed', 'abandoned'),
    accumulatedActiveMs: fc.oneof(
      fc.integer({ min: 0, max: 2 * MIN }),
      fc.integer({ min: 0, max: 180 * MIN }),
    ),
    startedAt: statsEpochArb,
    deletedAt: statsEpochArb,
  },
  { requiredKeys: ['status', 'accumulatedActiveMs', 'startedAt'] },
);

/** Ukończone zadanie ±60 dni od kotwicy; r z [0,05; 8], czasem bez szacunku lub z zerem. */
export const completedEstimateArb: fc.Arbitrary<CompletedEstimate> = fc
  .record({
    estimateMin: fc.option(fc.oneof(fc.constant(0), fc.integer({ min: 1, max: 240 })), {
      nil: undefined,
      freq: 8,
    }),
    r: fc.oneof(fc.constant(0), fc.double({ min: 0.05, max: 8, noNaN: true })),
    doneAt: statsEpochArb,
    categoryId: fc.option(fc.constantFrom('a', 'b', 'c'), { nil: undefined }),
  })
  .map(({ estimateMin, r, doneAt, categoryId }) => ({
    estimateMin,
    actualMin: (estimateMin ?? 30) * r,
    doneAt,
    categoryId,
  }));

// ---------- Encje (rekordy zgodne ze schematami, stabilne przy parse) ----------

const EPOCH_MIN = 1_600_000_000_000;
const EPOCH_MAX = 1_900_000_000_000;
const epochArb = fc.integer({ min: EPOCH_MIN, max: EPOCH_MAX });
const idArb = fc.uuid();
const BASE_DAY = '2020-01-01' as DayKey; // cast: literał poprawnej daty

export const dayKeyArb: fc.Arbitrary<DayKey> = fc
  .integer({ min: 0, max: 4000 })
  .map((n) => addDays(BASE_DAY, n));

const timeOfDayArb = fc
  .tuple(fc.integer({ min: 0, max: 23 }), fc.integer({ min: 0, max: 59 }))
  .map(([h, m]) => `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`);

const positiveMinArb = fc.double({ min: 0.5, max: 600, noNaN: true });
const nonNegativeArb = fc.oneof(fc.constant(0), fc.double({ min: 0.1, max: 1500, noNaN: true }));

function metaArb(fields: readonly [string, ...string[]]): fc.Arbitrary<RecordMeta> {
  return fc.record(
    {
      id: idArb,
      createdAt: epochArb,
      updatedAt: epochArb,
      deletedAt: epochArb,
      // kopia: słownik fast-check może mieć prototyp null
      fieldClock: fc.dictionary(fc.constantFrom(...fields), epochArb).map((d) => ({ ...d })),
      ownerId: idArb,
    },
    { requiredKeys: ['id', 'createdAt', 'updatedAt', 'fieldClock'] },
  );
}

function withMeta<D extends object>(
  fields: readonly [string, ...string[]],
  data: fc.Arbitrary<D>,
): fc.Arbitrary<RecordMeta & D> {
  return fc.tuple(metaArb(fields), data).map(([m, d]) => ({ ...m, ...d }));
}

export const categoryArb: fc.Arbitrary<Category> = withMeta(
  ['key', 'name', 'color', 'icon'],
  fc.oneof(
    fc.record({
      key: fc.constantFrom('study', 'work', 'reading'),
      color: fc.string({ minLength: 1 }),
      icon: fc.string({ minLength: 1 }),
    }),
    fc.record({
      key: fc.constant('custom'),
      // już przycięta i niepusta — `trim()` schematu jej nie zmieni
      name: fc
        .string({ minLength: 1, maxLength: 40 })
        .map((s) => s.trim())
        .filter((s) => s.length > 0),
      color: fc.string({ minLength: 1 }),
      icon: fc.string({ minLength: 1 }),
    }),
  ),
);

const sourceArb = fc.constantFrom('user', 'ai');

export const taskArb: fc.Arbitrary<Task> = withMeta(
  ['title', 'done', 'doneAt', 'estimateMin', 'plannedFor'],
  fc.record(
    {
      title: fc.string(),
      firstStep: fc.string(),
      categoryId: idArb,
      plannedFor: dayKeyArb,
      plannedStart: timeOfDayArb,
      estimateInitialMin: positiveMinArb,
      estimateMin: positiveMinArb,
      suggestedMin: positiveMinArb,
      suggestionDecision: fc.constantFrom('accepted', 'rejected', 'none'),
      actualMin: nonNegativeArb,
      done: fc.boolean(),
      doneAt: epochArb,
      steps: fc.array(
        fc.record({ id: idArb, text: fc.string(), done: fc.boolean(), source: sourceArb }),
        { maxLength: 3 },
      ),
      source: sourceArb,
    },
    { requiredKeys: ['title', 'actualMin', 'done', 'source'] },
  ),
);

export const deadlineArb: fc.Arbitrary<Deadline> = withMeta(
  ['title', 'date'],
  fc.record(
    { title: fc.string(), date: dayKeyArb, categoryId: idArb },
    { requiredKeys: ['title', 'date'] },
  ),
);

export const focusSessionArb: fc.Arbitrary<FocusSession> = withMeta(
  ['status', 'accumulatedActiveMs', 'endedAt'],
  fc.record(
    {
      taskId: idArb,
      deviceId: idArb,
      status: fc.constantFrom('running', 'paused', 'completed', 'abandoned'),
      plannedMs: fc.integer({ min: 0, max: 7_200_000 }),
      accumulatedActiveMs: fc.integer({ min: 0, max: 7_200_000 }),
      lastResumeEpoch: fc.option(epochArb, { nil: null }),
      lastResumePerf: fc.option(fc.integer({ min: 0, max: 1e9 }), { nil: null }),
      startedAt: epochArb,
      endedAt: fc.option(epochArb, { nil: null }),
      clockSuspect: fc.boolean(),
      distractions: fc.array(
        fc.record(
          {
            at: epochArb,
            durationMs: fc.integer({ min: 0, max: 600_000 }),
            reason: fc.constantFrom('study', 'other'),
          },
          { requiredKeys: ['at', 'durationMs'] },
        ),
        { maxLength: 3 },
      ),
      noteId: idArb,
    },
    {
      requiredKeys: [
        'deviceId',
        'status',
        'plannedMs',
        'accumulatedActiveMs',
        'lastResumeEpoch',
        'lastResumePerf',
        'startedAt',
        'endedAt',
        'clockSuspect',
        'distractions',
      ],
    },
  ),
);

// ---------- Dokument notatki (kanoniczny: `normalizeDoc(d)` deep-equal `d`) ----------

/** Polskie znaki i znaki specjalne Markdownu. */
const NOTE_CHARS = Array.from('aąbcćeęlłnńoósśzźżAĄŁŚŻ01 |*[]`#_\\>-~!');
const noteTextArb = fc.string({
  unit: fc.constantFrom(...NOTE_CHARS),
  minLength: 1,
  maxLength: 12,
});

const optional = <T>(arb: fc.Arbitrary<T>): fc.Arbitrary<T | undefined> =>
  fc.option(arb, { nil: undefined });

/** Obiekt bez kluczy z `undefined`; pusty → `undefined` (jak w `normalizeDoc`). */
function compact(entries: Record<string, unknown>): Record<string, unknown> | undefined {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(entries)) if (v !== undefined) out[k] = v;
  return Object.keys(out).length > 0 ? out : undefined;
}

function mk(
  type: string,
  attrs: Record<string, unknown> | undefined,
  content?: NoteNode[],
  marks?: NoteMark[],
): NoteNode {
  const n: NoteNode = { type };
  if (attrs !== undefined) n.attrs = attrs;
  if (content !== undefined && content.length > 0) n.content = content;
  if (marks !== undefined && marks.length > 0) n.marks = marks;
  return n;
}

const markArb: fc.Arbitrary<NoteMark> = fc.oneof(
  fc.constantFrom('bold', 'italic', 'underline', 'strike').map((type) => ({ type })),
  fc
    .constantFrom('https://example.org/a', 'http://example.org', 'mailto:a@example.org')
    .map((href) => ({ type: 'link', attrs: { href } })),
  fc.constantFrom(...NOTE_TEXT_COLORS).map((color) => ({ type: 'noteColor', attrs: { color } })),
  fc.constantFrom(...NOTE_HIGHLIGHTS).map((color) => ({ type: 'noteHighlight', attrs: { color } })),
);

/** Znaczniki bez duplikatów typu; `code` zawsze sam. */
const marksArb: fc.Arbitrary<NoteMark[]> = fc.oneof(
  { weight: 4, arbitrary: fc.uniqueArray(markArb, { selector: (m) => m.type, maxLength: 3 }) },
  { weight: 1, arbitrary: fc.constant<NoteMark[]>([{ type: 'code' }]) },
);

const noteIdArb = fc.oneof(fc.constantFrom('a', 'b', 'self'), fc.uuid());

const inlineArb: fc.Arbitrary<NoteNode> = fc.oneof(
  {
    weight: 6,
    arbitrary: fc.tuple(noteTextArb, marksArb).map(([text, marks]) => {
      const n: NoteNode = { type: 'text', text };
      if (marks.length > 0) n.marks = marks;
      return n;
    }),
  },
  {
    weight: 1,
    arbitrary: marksArb.map((marks) => mk('hardBreak', undefined, undefined, marks)),
  },
  {
    weight: 2,
    arbitrary: fc
      .tuple(
        noteIdArb,
        fc.string({ unit: fc.constantFrom(...NOTE_CHARS), maxLength: 20 }),
        marksArb,
      )
      .map(([noteId, label, marks]) => mk(WIKI_LINK, { noteId, label }, undefined, marks)),
  },
);

const inlinesArb = fc.array(inlineArb, { maxLength: 4 });
const alignArb = optional(fc.constantFrom(...TEXT_ALIGNS));

const paragraphArb: fc.Arbitrary<NoteNode> = fc
  .tuple(alignArb, inlinesArb)
  .map(([textAlign, c]) => mk('paragraph', compact({ textAlign }), c));

const leafBlockArb: fc.Arbitrary<NoteNode> = fc.oneof(
  { weight: 5, arbitrary: paragraphArb },
  {
    weight: 2,
    arbitrary: fc
      .tuple(optional(fc.integer({ min: 1, max: 3 })), alignArb, inlinesArb)
      .map(([level, textAlign, c]) => mk('heading', compact({ level, textAlign }), c)),
  },
  {
    weight: 1,
    arbitrary: fc
      .tuple(
        optional(fc.constantFrom('ts', 'js', 'python', 'sql')),
        fc.array(noteTextArb, { maxLength: 3 }),
      )
      .map(([language, texts]) =>
        mk(
          'codeBlock',
          compact({ language }),
          texts.map((text): NoteNode => ({ type: 'text', text })),
        ),
      ),
  },
  { weight: 1, arbitrary: fc.constant<NoteNode>({ type: 'horizontalRule' }) },
);

const cellAttrsArb = fc
  .record(
    {
      colspan: fc.integer({ min: 1, max: 3 }),
      rowspan: fc.integer({ min: 1, max: 3 }),
      colwidth: fc.array(fc.integer({ min: 1, max: 400 }), { minLength: 1, maxLength: 3 }),
    },
    { requiredKeys: [] },
  )
  .map((a) => compact(a));

/** Bloki o zagnieżdżeniu ≤ `depth` poziomów kontenerów. */
function blockArb(depth: number): fc.Arbitrary<NoteNode> {
  if (depth <= 0) return leafBlockArb;
  const inner = fc.array(blockArb(depth - 1), { minLength: 1, maxLength: 2 });
  const itemBody = fc
    .tuple(paragraphArb, fc.array(blockArb(depth - 1), { maxLength: 1 }))
    .map(([first, rest]) => [first, ...rest]);
  const items = (type: 'listItem' | 'taskItem') =>
    fc.array(
      fc
        .tuple(itemBody, optional(fc.boolean()))
        .map(([c, checked]) => mk(type, type === 'taskItem' ? compact({ checked }) : undefined, c)),
      { minLength: 1, maxLength: 3 },
    );
  return fc.oneof(
    { weight: 4, arbitrary: leafBlockArb },
    { weight: 1, arbitrary: items('listItem').map((c) => mk('bulletList', undefined, c)) },
    {
      weight: 1,
      arbitrary: fc
        .tuple(
          optional(fc.integer({ min: 1, max: 50 })),
          // '1' = brak typu (postać kanoniczna normalizeDoc)
          optional(fc.constantFrom(...ORDERED_LIST_TYPES.filter((t) => t !== '1'))),
          items('listItem'),
        )
        .map(([start, type, c]) => mk('orderedList', compact({ start, type }), c)),
    },
    { weight: 1, arbitrary: items('taskItem').map((c) => mk('taskList', undefined, c)) },
    { weight: 1, arbitrary: inner.map((c) => mk('blockquote', undefined, c)) },
    {
      weight: 1,
      arbitrary: fc
        .tuple(fc.constantFrom(...CALLOUT_EMOJI), fc.constantFrom(...CALLOUT_COLORS), inner)
        .map(([emoji, color, c]) => mk('callout', { emoji, color }, c)),
    },
    {
      weight: 1,
      arbitrary: fc
        .array(
          fc.array(
            fc
              .tuple(fc.constantFrom('tableCell', 'tableHeader'), cellAttrsArb, inner)
              .map(([type, a, c]) => mk(type, a, c)),
            { minLength: 1, maxLength: 3 },
          ),
          { minLength: 1, maxLength: 3 },
        )
        .map((rows) =>
          mk(
            'table',
            undefined,
            rows.map((cells) => mk('tableRow', undefined, cells)),
          ),
        ),
    },
  );
}

/**
 * Realistyczne, poprawne dokumenty z całego podzbioru (głębokość kontenerów ≤ 3),
 * już w postaci kanonicznej `normalizeDoc`.
 */
export const noteDocArb: fc.Arbitrary<NoteDoc> = fc
  .array(blockArb(3), { minLength: 1, maxLength: 4 })
  .map((content) => ({ type: 'doc', content }));

// ---------- „Brudne” dokumenty (dla idempotencji normalizeDoc) ----------

/** Typy z białej listy `normalizeDoc` + kilka nieznanych. */
const MESSY_TYPES = [
  'doc',
  'paragraph',
  'heading',
  'text',
  'hardBreak',
  'bulletList',
  'orderedList',
  'listItem',
  'taskList',
  'taskItem',
  'blockquote',
  'horizontalRule',
  'codeBlock',
  'callout',
  'table',
  'tableRow',
  'tableHeader',
  'tableCell',
  WIKI_LINK,
  'image',
  'mention',
  'columns',
  'constructor',
] as const;

const junkArb: fc.Arbitrary<unknown> = fc.oneof(
  fc.constant(null),
  fc.boolean(),
  fc.integer({ min: -3, max: 300 }),
  fc.double({ noNaN: false }),
  fc.string({ maxLength: 6 }),
  fc.array(fc.integer({ min: -1, max: 500 }), { maxLength: 3 }),
);

const messyAttrValue: Record<string, fc.Arbitrary<unknown>> = {
  level: fc.integer({ min: 0, max: 6 }),
  textAlign: fc.constantFrom(...TEXT_ALIGNS, 'diagonal'),
  start: fc.integer({ min: -1, max: 5 }),
  type: fc.constantFrom(...ORDERED_LIST_TYPES, 'x'),
  checked: fc.oneof(fc.boolean(), fc.constant('yes')),
  language: fc.oneof(fc.constantFrom('ts', '', 'x'.repeat(40)), fc.constant(null)),
  emoji: fc.constantFrom(...CALLOUT_EMOJI, '🔥'),
  color: fc.constantFrom(...CALLOUT_COLORS, ...NOTE_TEXT_COLORS, ...NOTE_HIGHLIGHTS, '#f00'),
  colspan: fc.integer({ min: 0, max: 3 }),
  rowspan: fc.integer({ min: 0, max: 3 }),
  colwidth: fc.oneof(
    fc.array(fc.integer({ min: 0, max: 300 }), { maxLength: 3 }),
    fc.constant(null),
  ),
  noteId: fc.constantFrom('a', 'b', 'self', '', '  ', 'x'.repeat(70)),
  label: fc.string({ unit: fc.constantFrom(...NOTE_CHARS), maxLength: 8 }),
  href: fc.constantFrom(
    'https://example.org',
    'mailto:a@example.org',
    'javascript:alert(1)',
    'nie url',
    '',
  ),
};

const messyAttrsArb: fc.Arbitrary<Record<string, unknown>> = fc
  .uniqueArray(fc.constantFrom(...Object.keys(messyAttrValue)), { maxLength: 4 })
  .chain((keys) =>
    fc.tuple(
      ...keys.map((k) =>
        fc
          .oneof(
            { weight: 4, arbitrary: messyAttrValue[k] ?? junkArb },
            { weight: 1, arbitrary: junkArb },
          )
          .map((v): [string, unknown] => [k, v]),
      ),
    ),
  )
  .map((entries) => Object.fromEntries(entries));

const messyMarkArb: fc.Arbitrary<unknown> = fc.oneof(
  fc
    .tuple(
      fc.constantFrom(
        'bold',
        'italic',
        'underline',
        'strike',
        'code',
        'link',
        'noteColor',
        'noteHighlight',
        'fontFamily',
      ),
      fc.option(messyAttrsArb, { nil: undefined }),
    )
    .map(([type, attrs]) => (attrs === undefined ? { type } : { type, attrs })),
  junkArb,
);

const messyTextArb = fc.string({
  unit: fc.constantFrom(...NOTE_CHARS),
  minLength: 1,
  maxLength: 6,
});

/** Węzeł z losowym typem, atrybutami, znacznikami, tekstem i dziećmi w złych miejscach. */
const messyNodeArb: fc.Arbitrary<unknown> = fc.letrec<{ node: unknown }>((tie) => ({
  node: fc.oneof(
    { depthSize: 'small', withCrossShrink: true },
    { weight: 1, arbitrary: junkArb },
    {
      weight: 3,
      arbitrary: fc
        .tuple(messyTextArb, fc.array(messyMarkArb, { maxLength: 3 }))
        .map(([text, marks]) => ({ type: 'text', text, marks })),
    },
    {
      weight: 6,
      arbitrary: fc
        .record(
          {
            type: fc.constantFrom(...MESSY_TYPES),
            attrs: messyAttrsArb,
            marks: fc.array(messyMarkArb, { maxLength: 3 }),
            text: fc.oneof(
              { weight: 3, arbitrary: messyTextArb },
              { weight: 1, arbitrary: junkArb },
            ),
            content: fc.array(tie('node'), { minLength: 1, maxLength: 4 }),
          },
          { requiredKeys: ['type'] },
        )
        .map((n) => ({ ...n })),
    },
  ),
})).node;

export const messyDocArb: fc.Arbitrary<unknown> = fc
  .array(messyNodeArb, { minLength: 1, maxLength: 5 })
  .map((content) => ({ type: 'doc', content }));

const WRAPPERS = [
  'blockquote',
  'callout',
  'bulletList',
  'listItem',
  'table',
  'tableRow',
  'tableCell',
  'columns',
  'paragraph',
] as const;

/** Brudny węzeł owinięty w ~60–70 losowych kontenerów (wokół `MAX_DOC_DEPTH`). */
export const deepMessyDocArb: fc.Arbitrary<unknown> = fc
  .tuple(
    fc.array(fc.constantFrom(...WRAPPERS), { minLength: 50, maxLength: 75 }),
    fc.array(
      fc.oneof(
        messyNodeArb,
        fc.constant({ type: 'text', text: 'x', marks: [{ type: 'bold' }] }),
        fc.constant({ type: WIKI_LINK, attrs: { noteId: 'a', label: 'A' } }),
        fc.constant({ type: 'hardBreak' }),
      ),
      { minLength: 1, maxLength: 4 },
    ),
  )
  .map(([wrappers, inner]) => {
    let content: unknown[] = inner;
    for (const type of wrappers) content = [{ type, content }];
    return { type: 'doc', content };
  });

export const noteArb: fc.Arbitrary<Note> = withMeta(
  ['title', 'doc', 'status', 'linkedNoteIds'],
  fc.record({
    title: fc.string(),
    doc: noteDocArb,
    status: fc.constantFrom('seedling', 'shrub', 'tree'),
  }),
).map((n) => ({ ...n, doc: { ...n.doc }, linkedNoteIds: extractLinkedNoteIds(n.doc, n.id) }));

export const plantArb: fc.Arbitrary<PlantStateRecord> = withMeta(
  ['growthPoints', 'health', 'strictMode'],
  fc.record({
    growthPoints: fc.nat({ max: 1000 }),
    health: fc.integer({ min: 1, max: 3 }),
    strictMode: fc.boolean(),
  }),
).map((p) => ({ ...p, id: PLANT_ID }));

export const settingsArb: fc.Arbitrary<Settings> = withMeta(
  ['theme', 'timeZone'],
  fc.record({
    // wszystkie pola z wartością domyślną obecne — parse niczego nie dopisze
    language: fc.constantFrom('pl', 'en', 'system'),
    theme: fc.constantFrom('light', 'dark', 'system'),
    calmView: fc.boolean(),
    listView: fc.constantFrom('blocks', 'timeline'),
    textScale: fc.constantFrom('normal', 'large', 'xlarge'),
    sessionMin: fc.integer({ min: 1, max: 120 }),
    breakMin: fc.integer({ min: 1, max: 60 }),
    graceSeconds: fc.integer({ min: 0, max: 60 }),
    soundOn: fc.boolean(),
    aiEnabled: fc.boolean(),
    timeZone: fc.constantFrom('Europe/Warsaw', 'UTC', 'America/New_York', 'Asia/Tokyo'),
  }),
).map((s) => ({ ...s, id: SETTINGS_ID }));

export const researchArb: fc.Arbitrary<ResearchState> = withMeta(
  ['uploadMode', 'studyCode'],
  fc.record(
    {
      studyCode: fc.string({ minLength: 1 }),
      enrolledAt: epochArb,
      consentAt: epochArb,
      uploadMode: fc.constantFrom('auto', 'file'),
      participantToken: fc.string({ minLength: 1 }),
      surveyCompletedAt: epochArb,
    },
    { requiredKeys: ['uploadMode'] },
  ),
).map((r) => ({ ...r, id: RESEARCH_ID }));

const rows = <T extends RecordMeta>(arb: fc.Arbitrary<T>) =>
  fc.uniqueArray(arb, { selector: (r) => r.id, maxLength: 6 });
const singleton = <T>(arb: fc.Arbitrary<T>) => fc.array(arb, { maxLength: 1 });

/** Losowa zawartość wszystkich tabel synchronizowanych (z tombstone'ami). */
export const backupTablesArb: fc.Arbitrary<BackupTables> = fc.record({
  categories: rows(categoryArb),
  tasks: rows(taskArb),
  deadlines: rows(deadlineArb),
  sessions: rows(focusSessionArb),
  notes: rows(noteArb),
  plant: singleton(plantArb),
  settings: singleton(settingsArb),
  research: singleton(researchArb),
});

const META_FIELDS: ReadonlySet<string> = new Set([
  'id',
  'createdAt',
  'updatedAt',
  'deletedAt',
  'fieldClock',
  'ownerId',
]);

/** Każde pole danych ma wpis w `fieldClock` (tak zapisuje aplikacja). */
function fullClock<T extends RecordMeta>(r: T): T {
  const fieldClock = { ...r.fieldClock };
  for (const k of Object.keys(r)) {
    if (!META_FIELDS.has(k) && fieldClock[k] === undefined) fieldClock[k] = r.updatedAt;
  }
  return { ...r, fieldClock };
}

/**
 * Kopia taka, jak wyeksportowałaby ją aplikacja: oba singletony ustawień i rośliny, trzy
 * kategorie domyślne (żywe lub z tombstone'em) i pełne zegary pól. Import takiego pliku nie
 * ma czego dopełniać ani normalizować, więc eksport po imporcie musi być identyczny.
 */
export const realisticBackupTablesArb: fc.Arbitrary<BackupTables> = fc
  .tuple(
    backupTablesArb,
    settingsArb,
    plantArb,
    fc.array(fc.option(epochArb), { minLength: 3, maxLength: 3 }),
  )
  .map(([t, settings, plant, tombstones]) => {
    const defaults: Category[] = DEFAULT_CATEGORIES.map((def, i): Category => {
      const base: Category = {
        ...def,
        id: DEFAULT_CATEGORY_ID[def.key],
        createdAt: EPOCH_MIN,
        updatedAt: EPOCH_MIN,
        fieldClock: {},
      };
      const gone = tombstones[i];
      return gone === null || gone === undefined ? base : { ...base, deletedAt: gone };
    });
    return {
      ...t,
      categories: [...t.categories, ...defaults].map(fullClock),
      tasks: t.tasks.map(fullClock),
      deadlines: t.deadlines.map(fullClock),
      sessions: t.sessions.map(fullClock),
      notes: t.notes.map(fullClock),
      plant: [fullClock(t.plant[0] ?? plant)],
      settings: [fullClock(t.settings[0] ?? settings)],
      research: t.research.map(fullClock),
    };
  });

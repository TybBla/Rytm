/**
 * Deterministyczne fixtury wydajnościowe: 1000 zadań / 500 notatek / 300 sesji (+ 3 kategorie).
 * Tytuły neutralne i syntetyczne („Zadanie 17”) — repo jest publiczne, żadnych danych osobowych.
 */
import type { DayKey } from '../domain/day';
import { addDays } from '../domain/day';
import type { RytmDB } from '../data/db';
import {
  CategorySchema,
  DEFAULT_CATEGORIES,
  FocusSessionSchema,
  NoteSchema,
  TaskSchema,
  type Category,
  type FocusSession,
  type Note,
  type Task,
} from '../data/schemas';

export interface Fixtures {
  categories: Category[];
  tasks: Task[];
  notes: Note[];
  sessions: FocusSession[];
}

const BASE_EPOCH = 1_764_547_200_000; // 2025-12-01T00:00:00Z
const BASE_DAY = '2025-12-01' as DayKey; // cast: literał poprawnej daty
const DAYS = 60;
const MIN = 60_000;
const DAY_MS = 86_400_000;

/** mulberry32 — mały, deterministyczny PRNG [0, 1). */
function prng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

/** Deterministyczne id w formacie UUID (zależne od seeda i numeru). */
function fixtureId(seed: number, kind: number, n: number): string {
  const hex = (v: number, len: number) => (v >>> 0).toString(16).padStart(len, '0').slice(-len);
  return `${hex(seed, 8)}-${hex(kind, 4)}-7000-8000-${hex(n, 12)}`;
}

function meta(id: string, at: number, fields: readonly string[]) {
  return {
    id,
    createdAt: at,
    updatedAt: at,
    fieldClock: Object.fromEntries(fields.map((f) => [f, at])),
  };
}

const fieldsOf = (o: object) => Object.keys(o);

export function buildFixtures(seed: number): Fixtures {
  const rnd = prng(seed);
  const int = (min: number, max: number) => min + Math.floor(rnd() * (max - min + 1));
  const pick = <T>(xs: readonly T[]): T => {
    const x = xs[int(0, xs.length - 1)];
    if (x === undefined) throw new Error('pusta lista');
    return x;
  };

  const categories = DEFAULT_CATEGORIES.map((d, i) => {
    const data = { ...d };
    return CategorySchema.parse({
      ...meta(fixtureId(seed, 1, i), BASE_EPOCH, fieldsOf(data)),
      ...data,
    });
  });
  const categoryIds = categories.map((c) => c.id);

  const tasks = Array.from({ length: 1000 }, (_, i): Task => {
    const dayIndex = int(0, DAYS - 1);
    const at = BASE_EPOCH + dayIndex * DAY_MS + int(0, DAY_MS - 1);
    const done = rnd() < 0.6;
    const estimateMin = int(1, 24) * 5;
    const data = {
      title: `Zadanie ${String(i + 1)}`,
      categoryId: pick(categoryIds),
      plannedFor: addDays(BASE_DAY, dayIndex),
      plannedStart: `${String(int(6, 21)).padStart(2, '0')}:${pick(['00', '15', '30', '45'])}`,
      estimateMin,
      actualMin: done ? int(1, 180) : 0,
      done,
      ...(done ? { doneAt: at + int(1, 8) * 30 * MIN } : {}),
      source: 'user' as const,
    };
    return TaskSchema.parse({ ...meta(fixtureId(seed, 2, i), at, fieldsOf(data)), ...data });
  });

  const noteIds = Array.from({ length: 500 }, (_, i) => fixtureId(seed, 3, i));
  const notes = noteIds.map((id, i): Note => {
    const at = BASE_EPOCH + int(0, DAYS * DAY_MS);
    const links = new Set<string>();
    const nLinks = int(0, 5);
    while (links.size < nLinks) {
      const target = pick(noteIds);
      if (target !== id) links.add(target);
    }
    // co 10. notatka linkuje do pierwszej — gwarantowany niepusty zbiór backlinków
    if (i > 0 && i % 10 === 0) links.add(noteIds[0] ?? id);
    const data = {
      title: `Notatka ${String(i + 1)}`,
      doc: {
        type: 'doc' as const,
        content: [
          { type: 'paragraph', content: [{ type: 'text', text: `Treść ${String(i + 1)}` }] },
        ],
      },
      status: pick(['seedling', 'shrub', 'tree'] as const),
      linkedNoteIds: [...links],
    };
    return NoteSchema.parse({ ...meta(id, at, fieldsOf(data)), ...data });
  });

  const sessions = Array.from({ length: 300 }, (_, i): FocusSession => {
    const startedAt = BASE_EPOCH + int(0, DAYS * DAY_MS);
    const plannedMs = int(1, 6) * 5 * MIN;
    const status =
      i < 2 ? (i === 0 ? 'running' : 'paused') : pick(['completed', 'abandoned'] as const);
    const ended = status === 'completed' || status === 'abandoned';
    const data = {
      taskId: pick(tasks).id,
      deviceId: 'device-fixture',
      status,
      plannedMs,
      accumulatedActiveMs: ended ? int(0, plannedMs) : 0,
      lastResumeEpoch: status === 'running' ? startedAt : null,
      lastResumePerf: status === 'running' ? 0 : null,
      startedAt,
      endedAt: ended ? startedAt + plannedMs : null,
      clockSuspect: false,
      distractions: [],
    };
    return FocusSessionSchema.parse({
      ...meta(fixtureId(seed, 4, i), startedAt, fieldsOf(data)),
      ...data,
    });
  });

  return { categories, tasks, notes, sessions };
}

/** Wstawia fixtury do bazy (z pominięciem repozytoriów i outboxa — to dane testowe). */
export async function loadFixtures(db: RytmDB, fx: Fixtures): Promise<void> {
  await db.transaction('rw', [db.categories, db.tasks, db.notes, db.sessions], async () => {
    await db.categories.bulkAdd(fx.categories);
    await db.tasks.bulkAdd(fx.tasks);
    await db.notes.bulkAdd(fx.notes);
    await db.sessions.bulkAdd(fx.sessions);
  });
}

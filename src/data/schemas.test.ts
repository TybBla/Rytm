import { describe, expect, expectTypeOf, it } from 'vitest';
import type { DayKey } from '../domain/day';
import type { Distraction } from '../domain/distraction';
import type { PlantState } from '../domain/plant';
import type { SessionState } from '../domain/session';
import {
  CategorySchema,
  DEFAULT_CATEGORIES,
  DeadlineSchema,
  FocusSessionSchema,
  NoteSchema,
  PlantStateRecordSchema,
  RecordMetaSchema,
  ResearchStateSchema,
  SettingsSchema,
  SyncOutboxEntrySchema,
  TaskSchema,
  type Deadline,
  type FocusSession,
  type PlantStateRecord,
  type Task,
} from './schemas';

const meta = {
  id: '01890a5d-ac96-774b-bcce-b302099a8057',
  createdAt: 1_000,
  updatedAt: 2_000,
  fieldClock: { title: 2_000 },
};

const validTask = {
  ...meta,
  title: 'Rozdział 3',
  firstStep: 'Otwórz notatki',
  categoryId: 'cat-1',
  plannedFor: '2026-12-18',
  plannedStart: '09:30',
  estimateInitialMin: 30,
  estimateMin: 25,
  suggestedMin: 25,
  suggestionDecision: 'accepted',
  actualMin: 0,
  done: false,
  steps: [{ id: 's1', text: 'Krok', done: false, source: 'user' }],
  source: 'user',
};

describe('RecordMetaSchema', () => {
  it('przyjmuje minimalne metadane i opcjonalne deletedAt/ownerId', () => {
    expect(RecordMetaSchema.parse(meta)).toEqual(meta);
    expect(RecordMetaSchema.parse({ ...meta, deletedAt: 3_000, ownerId: 'u' })).toMatchObject({
      deletedAt: 3_000,
      ownerId: 'u',
    });
  });

  it('odrzuca pusty id, ujemny czas i nieskończony zegar pola', () => {
    expect(RecordMetaSchema.safeParse({ ...meta, id: '' }).success).toBe(false);
    expect(RecordMetaSchema.safeParse({ ...meta, createdAt: -1 }).success).toBe(false);
    expect(
      RecordMetaSchema.safeParse({ ...meta, fieldClock: { a: Number.POSITIVE_INFINITY } }).success,
    ).toBe(false);
  });
});

describe('TaskSchema', () => {
  it('poprawny Task przechodzi parse', () => {
    const t: Task = TaskSchema.parse(validTask);
    expect(t.title).toBe('Rozdział 3');
    expect(t.plannedFor).toBe('2026-12-18');
  });

  it('domyślne actualMin = 0', () => {
    const rest: Record<string, unknown> = { ...validTask };
    delete rest.actualMin;
    expect(TaskSchema.parse(rest).actualMin).toBe(0);
  });

  it('minimalny Task (tylko wymagane pola)', () => {
    expect(TaskSchema.safeParse({ ...meta, title: 'x', done: false, source: 'ai' }).success).toBe(
      true,
    );
  });

  it("plannedFor: '2026-02-30' odrzucone", () => {
    expect(TaskSchema.safeParse({ ...validTask, plannedFor: '2026-02-30' }).success).toBe(false);
    expect(TaskSchema.safeParse({ ...validTask, plannedFor: '2026-2-3' }).success).toBe(false);
  });

  it('estimateMin: -5 odrzucone; 0 też (szacunek > 0)', () => {
    expect(TaskSchema.safeParse({ ...validTask, estimateMin: -5 }).success).toBe(false);
    expect(TaskSchema.safeParse({ ...validTask, estimateMin: 0 }).success).toBe(false);
    expect(TaskSchema.safeParse({ ...validTask, estimateInitialMin: 0 }).success).toBe(false);
    expect(TaskSchema.safeParse({ ...validTask, suggestedMin: Number.NaN }).success).toBe(false);
  });

  it('actualMin ujemne odrzucone', () => {
    expect(TaskSchema.safeParse({ ...validTask, actualMin: -1 }).success).toBe(false);
  });

  it.each(['24:00', '9:30', '12:60', '1230', ''])('plannedStart %s odrzucone', (v) => {
    expect(TaskSchema.safeParse({ ...validTask, plannedStart: v }).success).toBe(false);
  });

  it.each(['00:00', '23:59', '07:05'])('plannedStart %s przyjęte', (v) => {
    expect(TaskSchema.safeParse({ ...validTask, plannedStart: v }).success).toBe(true);
  });

  it('odrzuca nieznane suggestionDecision / source kroku', () => {
    expect(TaskSchema.safeParse({ ...validTask, suggestionDecision: 'maybe' }).success).toBe(false);
    expect(
      TaskSchema.safeParse({
        ...validTask,
        steps: [{ id: 's', text: 't', done: false, source: 'x' }],
      }).success,
    ).toBe(false);
  });
});

describe('CategorySchema', () => {
  it('domyślne kategorie: klucze study/work/reading, bez nazw', () => {
    expect(DEFAULT_CATEGORIES.map((c) => c.key)).toEqual(['study', 'work', 'reading']);
    for (const c of DEFAULT_CATEGORIES) {
      expect('name' in c).toBe(false);
      expect(CategorySchema.safeParse({ ...meta, ...c }).success).toBe(true);
    }
  });

  it('custom wymaga nazwy 1–40 znaków', () => {
    const base = { ...meta, key: 'custom', color: 'sage', icon: 'star' };
    expect(CategorySchema.safeParse(base).success).toBe(false);
    expect(CategorySchema.safeParse({ ...base, name: '' }).success).toBe(false);
    expect(CategorySchema.safeParse({ ...base, name: 'x'.repeat(41) }).success).toBe(false);
    expect(CategorySchema.safeParse({ ...base, name: 'Sport' }).success).toBe(true);
  });

  it('kategoria domyślna nie może mieć nazwy (nazwy z i18n)', () => {
    expect(
      CategorySchema.safeParse({
        ...meta,
        key: 'study',
        name: 'Nauka',
        color: 'sage',
        icon: 'book',
      }).success,
    ).toBe(false);
  });

  it('odrzuca nieznany klucz', () => {
    expect(
      CategorySchema.safeParse({ ...meta, key: 'gym', color: 'sage', icon: 'x' }).success,
    ).toBe(false);
  });
});

describe('DeadlineSchema', () => {
  it('waliduje datę jako DayKey', () => {
    expect(
      DeadlineSchema.safeParse({ ...meta, title: 'Egzamin', date: '2027-01-31' }).success,
    ).toBe(true);
    expect(
      DeadlineSchema.safeParse({ ...meta, title: 'Egzamin', date: '2027-02-29' }).success,
    ).toBe(false);
  });
});

describe('FocusSessionSchema', () => {
  const session = {
    ...meta,
    deviceId: 'dev-1',
    status: 'completed',
    plannedMs: 1_500_000,
    accumulatedActiveMs: 1_500_000,
    lastResumeEpoch: null,
    lastResumePerf: null,
    startedAt: 1_000,
    endedAt: 1_501_000,
    clockSuspect: false,
    distractions: [{ at: 5_000, durationMs: 12_000, reason: 'study' }],
  };

  it('przyjmuje ukończoną sesję', () => {
    expect(FocusSessionSchema.parse(session).distractions).toHaveLength(1);
  });

  it('odrzuca nieznany status i ujemny czas', () => {
    expect(FocusSessionSchema.safeParse({ ...session, status: 'done' }).success).toBe(false);
    expect(FocusSessionSchema.safeParse({ ...session, plannedMs: -1 }).success).toBe(false);
    expect(
      FocusSessionSchema.safeParse({
        ...session,
        distractions: [{ at: 1, durationMs: -1 }],
      }).success,
    ).toBe(false);
  });
});

describe('NoteSchema', () => {
  const note = {
    ...meta,
    title: 'N',
    doc: { type: 'doc', content: [{ type: 'paragraph' }] },
    status: 'seedling',
    linkedNoteIds: [],
  };

  it('przyjmuje dokument z type: doc (dodatkowe pola zachowane)', () => {
    const parsed = NoteSchema.parse({ ...note, doc: { ...note.doc, attrs: { a: 1 } } });
    expect(parsed.doc).toEqual({ type: 'doc', content: [{ type: 'paragraph' }], attrs: { a: 1 } });
  });

  it('odrzuca doc bez type: doc i nieznany status', () => {
    expect(NoteSchema.safeParse({ ...note, doc: { type: 'paragraph' } }).success).toBe(false);
    expect(NoteSchema.safeParse({ ...note, doc: 'tekst' }).success).toBe(false);
    expect(NoteSchema.safeParse({ ...note, doc: { type: 'doc', content: 'x' } }).success).toBe(
      false,
    );
    expect(NoteSchema.safeParse({ ...note, status: 'forest' }).success).toBe(false);
  });
});

describe('PlantStateRecordSchema', () => {
  it('health 1..3, growthPoints ≥ 0', () => {
    const p = { ...meta, growthPoints: 4, health: 3, strictMode: false };
    expect(PlantStateRecordSchema.safeParse(p).success).toBe(true);
    expect(PlantStateRecordSchema.safeParse({ ...p, health: 0 }).success).toBe(false);
    expect(PlantStateRecordSchema.safeParse({ ...p, health: 4 }).success).toBe(false);
    expect(PlantStateRecordSchema.safeParse({ ...p, growthPoints: -1 }).success).toBe(false);
    expect(PlantStateRecordSchema.safeParse({ ...p, growthPoints: 1.5 }).success).toBe(false);
  });
});

describe('SettingsSchema', () => {
  const base = { ...meta, id: 'settings', timeZone: 'Europe/Warsaw' };

  it('wypełnia domyślne wartości', () => {
    expect(SettingsSchema.parse(base)).toMatchObject({
      id: 'settings',
      language: 'system',
      theme: 'system',
      calmView: false,
      sessionMin: 25,
      breakMin: 5,
      graceSeconds: 10,
      soundOn: true,
      aiEnabled: false,
      timeZone: 'Europe/Warsaw',
    });
  });

  it('stary rekord z etapu 1a dostaje listView i textScale', () => {
    expect(SettingsSchema.parse(base)).toMatchObject({ listView: 'blocks', textScale: 'normal' });
    expect(SettingsSchema.safeParse({ ...base, listView: 'x' }).success).toBe(false);
    expect(SettingsSchema.safeParse({ ...base, textScale: 'huge' }).success).toBe(false);
  });

  it('id musi być "settings"', () => {
    expect(SettingsSchema.safeParse({ ...base, id: 'x' }).success).toBe(false);
  });

  it('odrzuca nieznaną strefę i język', () => {
    expect(SettingsSchema.safeParse({ ...base, timeZone: 'Mars/Olympus' }).success).toBe(false);
    expect(SettingsSchema.safeParse({ ...base, language: 'de' }).success).toBe(false);
    expect(SettingsSchema.safeParse({ ...base, sessionMin: 0 }).success).toBe(false);
  });

  it('przyjmuje UTC', () => {
    expect(SettingsSchema.safeParse({ ...base, timeZone: 'UTC' }).success).toBe(true);
  });
});

describe('ResearchStateSchema', () => {
  it('id "research", uploadMode auto|file', () => {
    const r = { ...meta, id: 'research', uploadMode: 'file' };
    expect(ResearchStateSchema.safeParse(r).success).toBe(true);
    expect(
      ResearchStateSchema.safeParse({
        ...r,
        studyCode: 'ABCD2345',
        enrolledAt: 1,
        consentAt: 2,
        participantToken: 't',
        surveyCompletedAt: 3,
      }).success,
    ).toBe(true);
    expect(ResearchStateSchema.safeParse({ ...r, uploadMode: 'mail' }).success).toBe(false);
    expect(ResearchStateSchema.safeParse({ ...r, id: 'x' }).success).toBe(false);
  });
});

describe('zgodność typów z domeną (compile-time)', () => {
  it('z.infer rozszerza typy domenowe', () => {
    expectTypeOf<FocusSession>().toExtend<SessionState>();
    expectTypeOf<FocusSession['distractions'][number]>().toExtend<Distraction>();
    expectTypeOf<PlantStateRecord>().toExtend<PlantState>();
    expectTypeOf<Deadline['date']>().toEqualTypeOf<DayKey>();
    expectTypeOf<NonNullable<Task['plannedFor']>>().toEqualTypeOf<DayKey>();
  });
});

describe('SyncOutboxEntrySchema', () => {
  const entry = { id: 'o1', table: 'tasks', recordId: 'r1', changedFields: ['title'], at: 1 };
  it('przyjmuje poprawny wpis', () => {
    expect(SyncOutboxEntrySchema.safeParse(entry).success).toBe(true);
  });
  it('odrzuca nieznaną tabelę, outbox i puste changedFields', () => {
    expect(SyncOutboxEntrySchema.safeParse({ ...entry, table: 'outbox' }).success).toBe(false);
    expect(SyncOutboxEntrySchema.safeParse({ ...entry, table: 'x' }).success).toBe(false);
    expect(SyncOutboxEntrySchema.safeParse({ ...entry, changedFields: [] }).success).toBe(false);
  });
});

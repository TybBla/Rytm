/** Lokalna baza IndexedDB (Dexie). UI czyta przez `useLiveQuery`, zapisuje przez repozytoria. */
import { Dexie, type Table } from 'dexie';
import type {
  Category,
  Deadline,
  FocusSession,
  Note,
  PlantStateRecord,
  ResearchState,
  Settings,
  SyncOutboxEntry,
  Task,
} from './schemas';

export { PLANT_ID } from './schemas';

export const DEFAULT_DB_NAME = 'rytm';

export class RytmDB extends Dexie {
  // `declare` — pola tylko typowane; Dexie przypisuje tabele w `version().stores()`,
  // a zwykłe pola klasy (useDefineForClassFields) nadpisałyby je wartością undefined.
  declare categories: Table<Category, string>;
  declare tasks: Table<Task, string>;
  declare deadlines: Table<Deadline, string>;
  declare sessions: Table<FocusSession, string>;
  declare notes: Table<Note, string>;
  declare plant: Table<PlantStateRecord, string>;
  declare settings: Table<Settings, string>;
  declare research: Table<ResearchState, string>;
  declare outbox: Table<SyncOutboxEntry, string>;

  constructor(name: string) {
    super(name);
    this.version(1).stores({
      categories: 'id, key',
      tasks: 'id, plannedFor, doneAt, categoryId, updatedAt',
      deadlines: 'id, date',
      sessions: 'id, startedAt, status, taskId',
      notes: 'id, title, *linkedNoteIds, updatedAt',
      plant: 'id',
      settings: 'id',
      research: 'id',
      outbox: 'id, at',
    });
    // v2: nowe pola ustawień (listView, textScale); indeksy bez zmian.
    // Odczyty repozytoriów nie parsują Zodem, więc braki uzupełnia migracja.
    this.version(2)
      .stores({})
      .upgrade((tx) =>
        tx
          .table('settings')
          .toCollection()
          .modify((rec: Record<string, unknown>) => {
            const updatedAt = typeof rec['updatedAt'] === 'number' ? rec['updatedAt'] : 0;
            const clock: Record<string, number> =
              typeof rec['fieldClock'] === 'object' && rec['fieldClock'] !== null
                ? { ...(rec['fieldClock'] as Record<string, number>) } // cast: fieldClock zwalidowany schematem v1
                : {};
            if (rec['listView'] === undefined) {
              rec['listView'] = 'blocks';
              clock['listView'] ??= updatedAt;
            }
            if (rec['textScale'] === undefined) {
              rec['textScale'] = 'normal';
              clock['textScale'] ??= updatedAt;
            }
            rec['fieldClock'] = clock;
          }),
      );
  }
}

export function createDb(name: string = DEFAULT_DB_NAME): RytmDB {
  return new RytmDB(name);
}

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

/** Stałe id singletonu rośliny (ustawienia i badanie mają swoje w schemas.ts). */
export const PLANT_ID = 'plant';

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
  }
}

export function createDb(name: string = DEFAULT_DB_NAME): RytmDB {
  return new RytmDB(name);
}

/** Sesja zapisana przez repozytorium → eksport badawczy (Ruling 30). */
import { afterEach, beforeEach, expect, it } from 'vitest';
import { buildResearchExport, makeStudyCode } from '../domain/research';
import { applyCommand } from '../domain/session';
import { createDb, type RytmDB } from './db';
import { newId } from './meta';
import { createRepositories, seedDefaults, type Repositories } from './repositories';
import { DEFAULT_CATEGORY_ID } from './schemas';

const T0 = 1_766_052_000_000; // 2025-12-18 11:00 w Warszawie
const MIN = 60_000;
const TZ = 'Europe/Warsaw';

let db: RytmDB;
let repo: Repositories;

beforeEach(async () => {
  db = createDb(`test-${newId()}`);
  await db.open();
  repo = createRepositories(db);
  await seedDefaults(db, T0 - 1000, TZ);
});

afterEach(async () => {
  db.close();
  await db.delete();
});

it('sesja z rozproszeniem → jedno zdarzenie session w eksporcie, bez tytułu zadania', async () => {
  let n = 0;
  const code = makeStudyCode(() => ((n++ * 7) % 31) / 31);
  await repo.research.create(
    { uploadMode: 'file', studyCode: code, enrolledAt: T0 - 500, consentAt: T0 - 500 },
    T0 - 500,
  );
  const task = await repo.tasks.create(
    {
      title: 'Zadanie A',
      done: false,
      source: 'user',
      categoryId: DEFAULT_CATEGORY_ID.study,
      estimateMin: 25,
    },
    T0,
  );

  const { session } = await repo.sessions.start(
    { taskId: task.id, plannedMs: 25 * MIN, deviceId: 'dev-1' },
    T0,
    0,
  );
  await repo.sessions.addDistraction(
    session.id,
    { at: T0 + 5 * MIN, durationMs: 15_000 },
    T0 + 6 * MIN,
  );
  await repo.sessions.setDistractionReason(session.id, T0 + 5 * MIN, 'other', T0 + 6 * MIN);
  const stored = await repo.sessions.get(session.id);
  if (stored === undefined) throw new Error('brak sesji');
  const done = applyCommand(stored, { type: 'tick', now: T0 + 25 * MIN, perf: 25 * MIN });
  expect(done.status).toBe('completed');
  await repo.sessions.end(session.id, done, T0 + 25 * MIN, stored);

  const t1 = T0 + 30 * MIN;
  const short = await repo.sessions.start({ plannedMs: 25 * MIN, deviceId: 'dev-1' }, t1, 0);
  await repo.sessions.end(
    short.session.id,
    applyCommand(short.session, { type: 'finish', now: t1 + 40_000, perf: 40_000 }),
    t1 + 40_000,
    short.session,
  );

  const research = await repo.research.get();
  const settings = await repo.settings.get();
  if (research?.enrolledAt === undefined || research.studyCode === undefined) {
    throw new Error('brak rekordu badania');
  }
  const exp = buildResearchExport({
    code: research.studyCode,
    enrolledAt: research.enrolledAt,
    timeZone: settings?.timeZone ?? TZ,
    appVersion: '0.0.0-test',
    tasks: await repo.tasks.all(),
    sessions: await repo.sessions.all(),
    notes: await repo.notes.all(),
    categories: await repo.categories.all(),
  });

  const sessions = exp.events.filter((e) => e.type === 'session');
  expect(sessions).toHaveLength(1);
  expect(sessions[0]).toMatchObject({
    planned_min: 25,
    active_min: 25,
    status: 'completed',
    distractions: [{ duration_s: 15, reason: 'other' }],
    clock_suspect: false,
    phase: 'A',
  });
  const taskEvent = exp.events.find((e) => e.type === 'task');
  expect(taskEvent).toMatchObject({ actual_min: 25, category: 'study' });
  expect(JSON.stringify(exp)).not.toContain('Zadanie A');
});

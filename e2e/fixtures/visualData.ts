import { buildNotesBackup } from './notes500.ts';
import { buildStatsBackup } from './statsBackup.ts';

/**
 * Dane zrzutów wizualnych (1f, Task 11). „Dziś” = środa 2026-12-16, 10:30 czasu warszawskiego
 * (09:30Z). Dane tygodnia i historii pochodzą z `buildStatsBackup`; dochodzi 20 notatek, jedna
 * notatka z nagłówkiem, listą, calloutem i tabelą oraz opcjonalnie roślina.
 */
export const VISUAL_TODAY = '2026-12-16';
export const VISUAL_NOW = Date.UTC(2026, 11, 16, 9, 30, 0);
export const RICH_NOTE_ID = 'note-rich';
export const SUMMARY_SESSION_ID = 's-cur-3';

export interface VisualBackupOptions {
  /** Pusta kopia (bez sesji, zadań i notatek). */
  empty?: boolean;
  /** Dzień badania 1 (faza A: bez komunikatów o szacunkach). */
  phaseA?: boolean;
  /** Roślina: punkty wzrostu, a przy `neglected` tryb ścisły ze zdrowiem 1. */
  plant?: { growthPoints: number; neglected?: boolean };
}

const AT = VISUAL_NOW - 3_600_000;

const text = (t: string) => ({ type: 'text', text: t });
const para = (t: string) => ({ type: 'paragraph', content: [text(t)] });
const cell = (type: 'tableHeader' | 'tableCell', t: string) => ({
  type,
  attrs: { colspan: 1, rowspan: 1 },
  content: [para(t)],
});

const RICH_DOC = {
  type: 'doc',
  content: [
    { type: 'heading', attrs: { level: 2 }, content: [text('Plan nauki')] },
    para('Krótkie podsumowanie tego, co jest do zrobienia w tym tygodniu.'),
    {
      type: 'bulletList',
      content: ['Powtórka rozdziału', 'Zadania z zestawu', 'Notatki z wykładu'].map((t) => ({
        type: 'listItem',
        content: [para(t)],
      })),
    },
    {
      type: 'callout',
      attrs: { emoji: '💡', color: 'yellow' },
      content: [para('Zacząć od trudniejszej części.')],
    },
    {
      type: 'table',
      content: [
        {
          type: 'tableRow',
          content: [cell('tableHeader', 'Dzień'), cell('tableHeader', 'Zakres')],
        },
        {
          type: 'tableRow',
          content: [cell('tableCell', 'Poniedziałek'), cell('tableCell', 'Rozdział 1')],
        },
        {
          type: 'tableRow',
          content: [cell('tableCell', 'Wtorek'), cell('tableCell', 'Rozdział 2')],
        },
      ],
    },
  ],
};

interface BackupShape {
  tables: Record<string, unknown[]>;
  [key: string]: unknown;
}

function parse(json: string): BackupShape {
  // cast: JSON zbudowany w tym pliku i w fixture'ach e2e, kształt `BackupShape`
  return JSON.parse(json) as BackupShape;
}

export function buildVisualBackup(opts: VisualBackupOptions = {}): string {
  const base = parse(
    buildStatsBackup({
      today: VISUAL_TODAY,
      ...(opts.phaseA === true ? { phaseADay: 1 as const } : {}),
    }),
  );
  if (opts.empty === true) {
    for (const key of Object.keys(base.tables)) base.tables[key] = [];
    return JSON.stringify(base);
  }
  const notes = parse(buildNotesBackup(20, 2)).tables['notes'] ?? [];
  base.tables['notes'] = [
    ...notes,
    {
      id: RICH_NOTE_ID,
      createdAt: AT,
      updatedAt: AT,
      fieldClock: { title: AT, doc: AT, status: AT },
      title: 'Plan nauki',
      doc: RICH_DOC,
      status: 'seedling',
      linkedNoteIds: [],
    },
  ];
  if (opts.plant !== undefined) {
    const strict = opts.plant.neglected === true;
    base.tables['plant'] = [
      {
        id: 'plant',
        createdAt: AT,
        updatedAt: AT,
        fieldClock: { growthPoints: AT, health: AT, strictMode: AT },
        growthPoints: opts.plant.growthPoints,
        health: strict ? 1 : 3,
        strictMode: strict,
      },
    ];
  }
  return JSON.stringify(base);
}

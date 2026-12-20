/**
 * Kopia zapasowa (`schemaVersion` 1) z `n` notatkami do pomiaru NFR1: tytuły „Notatka 001”…,
 * tekst ok. 2 kB, linki do poprzednich notatek (cykliczne wokół początku, więc każda notatka
 * ma `linksPerNote` linków i ok. tylu samo linków zwrotnych).
 */
const BASE = 1_766_000_000_000;

export function noteId(i: number): string {
  return `note-${String(i).padStart(4, '0')}`;
}

export function noteTitle(i: number): string {
  return `Notatka ${String(i).padStart(3, '0')}`;
}

const SENTENCE =
  'Zapisuję tu myśli, które chcę zatrzymać na później, i wracam do nich przy kolejnej sesji. ';

export function buildNotesBackup(n: number, linksPerNote: number): string {
  const notes = Array.from({ length: n }, (_, i) => {
    const targets = new Set<number>();
    for (let k = 1; targets.size < Math.min(linksPerNote, n - 1); k += 1) {
      targets.add((((i - k) % n) + n) % n);
    }
    const content = [
      { type: 'paragraph', content: [{ type: 'text', text: SENTENCE.repeat(22) }] },
      ...[...targets].map((t) => ({
        type: 'paragraph',
        content: [
          { type: 'text', text: 'Zob. ' },
          { type: 'wikiLink', attrs: { noteId: noteId(t), label: noteTitle(t + 1) } },
        ],
      })),
    ];
    const at = BASE + i * 1000;
    return {
      id: noteId(i),
      createdAt: at,
      updatedAt: at,
      fieldClock: { title: at, doc: at, status: at },
      title: noteTitle(i + 1),
      doc: { type: 'doc', content },
      status: 'seedling',
      linkedNoteIds: [...targets].map(noteId),
    };
  });
  return JSON.stringify({
    app: 'rytm',
    schemaVersion: 1,
    exportedAt: BASE + n * 1000,
    tables: {
      categories: [],
      tasks: [],
      deadlines: [],
      sessions: [],
      notes,
      plant: [],
      settings: [],
      research: [],
    },
  });
}

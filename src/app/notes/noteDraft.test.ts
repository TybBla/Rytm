import { beforeAll, describe, expect, it, vi } from 'vitest';
import type { Note } from '@/data/schemas';
import type { NoteDoc } from '@/domain/noteDoc';
import { i18n, initI18n } from '@/i18n';
import {
  clearDraftIfSame,
  readDraftRaw,
  serializeDraft,
  NoteDraftSchema,
  clearDraft,
  draftFromSnapshot,
  draftKey,
  formatCopyStamp,
  noteCopyTitle,
  readDraft,
  resolveDraft,
  safeStorage,
  writeDraft,
  type NoteDraft,
} from './noteDraft';

const docOf = (text: string): NoteDoc => ({
  type: 'doc',
  content: [{ type: 'paragraph', content: [{ type: 'text', text }] }],
});
/** `NoteDoc` jako pole rekordu/szkicu (luźny `NoteDocSchema` ma indeks). */
const stored = (d: NoteDoc): Note['doc'] => ({ ...d });

/** Pamięć zgodna z `Storage` w zakresie, którego używa moduł. */
function memoryStorage() {
  const map = new Map<string, string>();
  return {
    map,
    getItem: (k: string): string | null => map.get(k) ?? null,
    setItem: (k: string, v: string): void => {
      map.set(k, v);
    },
    removeItem: (k: string): void => {
      map.delete(k);
    },
  };
}

const draft = (over: Partial<NoteDraft> = {}): NoteDraft => ({
  v: 1,
  noteId: 'n1',
  title: 'Notatka A',
  doc: stored(docOf('Treść szkicu')),
  status: 'seedling',
  baseDocClock: 100,
  at: 200,
  ...over,
});

const note = (over: Partial<Note> = {}): Note => ({
  id: 'n1',
  createdAt: 50,
  updatedAt: 100,
  fieldClock: { title: 50, doc: 100, status: 50, linkedNoteIds: 100 },
  title: 'Notatka A',
  doc: stored(docOf('Treść zapisana')),
  status: 'seedling',
  linkedNoteIds: [],
  ...over,
});

describe('draftKey', () => {
  it('klucz localStorage', () => {
    expect(draftKey('n1')).toBe('rytm.noteDraft.n1');
  });
});

describe('readDraft / writeDraft / clearDraft', () => {
  it('zapis i odczyt w obie strony', () => {
    const s = memoryStorage();
    expect(writeDraft(s, draft())).toBe(true);
    expect(s.map.has('rytm.noteDraft.n1')).toBe(true);
    expect(readDraft(s, 'n1')).toEqual(draft());
    clearDraft(s, 'n1');
    expect(readDraft(s, 'n1')).toBeNull();
  });

  it('zły JSON, obcy kształt, inna notatka, brak → null', () => {
    const s = memoryStorage();
    s.setItem(draftKey('n1'), '{');
    expect(readDraft(s, 'n1')).toBeNull();
    s.setItem(draftKey('n1'), JSON.stringify({ v: 2, foo: 'bar' }));
    expect(readDraft(s, 'n1')).toBeNull();
    s.setItem(draftKey('n1'), JSON.stringify(draft({ noteId: 'n2' })));
    expect(readDraft(s, 'n1')).toBeNull();
    expect(readDraft(s, 'brak')).toBeNull();
  });

  it('setItem rzuca QuotaExceededError → false bez wyjątku', () => {
    const s = {
      setItem: vi.fn(() => {
        throw new DOMException('pełno', 'QuotaExceededError');
      }),
    };
    expect(writeDraft(s, draft())).toBe(false);
    expect(s.setItem).toHaveBeenCalledTimes(1);
  });

  it('getItem/removeItem rzucają → null i brak wyjątku', () => {
    const broken = {
      getItem: () => {
        throw new DOMException('zablokowane', 'SecurityError');
      },
      removeItem: () => {
        throw new DOMException('zablokowane', 'SecurityError');
      },
    };
    expect(readDraft(broken, 'n1')).toBeNull();
    expect(() => {
      clearDraft(broken, 'n1');
    }).not.toThrow();
  });

  it('niedostępna pamięć (null) → operacje bez skutku i bez wyjątku', () => {
    expect(writeDraft(null, draft())).toBe(false);
    expect(readDraft(null, 'n1')).toBeNull();
    expect(() => {
      clearDraft(null, 'n1');
    }).not.toThrow();
  });

  it('clearDraftIfSame usuwa tylko własny szkic (porównaj-i-usuń)', () => {
    const s = memoryStorage();
    const mine = draft({ at: 1 });
    writeDraft(s, mine);
    const raw = serializeDraft(mine);
    expect(readDraftRaw(s, 'n1')).toBe(raw);
    // inna karta nadpisała szkic nowszą wersją → późne „usuń mój” go nie kasuje
    writeDraft(s, draft({ at: 2, title: 'Notatka B' }));
    expect(clearDraftIfSame(s, 'n1', raw)).toBe(false);
    expect(readDraft(s, 'n1')?.title).toBe('Notatka B');
    writeDraft(s, mine);
    expect(clearDraftIfSame(s, 'n1', raw)).toBe(true);
    expect(readDraftRaw(s, 'n1')).toBeNull();
    expect(clearDraftIfSame(null, 'n1', raw)).toBe(false);
    expect(readDraftRaw(null, 'n1')).toBeNull();
  });

  it('schemat przyjmuje baseDocClock null (szkic nowej notatki)', () => {
    expect(NoteDraftSchema.safeParse(draft({ baseDocClock: null })).success).toBe(true);
    expect(NoteDraftSchema.safeParse(draft({ noteId: '' })).success).toBe(false);
  });
});

describe('draftFromSnapshot', () => {
  it('szkic z migawki przechodzi schemat i wraca z pamięci bez zmian', () => {
    const d = draftFromSnapshot(
      'n1',
      { title: 'Notatka A', doc: docOf('Treść'), status: 'shrub' },
      null,
      300,
    );
    expect(NoteDraftSchema.safeParse(d).success).toBe(true);
    const s = memoryStorage();
    writeDraft(s, d);
    expect(readDraft(s, 'n1')).toEqual(d);
  });
});

describe('safeStorage', () => {
  it('getter rzucający (tryb prywatny) → null', () => {
    const host = {};
    Object.defineProperty(host, 'localStorage', {
      get() {
        throw new DOMException('zablokowane', 'SecurityError');
      },
    });
    expect(safeStorage(host)).toBeNull();
  });

  it('brak localStorage → null; obecny → ten obiekt', () => {
    expect(safeStorage({})).toBeNull();
    const s = memoryStorage();
    expect(safeStorage({ localStorage: s })).toBe(s);
  });
});

describe('resolveDraft', () => {
  it('brak rekordu → create', () => {
    expect(resolveDraft(draft({ baseDocClock: null }), undefined)).toBe('create');
  });

  it('treść równa rekordowi → discard (także przy innej kolejności znaczników)', () => {
    const marked = (marks: { type: string }[]): NoteDoc => ({
      type: 'doc',
      content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Tekst', marks }] }],
    });
    const rec = note({ doc: stored(marked([{ type: 'bold' }, { type: 'italic' }])) });
    const d = draft({
      doc: stored(marked([{ type: 'italic' }, { type: 'bold' }])),
      baseDocClock: 1,
    });
    expect(resolveDraft(d, rec)).toBe('discard');
  });

  it('ten sam zegar treści, inna treść → apply', () => {
    expect(resolveDraft(draft(), note())).toBe('apply');
  });

  it('ten sam zegar, ta sama treść, inny tytuł lub status → apply', () => {
    const rec = note({ doc: stored(docOf('Treść szkicu')) });
    expect(resolveDraft(draft({ title: 'Notatka B' }), rec)).toBe('apply');
    expect(resolveDraft(draft({ status: 'tree' }), rec)).toBe('apply');
  });

  it('inny zegar treści → copy', () => {
    expect(resolveDraft(draft({ baseDocClock: 99 }), note())).toBe('copy');
    expect(resolveDraft(draft({ baseDocClock: null }), note())).toBe('copy');
  });

  it('rekord bez zegara treści i szkic z bazą null → apply', () => {
    const rec = note({ fieldClock: { title: 50 } });
    expect(resolveDraft(draft({ baseDocClock: null }), rec)).toBe('apply');
  });

  it('tombstone z inną treścią → copy', () => {
    expect(resolveDraft(draft(), note({ deletedAt: 150 }))).toBe('copy');
  });
});

describe('noteCopyTitle', () => {
  beforeAll(async () => {
    await initI18n('pl');
  });

  // 19.12.2026 14:05 w Warszawie (UTC+1)
  const at = Date.UTC(2026, 11, 19, 13, 5);

  it('stempel „19.12, 14:05” po polsku w strefie ustawień', () => {
    expect(formatCopyStamp(at, 'pl', 'Europe/Warsaw')).toBe('19.12, 14:05');
  });

  it('tytuł kopii konfliktowej i szkicu', async () => {
    await i18n.changeLanguage('pl');
    expect(noteCopyTitle('conflict', 'Notatka A', at, i18n.t, 'pl', 'Europe/Warsaw')).toBe(
      'Notatka A (wersja z innej karty, 19.12, 14:05)',
    );
    expect(noteCopyTitle('draft', 'Notatka A', at, i18n.t, 'pl', 'Europe/Warsaw')).toBe(
      'Notatka A (niezapisana wersja, 19.12, 14:05)',
    );
    expect(noteCopyTitle('conflict', '', at, i18n.t, 'pl', 'Europe/Warsaw')).toBe(
      '(wersja z innej karty, 19.12, 14:05)',
    );
  });

  it('angielski: te same części w lokalizacji en', async () => {
    await i18n.changeLanguage('en');
    const title = noteCopyTitle('conflict', 'Note A', at, i18n.t, 'en', 'Europe/Warsaw');
    expect(title).toMatch(/^Note A \(version from another tab, 12\/19, .*\)$/);
    await i18n.changeLanguage('pl');
  });
});

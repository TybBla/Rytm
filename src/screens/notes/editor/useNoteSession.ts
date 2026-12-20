/**
 * Sesja edycji notatki (Task 7 etapu 1e): blokada jednej karty-pisarza, wczytanie rekordu
 * i szkicu awaryjnego, autozapis, karta tylko do odczytu, usunięcie w innej karcie.
 *
 * Kolejność (Ruling 11–16 i ograniczenia z przeglądu Task 4):
 * - koordynator `acquireNote` (bez Web Locks → `takeOver`); rekord i `baseDocClock` czytane
 *   dopiero PO zdobyciu blokady — inaczej przejęcie w trakcie zapisu starego właściciela
 *   dałoby nieaktualną bazę;
 * - właściciel wczytuje treść do edytora **jeden raz** (świeży stan ProseMirrora, więc
 *   historia cofania zaczyna się od wczytanej treści), potem nigdy nie robi echa z bazy;
 * - `persist` otwiera transakcję `rw` synchronicznie (żadnego `await` przed `saveContent`):
 *   porządek transakcji IndexedDB chroni oddanie karty — nowy właściciel czyta po naszym zapisie;
 * - `persist` odrzuca każdy wynik, który nie jest zapisem (`deleted`, `missing`), a saver jest
 *   wtedy zamykany (`dispose`: szkic synchronicznie, bez ponowień);
 * - `onLost`: najpierw `saver.flushSync()`, dopiero potem odczyt i `setEditable(false)`;
 * - odmontowanie: odpięcie `visibilitychange`/`pagehide`, `await saver.dispose()`,
 *   `removeIfEmpty` (notatka utworzona w tej wizycie), na końcu `coordinator.close()`.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { EditorState } from '@tiptap/pm/state';
import { useEditor, type Editor } from '@tiptap/react';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { useLocation, useNavigate, useSearchParams } from 'react-router';
import { toast } from 'sonner';
import type { TabCoordinator } from '@/app/focus/tabCoordinator';
import { useDb, useRegisterFlush, useRepos } from '@/app/hooks';
import { acquireNote, createNoteCoordinator } from '@/app/notes/noteCoordinator';
import {
  clearDraftIfSame,
  draftFromSnapshot,
  noteCopyTitle,
  readDraft,
  readDraftRaw,
  resolveDraft,
  safeStorage,
  serializeDraft,
  writeDraft,
  type NoteDraft,
} from '@/app/notes/noteDraft';
import {
  bindPageLifecycle,
  createNoteSaver,
  type NoteSaver,
  type NoteSnapshot,
  type SaveState,
  type VisibilitySource,
} from '@/app/notes/noteSaver';
import { noteHref } from '@/app/routes';
import type { RytmDB } from '@/data/db';
import type { NoteChange, Repositories } from '@/data/repositories';
import type { Note, NoteStatus } from '@/data/schemas';
import { emptyDoc, normalizeDoc, WIKI_LINK, type NoteDoc } from '@/domain/noteDoc';
import { i18n as appI18n, type Lang } from '@/i18n';
import type { NoteRole, NoteSessionDeps } from '../noteSession';
import { useNoteTitles, type NoteTitles } from '../noteTitles';
import { createFromDeadLink } from './createFromDead';
import { buildExtensions } from './extensions';
import { createNoteLinkSuggestion } from './NoteLinkSuggestion';
import { createSlashSuggestion } from './SlashMenu';

export interface NoteSession {
  role: NoteRole;
  /** Rekord z bazy na żywo (także usunięty); `undefined` = brak albo jeszcze wczytuję. */
  note: Note | undefined;
  editor: Editor;
  saveState: SaveState;
  /** Tytuły celów linków bieżącego dokumentu (z własnym id); `undefined` = wczytuję. */
  titles: NoteTitles | undefined;
  title: string;
  status: NoteStatus;
  /** `false` = brak BroadcastChannel — „Edytuj tutaj” ukryte. */
  canTakeOver: boolean;
  setTitle: (v: string) => void;
  setStatus: (s: NoteStatus) => void;
  flush: () => Promise<void>;
  /** Bieżący stan zapisu (bez czekania na render) — po `flush()` `'error'` = nie zapisano. */
  saveStateNow: () => SaveState;
  takeOver: () => Promise<void>;
  restore: () => Promise<void>;
  /** `true` = notatka usunięta (tombstone); `false` = nie było czego usuwać (pusty szkic). */
  remove: () => Promise<boolean>;
  /** Po błędzie wczytania (`role === 'error'`): sesja od nowa (nowy koordynator). */
  retry: () => void;
}

interface Persisted {
  title: string;
  status: NoteStatus;
  docKey: string;
}

/** Stan edytora z dokumentu: świeży `EditorState` (bez historii cofania, bez `update`). */
function loadDoc(editor: Editor, doc: NoteDoc): void {
  const node = editor.schema.nodeFromJSON(doc);
  node.check();
  editor.view.updateState(
    EditorState.create({ schema: editor.schema, doc: node, plugins: editor.state.plugins }),
  );
  // `updateState` nie wysyła transakcji, więc paski narzędzi (`useEditorState`) same by się nie
  // odświeżyły. Samo zdarzenie `transaction` (bez `update`) nie uruchamia autozapisu.
  editor.emit('transaction', {
    editor,
    transaction: editor.state.tr,
    appendedTransactions: [],
  });
}

/** Id celów wszystkich `wikiLink` dokumentu edytora — także własne (link do siebie). */
function linkIdsOf(editor: Editor): string[] {
  const ids = new Set<string>();
  editor.state.doc.descendants((n) => {
    if (n.type.name === WIKI_LINK) {
      const id: unknown = n.attrs.noteId;
      if (typeof id === 'string' && id !== '') ids.add(id);
      return false;
    }
    return true;
  });
  return [...ids];
}

const persistedOf = (title: string, status: NoteStatus, doc: NoteDoc): Persisted => ({
  title,
  status,
  docKey: JSON.stringify(doc),
});

interface ControllerParams {
  id: string;
  draftMode: boolean;
  editor: Editor;
  db: RytmDB;
  repos: Repositories;
  coord: TabCoordinator;
  storage: Storage | null;
  win: EventTarget;
  doc: VisibilitySource;
  /** Bieżące `t`/język (ref — zmiana języka bez przemontowania). */
  i18n: () => { t: TFunction; lang: Lang };
  onRole: (r: NoteRole) => void;
  onSaveState: (s: SaveState) => void;
  onFields: (title: string, status: NoteStatus) => void;
  onLinks: () => void;
  /** Pierwszy zapis szkicu `?nowa` wstawił rekord. */
  onCreated: () => void;
  openNote: (id: string) => void;
}

interface Controller {
  readonly role: NoteRole;
  readonly saveState: SaveState;
  setTitle(v: string): void;
  setStatus(s: NoteStatus): void;
  change(): void;
  compositionEnd(): void;
  flush(): Promise<void>;
  flushSync(): void;
  takeOver(): Promise<void>;
  restore(): Promise<void>;
  remove(): Promise<boolean>;
  /** Rekord usunięty w innej karcie (zauważony przez zapytanie na żywo). */
  noticeDeleted(): void;
  close(): void;
}

function createController(p: ControllerParams): Controller {
  const { id, editor, repos, coord, storage } = p;
  let role: NoteRole = 'loading';
  let saveState: SaveState = 'saved';
  let closed = false;
  let saver: NoteSaver | null = null;
  /** `fieldClock.doc` wersji w edytorze (CAS w `saveContent`). */
  let base: number | null = null;
  /** Co jest w bazie — zapisujemy tylko pola zmienione od tej migawki; `null` = brak rekordu. */
  let persisted: Persisted | null = null;
  let createIfMissing = false;
  let createdThisVisit = false;
  /** Zapis wstrzymany (notatka usunięta/nieistniejąca/porzucony szkic) — `persist` odrzuca. */
  let halted = false;
  let title = '';
  let status: NoteStatus = 'seedling';
  /** Ostatnia odczytana migawka (gdyby edytor był już zniszczony przy ostatnim zapisie). */
  let lastSnap: NoteSnapshot | null = null;
  /** Ostatni szkic zapisany przez saver tej karty (dokładny tekst w `localStorage`). */
  let lastOwnRaw: string | null = null;
  let promoting: Promise<void> | null = null;
  /**
   * Rośnie przy utracie własności i błędzie wczytania: przerwane wczytanie właściciela nie
   * kończy się edycją, a saver poprzedniego pokolenia nie zaczyna już nowych zapisów.
   */
  let epoch = 0;
  /** Funkcje, nie zmienne: TS zawęża `closed`/`epoch` mimo zmian po `await`. */
  const isClosed = (): boolean => closed;
  const stale = (e: number): boolean => closed || epoch !== e;
  const hasRecord = (): boolean => persisted !== null;
  let waitAbort: AbortController | null = null;

  const setRole = (r: NoteRole): void => {
    role = r;
    p.onRole(r);
  };
  const setFields = (tt: string, s: NoteStatus): void => {
    title = tt;
    status = s;
    p.onFields(tt, s);
  };
  const setEditable = (v: boolean): void => {
    // bez `update` — inaczej zmiana trybu wyglądałaby na edycję
    if (!editor.isDestroyed) editor.setEditable(v, false);
  };
  const tr = (
    key: 'notes.editor.restoredDraft' | 'notes.editor.takeOverError' | 'notes.editor.restoreError',
  ): string => p.i18n().t(key);

  const read = (): NoteSnapshot => {
    try {
      const snap = { title, doc: normalizeDoc(editor.getJSON()), status };
      lastSnap = snap;
      return snap;
    } catch (err) {
      if (lastSnap !== null) return { ...lastSnap, title, status };
      throw err;
    }
  };

  const enterHalted = (r: 'deleted' | 'missing'): void => {
    halted = true;
    // szkic synchronicznie + ostatni (odrzucony) zapis, bez ponowień co 10 s
    const s = saver;
    saver = null;
    if (s !== null) void s.dispose();
    setEditable(false);
    setRole(r);
  };

  /** Błąd wczytania/IO przy zostawaniu właścicielem → „Nie udało się wczytać notatki”. */
  const failLoad = (): void => {
    if (closed) return;
    epoch += 1;
    const s = saver;
    saver = null;
    if (s !== null) void s.dispose();
    setEditable(false);
    setRole('error');
  };

  const persist = (snap: NoteSnapshot): Promise<void> => {
    // usunięta/nieistniejąca: bez bazy (ostatni zapis `dispose` po odmontowaniu przechodzi)
    if (halted) return Promise.reject(new Error('zapis wstrzymany'));
    const prev = persisted;
    const docKey = JSON.stringify(snap.doc);
    const change: NoteChange = {};
    if (prev === null || prev.title !== snap.title) change.title = snap.title;
    if (prev === null || prev.status !== snap.status) change.status = snap.status;
    if (prev === null || prev.docKey !== docKey) change.doc = snap.doc;
    const now = Date.now();
    const { t, lang } = p.i18n();
    // bez `await` przed `saveContent`: transakcja `rw` startuje w tym samym takcie
    return repos.notes
      .saveContent(id, change, { docClock: base }, now, {
        createIfMissing,
        copyTitle: (tt) => noteCopyTitle('conflict', tt, now, t, lang),
      })
      .then((res) => {
        switch (res.kind) {
          case 'saved':
          case 'savedWithCopy': {
            // nowa baza tylko, gdy wysłaliśmy treść (wtedy rekord ma naszą treść)
            if (change.doc !== undefined) base = res.note.fieldClock['doc'] ?? null;
            persisted = { title: snap.title, status: snap.status, docKey };
            if (prev === null) {
              createdThisVisit = true;
              p.onCreated();
            }
            // karta, która oddała edycję, nie ogłasza kopii (widzi ją lista notatek)
            if (res.kind === 'savedWithCopy' && role === 'owner') {
              const copyId = res.copy.id;
              toast(t('notes.editor.savedConflictCopy'), {
                action: {
                  label: t('notes.editor.open'),
                  onClick: () => {
                    p.openNote(copyId);
                  },
                },
              });
            }
            return;
          }
          // ostatni zapis karty, która już oddała edycję, nie zmienia jej trybu (czytelnik)
          case 'deleted':
            if (role === 'owner') enterHalted('deleted');
            throw new Error('notatka usunięta');
          case 'missing':
            if (role === 'owner') enterHalted('missing');
            throw new Error('brak notatki');
        }
      });
  };

  const makeSaver = (): NoteSaver => {
    const myEpoch = epoch;
    /** Dokładny tekst szkicu, który zapisał ten saver — usuwamy tylko jego (porównaj-i-usuń). */
    let myRaw: string | null = null;
    return createNoteSaver({
      read,
      // po utracie własności żaden kolejny zapis tego savera nie rusza: wystarczy szkic
      // (inaczej zapis kolejkowany za trwającym trafiłby do bazy po odczycie nowej karty)
      persist: (snap) =>
        epoch === myEpoch ? persist(snap) : Promise.reject(new Error('karta oddała edycję')),
      isComposing: () => {
        try {
          return !editor.isDestroyed && editor.view.composing;
        } catch {
          return false;
        }
      },
      writeDraft: (snap) => {
        const d = draftFromSnapshot(id, snap, base, Date.now());
        if (!writeDraft(storage, d)) return false;
        myRaw = serializeDraft(d);
        lastOwnRaw = myRaw;
        return true;
      },
      clearDraft: () => {
        if (myRaw !== null) clearDraftIfSame(storage, id, myRaw);
        myRaw = null;
      },
      onState: (s) => {
        saveState = s;
        p.onSaveState(s);
      },
      setTimeout: globalThis.setTimeout.bind(globalThis),
      clearTimeout: globalThis.clearTimeout.bind(globalThis),
    });
  };

  const restoredToast = (): void => {
    toast(tr('notes.editor.restoredDraft'));
  };

  /** Nowy saver właściciela: tryb edycji; treść już w edytorze. */
  const becomeOwner = (): NoteSaver => {
    const s = makeSaver();
    saver = s;
    setRole('owner');
    setEditable(true);
    return s;
  };

  /**
   * Karta właśnie została pisarzem: odczyt rekordu i szkicu, jedno wczytanie treści.
   * `given` — szkic do rozstrzygnięcia zamiast odczytu z pamięci (przywrócenie po usunięciu):
   * `raw` = jego tekst w `localStorage` (`null` = tylko w pamięci karty).
   * Wszystkie odczyty i zapisy (IO) przed `becomeOwner` — błąd zostawia kartę bez edycji.
   */
  const startOwner = async (given?: { draft: NoteDraft; raw: string | null }): Promise<void> => {
    const myEpoch = epoch;
    const rec = await p.db.notes.get(id);
    if (stale(myEpoch)) return;
    const raw = given === undefined ? readDraftRaw(storage, id) : given.raw;
    const draft = given === undefined ? readDraft(storage, id) : given.draft;
    const quiet = given !== undefined;
    const dropStored = (): void => {
      if (raw !== null) clearDraftIfSame(storage, id, raw);
    };
    if (rec !== undefined && rec.deletedAt !== undefined) {
      // szkic zostaje do „Przywróć” — wtedy rozstrzygnie go `resolveDraft` z żywym rekordem
      const recDoc = normalizeDoc(rec.doc);
      loadDoc(editor, recDoc);
      base = rec.fieldClock['doc'] ?? null;
      persisted = persistedOf(rec.title, rec.status, recDoc);
      setFields(rec.title, rec.status);
      p.onLinks();
      halted = true;
      setEditable(false);
      setRole('deleted');
      return;
    }
    if (rec === undefined) {
      if (draft === null && !p.draftMode) {
        setRole('missing');
        return;
      }
      // Ruling 9: rekord powstaje przy pierwszym niepustym zapisie (z id z adresu)
      loadDoc(editor, draft === null ? emptyDoc() : normalizeDoc(draft.doc));
      halted = false;
      createIfMissing = true;
      base = null;
      persisted = null;
      setFields(draft?.title ?? '', draft?.status ?? 'seedling');
      p.onLinks();
      const s = becomeOwner();
      if (draft === null) {
        s.markSaved(read());
        return;
      }
      // saver przejmuje szkic (zapisuje własny, usuwa go po udanym zapisie)
      s.change();
      s.flushSync();
      if (!quiet) restoredToast();
      return;
    }

    const recDoc = normalizeDoc(rec.doc);
    const res = draft === null ? null : resolveDraft(draft, rec);
    if (draft !== null && res === 'copy') {
      // szkic oparty na starszej wersji → osobna notatka; nic nie ginie (Ruling 11, 13)
      const { t, lang } = p.i18n();
      const copy = await repos.notes.create(
        {
          title: noteCopyTitle('draft', draft.title, draft.at, t, lang),
          doc: normalizeDoc(draft.doc),
          status: draft.status,
        },
        Date.now(),
      );
      // od razu: kopia już jest — przerwane wczytanie nie może jej utworzyć drugi raz
      dropStored();
      if (stale(myEpoch)) return;
      toast(t('notes.editor.savedDraftCopy'), {
        action: {
          label: t('notes.editor.open'),
          onClick: () => {
            p.openNote(copy.id);
          },
        },
      });
    }
    if (res === 'discard') dropStored();
    const apply = draft !== null && res === 'apply';
    loadDoc(editor, apply ? normalizeDoc(draft.doc) : recDoc);
    halted = false;
    createIfMissing = false;
    base = rec.fieldClock['doc'] ?? null;
    persisted = persistedOf(rec.title, rec.status, recDoc);
    if (p.draftMode) p.onCreated();
    if (apply) {
      setFields(draft.title, draft.status);
      p.onLinks();
      const s = becomeOwner();
      s.markSaved({ title: rec.title, doc: recDoc, status: rec.status });
      s.change();
      s.flushSync();
      if (!quiet) restoredToast();
      return;
    }
    setFields(rec.title, rec.status);
    p.onLinks();
    becomeOwner().markSaved(read());
  };

  /** `startOwner` z obsługą błędu (nigdy nie odrzuca). */
  const ownerStart = (given?: { draft: NoteDraft; raw: string | null }): Promise<void> =>
    startOwner(given).catch(failLoad);

  const promote = (): Promise<void> => {
    if (
      closed ||
      role === 'owner' ||
      role === 'deleted' ||
      role === 'missing' ||
      role === 'error'
    ) {
      return Promise.resolve();
    }
    promoting ??= ownerStart().finally(() => {
      promoting = null;
    });
    return promoting;
  };

  /** Czytelnik czeka w kolejce blokady: zamknięcie karty-pisarza → ta karta przejmuje. */
  const waitForOwner = (): void => {
    if (!coord.usesLocks || closed) return;
    waitAbort?.abort();
    const ac = new AbortController();
    waitAbort = ac;
    void coord.waitForOwnership(ac.signal).then((got) => {
      if (got && !closed) void promote();
    });
  };

  coord.onLost(() => {
    if (closed) return;
    // (d) najpierw szkic i start zapisu (gdy żaden nie trwa — transakcja rusza teraz),
    // dopiero potem nowe pokolenie: zapis kolejkowany za trwającym już nie ruszy
    const s = saver;
    saver = null;
    if (s !== null) s.flushSync();
    epoch += 1;
    // bez ponowień jako czytelnik (szkic zostaje dla nowej karty)
    if (s !== null) void s.dispose();
    halted = false;
    setRole('reader');
    setEditable(false);
    waitForOwner();
  });

  void (async () => {
    const ok = await acquireNote(coord);
    if (isClosed()) return;
    if (ok) {
      await promote();
      return;
    }
    setRole('reader');
    waitForOwner();
  })().catch(failLoad);

  return {
    get role() {
      return role;
    },
    get saveState() {
      return saveState;
    },
    setTitle(v) {
      if (role !== 'owner') return;
      setFields(v, status);
      saver?.change();
    },
    setStatus(s) {
      if (role !== 'owner' || s === status) return;
      setFields(title, s);
      saver?.change();
      void saver?.flush();
    },
    change() {
      if (role === 'owner') saver?.change();
    },
    compositionEnd() {
      saver?.compositionEnd();
    },
    flush() {
      return saver?.flush() ?? Promise.resolve();
    },
    flushSync() {
      saver?.flushSync();
    },
    async takeOver() {
      if (closed || role !== 'reader') return;
      try {
        await coord.takeOver();
      } catch {
        if (!isClosed()) toast.error(tr('notes.editor.takeOverError'));
        return;
      }
      await promote();
    },
    async restore() {
      if (closed || role !== 'deleted') return;
      // szkic z pamięci (np. zmiany sprzed usunięcia z poprzedniej wizyty) ma pierwszeństwo:
      // edytor pokazuje wtedy tylko wersję z bazy; bez szkicu — stan edytora
      const raw = readDraftRaw(storage, id);
      const stored = readDraft(storage, id);
      const given =
        stored === null
          ? { draft: draftFromSnapshot(id, read(), base, Date.now()), raw: null }
          : { draft: stored, raw };
      try {
        await repos.notes.restore(id, Date.now());
      } catch {
        if (!isClosed()) toast.error(tr('notes.editor.restoreError'));
        return;
      }
      if (isClosed()) return;
      role = 'loading';
      await ownerStart(given);
    },
    async remove() {
      if (role !== 'owner') return false;
      const s = saver;
      if (persisted === null) {
        // szkic `?nowa` bez rekordu: porzucony — ostatni zapis nie może go utworzyć
        halted = true;
        saver = null;
        if (s !== null) await s.dispose();
        if (lastOwnRaw !== null) clearDraftIfSame(storage, id, lastOwnRaw);
        // trwający pierwszy zapis zdążył wstawić rekord → usuwamy go normalnie
        if (!hasRecord()) {
          setEditable(false);
          return false;
        }
      } else if (s !== null) {
        await s.flush();
      }
      await repos.notes.remove(id, Date.now());
      enterHalted('deleted');
      return true;
    },
    noticeDeleted() {
      if (role === 'owner') enterHalted('deleted');
    },
    close() {
      closed = true;
      waitAbort?.abort();
      const s = saver;
      saver = null;
      const wasOwner = role === 'owner';
      if (s === null) {
        coord.close();
        return;
      }
      void (async () => {
        try {
          await s.dispose();
          if (wasOwner && createdThisVisit) await repos.notes.removeIfEmpty(id, Date.now());
        } catch {
          // szkic zostaje w localStorage — przy kolejnym otwarciu `resolveDraft`
        } finally {
          // blokada do końca ostatniego zapisu — następna karta czyta po nim
          coord.close();
        }
      })();
    },
  };
}

/**
 * Sesja edytora notatki `noteId`. `draftMode` (`?nowa=1`) czytane przy montowaniu — zdjęcie
 * parametru po pierwszym zapisie nie przemontowuje edytora. Ekran montuje hook z `key={id}`.
 */
export function useNoteSession(
  noteId: string,
  draftMode: boolean,
  deps: NoteSessionDeps = {},
): NoteSession {
  const { t, i18n } = useTranslation();
  const db = useDb();
  const repos = useRepos();
  const navigate = useNavigate();
  const location = useLocation();
  const [, setSearchParams] = useSearchParams();
  const [role, setRole] = useState<NoteRole>('loading');
  const [saveState, setSaveState] = useState<SaveState>('saved');
  const [fields, setFields] = useState<{ title: string; status: NoteStatus }>({
    title: '',
    status: 'seedling',
  });
  const [linkIds, setLinkIds] = useState<string[]>([]);
  const [canTakeOver, setCanTakeOver] = useState(true);
  /** Numer próby — „Spróbuj ponownie” po błędzie wczytania tworzy sesję od nowa. */
  const [attempt, setAttempt] = useState(0);
  const linkKey = useRef('');
  /** Id linków dokumentu do `useNoteTitles` — nowa tablica tylko przy zmianie zbioru. */
  const updateLinks = useCallback((ed: Editor): void => {
    if (ed.isDestroyed) return;
    const ids = linkIdsOf(ed);
    const key = ids.join('\u0000');
    if (key === linkKey.current) return;
    linkKey.current = key;
    setLinkIds(ids);
  }, []);

  // stałe na życie hooka (zmiana obiektu `deps` w renderze nie przemontowuje sesji)
  const [initial] = useState(() => ({ draftMode, deps }));
  const ctlRef = useRef<Controller | null>(null);
  const lang: Lang = i18n.language === 'en' ? 'en' : 'pl';
  const latest = useRef({ t, lang });
  const routeState: unknown = location.state;
  const routing = useRef({ navigate, setSearchParams, state: routeState });
  useEffect(() => {
    latest.current = { t, lang };
    routing.current = { navigate, setSearchParams, state: routeState };
  });

  const extensions = useMemo(
    () =>
      buildExtensions({
        mode: 'edit',
        placeholder: t('notes.placeholder'),
        onTooLongPaste: () => {
          toast(appI18n.t('notes.pasteTooLong'));
        },
        slash: createSlashSuggestion(),
        noteLink: createNoteLinkSuggestion({ repos, currentId: noteId }),
        onCreateFromDead: (label, pos, ed) => {
          void createFromDeadLink(ed, repos, label, pos);
        },
      }),
    // rozszerzenia tylko przy tworzeniu edytora
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  const editor = useEditor(
    {
      extensions,
      editable: role === 'owner',
      immediatelyRender: true,
      shouldRerenderOnTransaction: false,
      editorProps: {
        // kursor przewijany ponad stały pasek narzędzi (dotyk) i krawędzie
        scrollMargin: { top: 8, right: 8, bottom: 96, left: 8 },
        scrollThreshold: { top: 8, right: 8, bottom: 96, left: 8 },
        attributes: { class: 'note-content', 'aria-label': t('notes.editor.contentLabel') },
        handleDOMEvents: {
          compositionend: () => {
            ctlRef.current?.compositionEnd();
            return false;
          },
        },
      },
      onUpdate: ({ editor: ed }) => {
        ctlRef.current?.change();
        updateLinks(ed);
      },
    },
    [],
  );

  useEffect(() => {
    const d = initial.deps;
    const coord = (d.createCoordinator ?? createNoteCoordinator)(noteId);
    const ctl = createController({
      id: noteId,
      draftMode: initial.draftMode,
      editor,
      db,
      repos,
      coord,
      storage: d.storage === undefined ? safeStorage() : d.storage,
      win: d.win ?? window,
      doc: d.doc ?? document,
      i18n: () => latest.current,
      onRole: (r) => {
        setRole(r);
        setCanTakeOver(coord.canTakeOver);
      },
      onSaveState: setSaveState,
      onFields: (title, status) => {
        setFields({ title, status });
      },
      onLinks: () => {
        updateLinks(editor);
      },
      onCreated: () => {
        const r = routing.current;
        // ta sama trasa bez `?nowa` (replace) — edytor się nie przemontowuje
        r.setSearchParams({}, { replace: true, state: r.state });
      },
      openNote: (id) => {
        void routing.current.navigate(noteHref(id));
      },
    });
    ctlRef.current = ctl;
    // (c) odpięcie słuchaczy strony przed `dispose` w `close()`
    const unbind = bindPageLifecycle(ctl, d.win ?? window, d.doc ?? document);
    return () => {
      unbind();
      if (ctlRef.current === ctl) ctlRef.current = null;
      ctl.close();
    };
    // `attempt` tylko wyzwala nową sesję
  }, [noteId, editor, db, repos, initial, updateLinks, attempt]);

  // versionchange (Ruling 15): szkic synchronicznie, zapis z limitem czasu
  const flushHook = useMemo(
    () => ({
      sync: () => {
        ctlRef.current?.flushSync();
      },
      async: () => ctlRef.current?.flush() ?? Promise.resolve(),
    }),
    [],
  );
  useRegisterFlush(flushHook);

  // zamknięcie karty przy nieudanym zapisie — przeglądarka pyta (szkic i tak jest)
  useEffect(() => {
    if (saveState !== 'error' || role !== 'owner') return;
    const onBeforeUnload = (e: BeforeUnloadEvent): void => {
      e.preventDefault();
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => {
      window.removeEventListener('beforeunload', onBeforeUnload);
    };
  }, [saveState, role]);

  const note = useLiveQuery(() => db.notes.get(noteId), [db, noteId]);

  // czytelnik (i karta w trakcie wczytywania): treść na żywo; właściciel nigdy (Ruling 16)
  useEffect(() => {
    const ctl = ctlRef.current;
    if (note === undefined || ctl === null) return;
    if (ctl.role === 'owner' && note.deletedAt !== undefined) {
      ctl.noticeDeleted();
      return;
    }
    if (ctl.role !== 'reader' && ctl.role !== 'loading' && ctl.role !== 'error') return;
    if (editor.isDestroyed) return;
    loadDoc(editor, normalizeDoc(note.doc));
    updateLinks(editor);
  }, [note, editor, updateLinks]);

  const loaded = useNoteTitles(linkIds);
  const ownTitle = role === 'owner' || role === 'deleted' ? fields.title : (note?.title ?? '');
  const titles = useMemo(() => {
    if (loaded === undefined || !loaded.has(noteId)) return loaded;
    // link do siebie: bieżący tytuł z edytora; szkic bez rekordu też jest „żywy”
    const map = new Map(loaded);
    map.set(noteId, { title: ownTitle, live: role !== 'deleted' });
    return map;
  }, [loaded, noteId, ownTitle, role]);

  const owner = role === 'owner' || role === 'deleted';
  return {
    role,
    note,
    editor,
    saveState,
    titles,
    title: ownTitle,
    status: owner ? fields.status : (note?.status ?? 'seedling'),
    canTakeOver,
    setTitle: (v) => ctlRef.current?.setTitle(v),
    setStatus: (s) => ctlRef.current?.setStatus(s),
    flush: () => ctlRef.current?.flush() ?? Promise.resolve(),
    saveStateNow: () => ctlRef.current?.saveState ?? 'saved',
    takeOver: () => ctlRef.current?.takeOver() ?? Promise.resolve(),
    restore: () => ctlRef.current?.restore() ?? Promise.resolve(),
    remove: () => ctlRef.current?.remove() ?? Promise.resolve(false),
    retry: () => {
      setRole('loading');
      setAttempt((a) => a + 1);
    },
  };
}

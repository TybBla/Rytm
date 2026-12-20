import 'fake-indexeddb/auto';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Fragment, StrictMode } from 'react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { toast } from 'sonner';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DataProvider } from '@/app/DataProvider';
import type { TabCoordinator } from '@/app/focus/tabCoordinator';
import { createNoteCoordinator } from '@/app/notes/noteCoordinator';
import { draftKey } from '@/app/notes/noteDraft';
import { Toaster } from '@/components/ui/sonner';
import { createDb, type RytmDB } from '@/data/db';
import { createRepositories, seedDefaults, type Repositories } from '@/data/repositories';
import { SETTINGS_ID } from '@/data/schemas';
import { docPlainText, type NoteDoc } from '@/domain/noteDoc';
import { initI18n, pl } from '@/i18n';
import { ChannelBus, FakeLockCore } from '@/test/fakeTabApis';
import { NoteEditorScreen } from './NoteEditorScreen';
import type { NoteSessionDeps } from './noteSession';

/** Tyle edytora, ile potrzebują testy (bez importu TipTapa poza leniwym chunkiem). */
interface Ed {
  readonly isEditable: boolean;
  getText(): string;
  commands: {
    insertContent(text: string): boolean;
    clearContent(emitUpdate?: boolean): boolean;
  };
}

const T0 = 1_760_000_000_000;
let db: RytmDB;
let repos: Repositories;
let core: FakeLockCore;
let bus: ChannelBus;
let n = 0;

const para = (text: string): NoteDoc => ({
  type: 'doc',
  content: [{ type: 'paragraph', content: [{ type: 'text', text }] }],
});
const linkDoc = (noteId: string, label: string): NoteDoc => ({
  type: 'doc',
  content: [{ type: 'paragraph', content: [{ type: 'wikiLink', attrs: { noteId, label } }] }],
});

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(T0);
  localStorage.clear();
  await initI18n('pl');
  db = createDb(`note-editor-test-${String(n++)}`);
  await seedDefaults(db, Date.now(), 'Europe/Warsaw');
  await db.settings.update(SETTINGS_ID, { language: 'pl' });
  repos = createRepositories(db);
  core = new FakeLockCore();
  bus = new ChannelBus();
});
afterEach(async () => {
  toast.dismiss(); // toasty sonnera są globalne: „Cofnij” z poprzedniego testu zdublowałby przycisk
  vi.useRealTimers();
  db.close();
  await db.delete();
});

function Loc({ id }: { id: string }) {
  const l = useLocation();
  return <output data-testid={`loc-${id}`}>{l.pathname + l.search}</output>;
}

let tabSeq = 0;
/** `wrap` podmienia metody koordynatora (np. awaria `tryAcquire` w pierwszej próbie). */
function tabDeps(wrap?: (c: TabCoordinator, attempt: number) => TabCoordinator): NoteSessionDeps {
  const locks = core.client();
  const tabId = `tab-${String(tabSeq++)}`;
  let attempt = 0;
  return {
    createCoordinator: (id) => {
      const c = createNoteCoordinator(id, { locks, openChannel: bus.open, tabId, setTimeout });
      return wrap === undefined ? c : wrap(c, attempt++);
    },
  };
}

/** Jedna „karta”: własny DataProvider, router i koordynator (wspólna baza, blokady i szyna). */
function openTab(url: string, name = 'a', strict = false, deps: NoteSessionDeps = tabDeps()) {
  const Wrap = strict ? StrictMode : Fragment;
  const view = render(
    <Wrap>
      <DataProvider db={db}>
        <MemoryRouter initialEntries={[url]}>
          <div data-testid={`tab-${name}`}>
            <Routes>
              <Route path="/notatki/:id" element={<NoteEditorScreen deps={deps} />} />
              <Route path="/notatki/:id/druk" element={<p>Widok druku</p>} />
              <Route path="/notatki" element={<p>Lista notatek</p>} />
            </Routes>
            <Loc id={name} />
          </div>
        </MemoryRouter>
        <Toaster />
      </DataProvider>
    </Wrap>,
  );
  const tab = () => within(screen.getByTestId(`tab-${name}`));
  return { view, tab };
}

function editorIn(name = 'a'): Ed {
  const dom = screen.getByTestId(`tab-${name}`).querySelector('.ProseMirror');
  const ed: unknown = dom === null ? undefined : Reflect.get(dom, 'editor');
  if (typeof ed !== 'object' || ed === null || !('commands' in ed)) throw new Error('brak edytora');
  // cast: TipTap zapisuje instancję edytora w `dom.editor` (TiptapEditorHTMLElement)
  return ed as Ed;
}

async function ownerEditor(name = 'a'): Promise<Ed> {
  await waitFor(() => {
    expect(editorIn(name).isEditable).toBe(true);
  });
  return editorIn(name);
}

const textOf = (doc: unknown): string =>
  docPlainText(
    // cast: rekord ma `doc` jako luźny obiekt; normalizacja niepotrzebna do odczytu tekstu
    doc as NoteDoc,
  );

const SAVE_WAIT = { timeout: 4000 };

describe('NoteEditorScreen', () => {
  it('istniejąca notatka: tytuł i treść z rekordu, zmiana zapisana po debounce', async () => {
    const note = await repos.notes.create({ title: 'Notatka A', doc: para('Treść A') }, T0);
    openTab(`/notatki/${note.id}`);
    const ed = await ownerEditor();
    expect(screen.getByRole('textbox', { name: pl.notes.editor.titleLabel })).toHaveValue(
      'Notatka A',
    );
    expect(ed.getText()).toBe('Treść A');
    act(() => {
      ed.commands.insertContent('B');
    });
    await waitFor(async () => {
      expect(textOf((await db.notes.get(note.id))?.doc)).toContain('B');
    }, SAVE_WAIT);
    await waitFor(() => {
      expect(screen.getByText(pl.notes.editor.saveState.saved)).toHaveAttribute('role', 'status');
    });
  });

  it('nieznane id bez ?nowa → „Nie ma takiej notatki”', async () => {
    openTab('/notatki/nieznana');
    expect(await screen.findByText(pl.notes.editor.missingBar)).toBeVisible();
  });

  it('Drukuj: pusty, niezapisany szkic → toast zamiast przejścia do druku', async () => {
    const user = userEvent.setup();
    openTab('/notatki/szkic-druk?nowa=1');
    await ownerEditor();
    await user.click(screen.getByRole('button', { name: pl.notes.editor.more }));
    await user.click(await screen.findByRole('menuitem', { name: pl.notes.export.print }));
    expect(await screen.findByText(pl.notes.print.notSaved)).toBeVisible();
    expect(screen.getByTestId('loc-a')).toHaveTextContent('/notatki/szkic-druk');
  });

  it('Drukuj: notatka utworzona w tej wizycie i opróżniona → toast „pusta”, bez druku i usunięcia', async () => {
    const user = userEvent.setup();
    openTab('/notatki/szkic-pusta?nowa=1');
    await ownerEditor();
    const title = screen.getByRole('textbox', { name: pl.notes.editor.titleLabel });
    await user.type(title, 'X');
    await waitFor(async () => {
      expect((await db.notes.get('szkic-pusta'))?.title).toBe('X');
    }, SAVE_WAIT);
    await user.clear(title);
    await waitFor(async () => {
      expect((await db.notes.get('szkic-pusta'))?.title).toBe('');
    }, SAVE_WAIT);
    await user.click(screen.getByRole('button', { name: pl.notes.editor.more }));
    await user.click(await screen.findByRole('menuitem', { name: pl.notes.export.print }));
    expect(await screen.findByText(pl.notes.print.empty)).toBeVisible();
    expect(screen.getByTestId('loc-a')).toHaveTextContent('/notatki/szkic-pusta');
    expect(screen.getByTestId('loc-a').textContent).not.toContain('druk');
    expect(await db.notes.get('szkic-pusta')).toBeDefined();
  });

  it('Drukuj: zapisana notatka → przejście na /druk', async () => {
    const user = userEvent.setup();
    const note = await repos.notes.create({ title: 'Notatka A', doc: para('Treść A') }, T0);
    const base = tabDeps();
    openTab(`/notatki/${note.id}`, 'a', false, base);
    await ownerEditor();
    await user.click(screen.getByRole('button', { name: pl.notes.editor.more }));
    await user.click(await screen.findByRole('menuitem', { name: pl.notes.export.print }));
    await waitFor(() => {
      expect(screen.getByTestId('loc-a')).toHaveTextContent(`/notatki/${note.id}/druk`);
    });
  });

  it('szkic ?nowa=1 bez zmian i odmontowanie → brak rekordu', async () => {
    const { view } = openTab('/notatki/szkic-1?nowa=1');
    await ownerEditor();
    view.unmount();
    await new Promise((r) => setTimeout(r, 50));
    expect(await db.notes.get('szkic-1')).toBeUndefined();
  });

  it('szkic ?nowa=1: tytuł → rekord z id z adresu, ?nowa zdjęte bez przemontowania', async () => {
    openTab('/notatki/szkic-2?nowa=1');
    const ed = await ownerEditor();
    await userEvent.type(
      screen.getByRole('textbox', { name: pl.notes.editor.titleLabel }),
      'Notatka A',
    );
    await waitFor(async () => {
      expect((await db.notes.get('szkic-2'))?.title).toBe('Notatka A');
    }, SAVE_WAIT);
    await waitFor(() => {
      expect(screen.getByTestId('loc-a').textContent).toBe('/notatki/szkic-2');
    });
    expect(editorIn()).toBe(ed);
  });

  it('notatka utworzona w tej wizycie i wyczyszczona → tombstone; stara wyczyszczona zostaje', async () => {
    const first = openTab('/notatki/szkic-3?nowa=1');
    const ed = await ownerEditor();
    act(() => {
      ed.commands.insertContent('X');
    });
    await waitFor(async () => {
      expect(await db.notes.get('szkic-3')).toBeDefined();
    }, SAVE_WAIT);
    act(() => {
      ed.commands.clearContent(true);
    });
    first.view.unmount();
    await waitFor(async () => {
      expect((await db.notes.get('szkic-3'))?.deletedAt).toBeDefined();
    });

    const old = await repos.notes.create({ title: '', doc: para('Treść B') }, T0);
    const second = openTab(`/notatki/${old.id}`, 'b');
    const ed2 = await ownerEditor('b');
    act(() => {
      ed2.commands.clearContent(true);
    });
    second.view.unmount();
    await waitFor(async () => {
      expect(textOf((await db.notes.get(old.id))?.doc)).toBe('');
    });
    expect((await db.notes.get(old.id))?.deletedAt).toBeUndefined();
  });

  it('druga karta: tylko do odczytu na żywo, „Edytuj tutaj” przejmuje z niezapisaną zmianą', async () => {
    const note = await repos.notes.create({ title: 'Notatka A', doc: para('Treść A') }, T0);
    openTab(`/notatki/${note.id}`, 'a');
    const a = await ownerEditor('a');
    const tabB = openTab(`/notatki/${note.id}`, 'b').tab;
    await screen.findByTestId('tab-b');
    expect(await tabB().findByText(pl.notes.editor.readerBar)).toBeVisible();
    expect(editorIn('b').isEditable).toBe(false);

    act(() => {
      a.commands.insertContent('B');
    });
    await waitFor(() => {
      expect(editorIn('b').getText()).toContain('B');
    }, SAVE_WAIT);

    act(() => {
      a.commands.insertContent('C');
    });
    await userEvent.click(tabB().getByRole('button', { name: pl.notes.editor.takeOver }));
    await ownerEditor('b');
    await waitFor(() => {
      expect(editorIn('a').isEditable).toBe(false);
    });
    expect(within(screen.getByTestId('tab-a')).getByText(pl.notes.editor.readerBar)).toBeVisible();
    await waitFor(async () => {
      expect(textOf((await db.notes.get(note.id))?.doc)).toContain('C');
    });
    expect(editorIn('b').getText()).toContain('C');
  });

  it('szkic awaryjny z zegarem rekordu → treść ze szkicu, toast, klucz usunięty po zapisie', async () => {
    const note = await repos.notes.create({ title: 'Notatka A', doc: para('Treść A') }, T0);
    localStorage.setItem(
      draftKey(note.id),
      JSON.stringify({
        v: 1,
        noteId: note.id,
        title: 'Notatka A',
        doc: para('Treść ze szkicu'),
        status: 'seedling',
        baseDocClock: note.fieldClock['doc'],
        at: T0,
      }),
    );
    openTab(`/notatki/${note.id}`);
    const ed = await ownerEditor();
    expect(ed.getText()).toBe('Treść ze szkicu');
    expect(await screen.findByText(pl.notes.editor.restoredDraft)).toBeVisible();
    await waitFor(async () => {
      expect(textOf((await db.notes.get(note.id))?.doc)).toBe('Treść ze szkicu');
    }, SAVE_WAIT);
    await waitFor(() => {
      expect(localStorage.getItem(draftKey(note.id))).toBeNull();
    });
  });

  it('szkic z innym zegarem → kopia „(niezapisana wersja, …)”, rekord bez zmian', async () => {
    const note = await repos.notes.create({ title: 'Notatka A', doc: para('Treść A') }, T0);
    localStorage.setItem(
      draftKey(note.id),
      JSON.stringify({
        v: 1,
        noteId: note.id,
        title: 'Notatka A',
        doc: para('Starszy szkic'),
        status: 'seedling',
        baseDocClock: T0 - 5000,
        at: T0 - 1000,
      }),
    );
    openTab(`/notatki/${note.id}`);
    const ed = await ownerEditor();
    expect(ed.getText()).toBe('Treść A');
    await waitFor(async () => {
      const all = await repos.notes.all();
      const copy = all.find((x) => x.id !== note.id);
      expect(copy?.title).toMatch(/^Notatka A \(niezapisana wersja, /);
      expect(textOf(copy?.doc)).toBe('Starszy szkic');
    });
    expect(textOf((await db.notes.get(note.id))?.doc)).toBe('Treść A');
    expect(localStorage.getItem(draftKey(note.id))).toBeNull();
    expect(await screen.findByText(pl.notes.editor.savedDraftCopy)).toBeVisible();
  });

  it('pagehide przy niezapisanej zmianie → szkic w localStorage synchronicznie', async () => {
    const note = await repos.notes.create({ title: 'Notatka A', doc: para('Treść A') }, T0);
    openTab(`/notatki/${note.id}`);
    const ed = await ownerEditor();
    act(() => {
      ed.commands.insertContent('D');
    });
    window.dispatchEvent(new Event('pagehide'));
    const raw = localStorage.getItem(draftKey(note.id));
    expect(raw).not.toBeNull();
    expect(raw).toContain('DTreść A');
    // zapis po pagehide też trafia do bazy i usuwa szkic
    await waitFor(() => {
      expect(localStorage.getItem(draftKey(note.id))).toBeNull();
    });
  });

  it('usunięcie w innej karcie → pasek; „Przywróć” → żywa, oczekująca zmiana zapisana', async () => {
    const note = await repos.notes.create({ title: 'Notatka A', doc: para('Treść A') }, T0);
    openTab(`/notatki/${note.id}`);
    const ed = await ownerEditor();
    act(() => {
      ed.commands.insertContent('E');
    });
    await repos.notes.remove(note.id, Date.now());
    expect(await screen.findByText(pl.notes.editor.deletedBar)).toBeVisible();
    expect(editorIn().isEditable).toBe(false);
    await userEvent.click(screen.getByRole('button', { name: pl.notes.editor.restore }));
    await waitFor(async () => {
      const rec = await db.notes.get(note.id);
      expect(rec?.deletedAt).toBeUndefined();
      expect(textOf(rec?.doc)).toBe('ETreść A');
    }, SAVE_WAIT);
    await ownerEditor();
    expect(screen.queryByText(pl.notes.editor.deletedBar)).toBeNull();
  });

  it('usunięcie z 2 backlinkami: tekst dialogu, tombstone, „Cofnij” przywraca', async () => {
    const target = await repos.notes.create({ title: 'Notatka C' }, T0);
    await repos.notes.create({ title: 'Notatka A', doc: linkDoc(target.id, 'Notatka C') }, T0);
    await repos.notes.create({ title: 'Notatka B', doc: linkDoc(target.id, 'Notatka C') }, T0);
    openTab(`/notatki/${target.id}`);
    await ownerEditor();
    await screen.findByRole('link', { name: /Notatka A/ });
    await userEvent.click(screen.getByRole('button', { name: pl.notes.editor.more }));
    await userEvent.click(await screen.findByRole('menuitem', { name: pl.notes.editor.delete }));
    expect(
      await screen.findByText('Na tę notatkę wskazują 2 notatki. Linki w nich zostaną wyszarzone.'),
    ).toBeVisible();
    await userEvent.click(screen.getByRole('button', { name: pl.notes.editor.deleteConfirm }));
    await waitFor(async () => {
      expect((await db.notes.get(target.id))?.deletedAt).toBeDefined();
    });
    expect(await screen.findByText('Lista notatek')).toBeVisible();
    await userEvent.click(await screen.findByRole('button', { name: pl.notes.editor.undo }));
    await waitFor(async () => {
      expect((await db.notes.get(target.id))?.deletedAt).toBeUndefined();
    });
  });

  it('linki zwrotne: tytuł źródła na żywo, link do siebie żywy', async () => {
    const b = await repos.notes.create({ title: 'Notatka B' }, T0);
    const a = await repos.notes.create({ title: 'Notatka A', doc: linkDoc(b.id, 'Notatka B') }, T0);
    await repos.notes.saveContent(
      b.id,
      { doc: linkDoc(b.id, 'Notatka B') },
      { docClock: b.fieldClock['doc'] ?? null },
      T0 + 1,
      { createIfMissing: false, copyTitle: (x) => x },
    );
    openTab(`/notatki/${b.id}`);
    await ownerEditor();
    const panel = await screen.findByRole('region', { name: pl.notes.editor.backlinksTitle });
    expect(await within(panel).findByRole('link', { name: /Notatka A/ })).toBeVisible();
    await repos.notes.update(a.id, { title: 'Notatka A2' }, T0 + 2);
    expect(await within(panel).findByRole('link', { name: /Notatka A2/ })).toBeVisible();
    // link do siebie w treści: żywy (bez przekreślenia „Notatka usunięta”)
    const editorDom = screen.getByTestId('tab-a').querySelector('.ProseMirror');
    expect(editorDom?.querySelector('.note-link-dead')).toBeNull();
    expect(editorDom?.querySelector('a.note-link')?.textContent).toBe('Notatka B');
  });

  it('StrictMode (podwójny montaż): karta zostaje właścicielem i zapisuje', async () => {
    const note = await repos.notes.create({ title: 'Notatka A', doc: para('Treść A') }, T0);
    openTab(`/notatki/${note.id}`, 'a', true);
    const ed = await ownerEditor();
    act(() => {
      ed.commands.insertContent('F');
    });
    await waitFor(async () => {
      expect(textOf((await db.notes.get(note.id))?.doc)).toBe('FTreść A');
    }, SAVE_WAIT);
  });

  it('zamknięcie karty-pisarza → czytelnik sam przejmuje edycję', async () => {
    const note = await repos.notes.create({ title: 'Notatka A', doc: para('Treść A') }, T0);
    const first = openTab(`/notatki/${note.id}`, 'a');
    await ownerEditor('a');
    openTab(`/notatki/${note.id}`, 'b');
    await screen.findByTestId('tab-b');
    expect(
      await within(screen.getByTestId('tab-b')).findByText(pl.notes.editor.readerBar),
    ).toBeVisible();
    first.view.unmount();
    const b = await ownerEditor('b');
    expect(within(screen.getByTestId('tab-b')).queryByText(pl.notes.editor.readerBar)).toBeNull();
    expect(b.getText()).toBe('Treść A');
  });

  it('zapis po zmianie treści w innej karcie (wyścig) → kopia i toast „Otwórz”', async () => {
    const note = await repos.notes.create({ title: 'Notatka A', doc: para('Treść A') }, T0);
    openTab(`/notatki/${note.id}`);
    const ed = await ownerEditor();
    // inna karta zapisała mimo blokady (np. przeglądarka bez Web Locks)
    await repos.notes.saveContent(
      note.id,
      { doc: para('Wersja z innej karty') },
      { docClock: note.fieldClock['doc'] ?? null },
      T0 + 1,
      { createIfMissing: false, copyTitle: (x) => x },
    );
    act(() => {
      ed.commands.insertContent('G');
    });
    expect(
      await screen.findByText(pl.notes.editor.savedConflictCopy, undefined, SAVE_WAIT),
    ).toBeVisible();
    const all = await repos.notes.all();
    expect(textOf((await db.notes.get(note.id))?.doc)).toBe('GTreść A');
    const copy = all.find((x) => x.id !== note.id);
    expect(copy?.title).toMatch(/^Notatka A \(wersja z innej karty, /);
    expect(textOf(copy?.doc)).toBe('Wersja z innej karty');
    // właściciel nie robi echa z bazy (Ruling 16): w edytorze dalej jego wersja
    expect(ed.getText()).toBe('GTreść A');
  });

  it('szkic do notatki usuniętej przed otwarciem → „Przywróć” zapisuje szkic, potem usuwa klucz', async () => {
    const note = await repos.notes.create({ title: 'Notatka A', doc: para('Treść A') }, T0);
    localStorage.setItem(
      draftKey(note.id),
      JSON.stringify({
        v: 1,
        noteId: note.id,
        title: 'Notatka A',
        doc: para('Niezapisana treść'),
        status: 'seedling',
        baseDocClock: note.fieldClock['doc'],
        at: T0,
      }),
    );
    await repos.notes.remove(note.id, T0 + 1);
    openTab(`/notatki/${note.id}`);
    expect(await screen.findByText(pl.notes.editor.deletedBar)).toBeVisible();
    // edytor pokazuje wersję z bazy, szkic czeka
    expect(editorIn().getText()).toBe('Treść A');
    expect(localStorage.getItem(draftKey(note.id))).not.toBeNull();
    await userEvent.click(screen.getByRole('button', { name: pl.notes.editor.restore }));
    await waitFor(async () => {
      const rec = await db.notes.get(note.id);
      expect(rec?.deletedAt).toBeUndefined();
      expect(textOf(rec?.doc)).toBe('Niezapisana treść');
    }, SAVE_WAIT);
    await waitFor(() => {
      expect(localStorage.getItem(draftKey(note.id))).toBeNull();
    });
    expect((await ownerEditor()).getText()).toBe('Niezapisana treść');
  });

  it('błąd wczytania → „Nie udało się wczytać notatki”, „Spróbuj ponownie” → edycja', async () => {
    const note = await repos.notes.create({ title: 'Notatka A', doc: para('Treść A') }, T0);
    const deps = tabDeps((c, attempt) =>
      attempt === 0 ? { ...c, tryAcquire: () => Promise.reject(new Error('awaria')) } : c,
    );
    openTab(`/notatki/${note.id}`, 'a', false, deps);
    expect(await screen.findByText(pl.notes.editor.loadError)).toBeVisible();
    expect(editorIn().isEditable).toBe(false);
    await userEvent.click(screen.getByRole('button', { name: pl.notes.editor.retry }));
    const ed = await ownerEditor();
    expect(ed.getText()).toBe('Treść A');
    expect(screen.queryByText(pl.notes.editor.loadError)).toBeNull();
  });

  it('nieudane „Edytuj tutaj” → komunikat błędu, karta zostaje czytelnikiem', async () => {
    const note = await repos.notes.create({ title: 'Notatka A', doc: para('Treść A') }, T0);
    openTab(`/notatki/${note.id}`, 'a');
    await ownerEditor('a');
    const deps = tabDeps((c) => ({ ...c, takeOver: () => Promise.reject(new Error('awaria')) }));
    openTab(`/notatki/${note.id}`, 'b', false, deps);
    const tabB = await screen.findByTestId('tab-b');
    await userEvent.click(
      await within(tabB).findByRole('button', { name: pl.notes.editor.takeOver }),
    );
    // każda „karta” w teście ma własny Toaster
    expect((await screen.findAllByText(pl.notes.editor.takeOverError))[0]).toBeVisible();
    expect(editorIn('b').isEditable).toBe(false);
    expect(editorIn('a').isEditable).toBe(true);
  });

  it('usunięcie szkicu ?nowa z niezapisaną treścią → brak rekordu i brak szkicu', async () => {
    openTab('/notatki/szkic-4?nowa=1');
    const ed = await ownerEditor();
    act(() => {
      ed.commands.insertContent('Y');
    });
    window.dispatchEvent(new Event('pagehide'));
    expect(localStorage.getItem(draftKey('szkic-4'))).not.toBeNull();
    await userEvent.click(screen.getByRole('button', { name: pl.notes.editor.more }));
    await userEvent.click(await screen.findByRole('menuitem', { name: pl.notes.editor.delete }));
    await userEvent.click(
      await screen.findByRole('button', { name: pl.notes.editor.deleteConfirm }),
    );
    expect(await screen.findByText('Lista notatek')).toBeVisible();
    await new Promise((r) => setTimeout(r, 1200));
    const rec = await db.notes.get('szkic-4');
    // pagehide mógł zdążyć wstawić rekord — wtedy jest usunięty (tombstone), nigdy żywy
    expect(rec === undefined || rec.deletedAt !== undefined).toBe(true);
    expect(localStorage.getItem(draftKey('szkic-4'))).toBeNull();
  });
});

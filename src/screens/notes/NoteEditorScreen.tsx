import { useState } from 'react';
import { EditorContent } from '@tiptap/react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useTranslation } from 'react-i18next';
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router';
import { toast } from 'sonner';
import { z } from 'zod';
import { useDb, useRepos, useSettings } from '@/app/hooks';
import {
  notePrintHref,
  NoteParamsSchema,
  NoteSearchSchema,
  parseSearch,
  ROUTES,
} from '@/app/routes';
import { BacklinksPanel } from './BacklinksPanel';
import { DeleteNoteDialog } from './DeleteNoteDialog';
import { isDocEmpty, normalizeDoc } from '@/domain/noteDoc';
import { exportNote } from './export/exportNote';
import { NoteHeader } from './NoteHeader';
import { NoteTitlesContext } from './noteTitles';
import { ReadOnlyBar } from './ReadOnlyBar';
import { BubbleToolbar } from './editor/BubbleToolbar';
import { EditorToolbar, TOOLBAR_RESERVE_PX } from './editor/EditorToolbar';
import { useCoarsePointer } from './editor/useCoarsePointer';
import { useNoteSession } from './editor/useNoteSession';
import { NOTE_UNDO_MS, type NoteSessionDeps } from './noteSession';

/** Stan nawigacji z listy: `?q`/`?status`, do których wraca „wstecz”. */
const ListStateSchema = z.object({ listSearch: z.string().startsWith('?').max(500) });

/** `?q=…&status=…` z `location.state` albo `''`. */
export function listSearchFrom(state: unknown): string {
  const parsed = ListStateSchema.safeParse(state);
  return parsed.success ? parsed.data.listSearch : '';
}

/**
 * Ekran edytora (leniwy chunk z TipTapem). Sesja montowana z `key={id}`: przejście linkiem
 * do innej notatki to nowa sesja (blokada, autozapis), a zdjęcie `?nowa` — nie.
 */
export function NoteEditorScreen({ deps }: { deps?: NoteSessionDeps }) {
  const params = NoteParamsSchema.safeParse(useParams());
  const [search] = useSearchParams();
  const { nowa } = parseSearch(NoteSearchSchema, search);
  const location = useLocation();
  if (!params.success) {
    return (
      <section className="flex flex-col gap-4">
        <ReadOnlyBar
          role="missing"
          canTakeOver={false}
          listHref={ROUTES.notes + listSearchFrom(location.state)}
          onTakeOver={() => Promise.resolve()}
          onRestore={() => Promise.resolve()}
        />
      </section>
    );
  }
  const id = params.data.id;
  return <NoteEditor key={id} id={id} draftMode={nowa === '1'} deps={deps} />;
}

function NoteEditor({
  id,
  draftMode,
  deps,
}: {
  id: string;
  draftMode: boolean;
  deps: NoteSessionDeps | undefined;
}) {
  const { t, i18n } = useTranslation();
  const repos = useRepos();
  const db = useDb();
  const settings = useSettings();
  const navigate = useNavigate();
  const location = useLocation();
  const session = useNoteSession(id, draftMode, deps);
  const [confirming, setConfirming] = useState(false);
  const backlinkCount = useLiveQuery(
    async () => (await repos.notes.backlinks(id)).length,
    [repos, id],
  );
  const listSearch = listSearchFrom(location.state);
  const listHref = ROUTES.notes + listSearch;
  const { role, editor } = session;
  const coarse = useCoarsePointer();
  const canEdit = role === 'owner';

  if (role === 'missing') {
    return (
      <section className="flex flex-col gap-4">
        <ReadOnlyBar
          role="missing"
          canTakeOver={false}
          listHref={listHref}
          onTakeOver={session.takeOver}
          onRestore={session.restore}
        />
      </section>
    );
  }

  const lang = i18n.language === 'en' ? 'en' : 'pl';
  // Eksport czyta stan edytora po `flush()` — plik ma też ostatnie znaki; dla pustego,
  // jeszcze niezapisanego szkicu to po prostu pusty plik z tytułem.
  const runExport = (kind: 'md' | 'html') => {
    void session
      .flush()
      .then(() =>
        exportNote({
          db,
          kind,
          title: session.title,
          doc: editor.getJSON(),
          lang,
          timeZone: settings?.timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone,
          untitled: t('notes.untitled'),
          now: Date.now(),
        }),
      )
      .then((fileName) => {
        toast(t('notes.export.done', { name: fileName }));
      })
      .catch(() => {
        toast.error(t('notes.export.failed'));
      });
  };
  const ready = role === 'owner' || role === 'reader';

  const confirmDelete = () => {
    setConfirming(false);
    void session
      .remove()
      .then((removed) => {
        void navigate(listHref);
        if (!removed) return;
        toast(t('notes.editor.deleted'), {
          duration: NOTE_UNDO_MS,
          action: {
            label: t('notes.editor.undo'),
            onClick: () => {
              repos.notes.restore(id, Date.now()).catch(() => {
                toast.error(t('notes.editor.actionError'));
              });
            },
          },
        });
      })
      .catch(() => {
        toast.error(t('notes.editor.actionError'));
      });
  };

  return (
    <article className="flex flex-col gap-5" aria-busy={role === 'loading'}>
      <NoteHeader
        backTo={listHref}
        title={session.title}
        status={session.status}
        saveState={role === 'owner' ? session.saveState : null}
        readOnly={role !== 'owner'}
        onTitle={session.setTitle}
        onStatus={session.setStatus}
        onTitleEnter={() => {
          // `focus` TipTapa przenosi fokus dopiero w rAF — szybkie pisanie trafiłoby do tytułu
          editor.view.focus();
          editor.commands.focus('start');
        }}
        {...(role === 'owner' && {
          onDelete: () => {
            setConfirming(true);
          },
        })}
        {...(ready && {
          onExportMarkdown: () => {
            runExport('md');
          },
          onExportHtml: () => {
            runExport('html');
          },
          onPrint: () => {
            // Widok druku czyta bazę — bez potwierdzonego zapisu wydrukowałby starą wersję.
            // Pusty, nigdy niezapisany szkic nie ma rekordu → ten sam komunikat.
            void session
              .flush()
              .then(async () => {
                const saved = session.saveStateNow() !== 'error' && (await db.notes.get(id));
                if (!saved) throw new Error('not saved');
                // Notatka zapisana, ale pusta (np. skasowano wszystko po utworzeniu): nic do druku
                if (saved.title.trim() === '' && isDocEmpty(normalizeDoc(saved.doc))) {
                  toast(t('notes.print.empty'));
                  return;
                }
                await navigate(notePrintHref(id), { state: { autoPrint: true } });
              })
              .catch(() => {
                toast.error(t('notes.print.notSaved'));
              });
          },
        })}
      />
      <ReadOnlyBar
        role={role}
        canTakeOver={session.canTakeOver}
        listHref={listHref}
        onTakeOver={session.takeOver}
        onRestore={session.restore}
        onRetry={session.retry}
      />
      {canEdit && <EditorToolbar editor={editor} coarse={coarse} />}
      <NoteTitlesContext value={session.titles}>
        {/* na dotyku stały pasek leży nad dolną krawędzią — treść zostawia mu miejsce */}
        <div style={canEdit && coarse ? { paddingBottom: TOOLBAR_RESERVE_PX } : undefined}>
          <EditorContent editor={editor} />
        </div>
      </NoteTitlesContext>
      {canEdit && <BubbleToolbar editor={editor} />}
      {role !== 'loading' && role !== 'error' && (
        <BacklinksPanel noteId={id} listSearch={listSearch} />
      )}
      <DeleteNoteDialog
        open={confirming}
        onOpenChange={setConfirming}
        backlinkCount={backlinkCount ?? 0}
        onConfirm={confirmDelete}
      />
    </article>
  );
}

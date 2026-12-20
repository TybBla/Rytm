import { useEffect, useMemo, useRef } from 'react';
import { EditorContent, useEditor } from '@tiptap/react';
import { useLiveQuery } from 'dexie-react-hooks';
import { ArrowLeft, Printer } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation, useNavigate, useParams } from 'react-router';
import { z } from 'zod';
import { useDb } from '@/app/hooks';
import { NoteParamsSchema, noteHref, ROUTES } from '@/app/routes';
import type { Note } from '@/data/schemas';
import { extractLinkedNoteIds, normalizeDoc } from '@/domain/noteDoc';
import { buildExtensions } from './editor/extensions';
import { NoteTitlesContext, useNoteTitles } from './noteTitles';

const PrintStateSchema = z.object({ autoPrint: z.literal(true) }).loose();
const BUTTON =
  'bg-field text-on-field rounded-button inline-flex min-h-11 items-center gap-2 px-4 font-medium';
const GHOST =
  'text-ink hover:bg-sunk rounded-button inline-flex min-h-11 items-center gap-2 px-4 font-medium';

/** Widok druku (Ruling 27): treść tylko do odczytu, na żywo z bazy; `window.print()` raz. */
export function NotePrintScreen() {
  const params = NoteParamsSchema.safeParse(useParams());
  if (!params.success) return <Missing />;
  return <PrintNote key={params.data.id} id={params.data.id} />;
}

function Missing() {
  const { t } = useTranslation();
  return (
    <section className="flex flex-col items-start gap-4" data-print-hide>
      <p role="status" className="text-ink">
        {t('notes.editor.missingBar')}
      </p>
      <Link to={ROUTES.notes} className={BUTTON}>
        {t('notes.editor.toList')}
      </Link>
    </section>
  );
}

/** `fonts.ready` + dwie klatki: treść i czcionki są w układzie, zanim otworzy się okno druku. */
function afterLayout(cb: () => void): () => void {
  let cancelled = false;
  let raf = 0;
  // jsdom i część przeglądarek nie mają `document.fonts`
  const fonts: Promise<unknown> = 'fonts' in document ? document.fonts.ready : Promise.resolve();
  void fonts
    .catch(() => undefined)
    .then(() => {
      if (cancelled) return;
      raf = requestAnimationFrame(() => {
        raf = requestAnimationFrame(() => {
          if (!cancelled) cb();
        });
      });
    });
  return () => {
    cancelled = true;
    cancelAnimationFrame(raf);
  };
}

function PrintNote({ id }: { id: string }) {
  const { t } = useTranslation();
  const db = useDb();
  const navigate = useNavigate();
  const location = useLocation();
  // `null` = brak lub usunięta; `undefined` = wczytuję
  const note = useLiveQuery(async (): Promise<Note | null> => {
    const r = await db.notes.get(id);
    return r === undefined || r.deletedAt !== undefined ? null : r;
  }, [db, id]);

  const doc = useMemo(() => (note ? normalizeDoc(note.doc) : null), [note]);
  const docKey = useMemo(() => (doc ? JSON.stringify(doc) : null), [doc]);
  const linkIds = useMemo(() => (doc ? extractLinkedNoteIds(doc, '') : []), [doc]);
  const titles = useNoteTitles(linkIds);

  const editor = useEditor({
    editable: false,
    extensions: buildExtensions({ mode: 'read' }),
    editorProps: {
      attributes: { class: 'note-content', 'aria-label': t('notes.editor.contentLabel') },
    },
  });
  const shownKey = useRef<string | null>(null);
  useEffect(() => {
    if (doc === null || docKey === null || shownKey.current === docKey) return;
    editor.commands.setContent(doc, { emitUpdate: false });
    shownKey.current = docKey;
  }, [editor, doc, docKey]);

  // Samoczynny druk: raz, gdy treść jest już wyrenderowana. Znacznik ustawiany w chwili
  // wywołania (nie planowania), więc podwójny efekt StrictMode nie drukuje dwa razy,
  // a anulowany pierwszy przebieg nie zjada jedynej szansy.
  const autoPrint = PrintStateSchema.safeParse(location.state).success;
  const printed = useRef(false);
  const ready = docKey !== null && titles !== undefined;
  useEffect(() => {
    if (!autoPrint || !ready || printed.current) return;
    return afterLayout(() => {
      if (printed.current) return;
      printed.current = true;
      void navigate(location.pathname + location.search, { replace: true, state: null });
      window.print();
    });
  }, [autoPrint, ready, navigate, location.pathname, location.search]);

  if (note === undefined) {
    return (
      <p role="status" className="text-muted">
        {t('notes.loading')}
      </p>
    );
  }
  if (note === null) return <Missing />;

  const back = () => {
    // `key === 'default'` = pierwsza pozycja historii (np. otwarty adres) — nie ma dokąd cofać
    if (location.key !== 'default') void navigate(-1);
    else void navigate(noteHref(id));
  };

  return (
    <article className="flex flex-col gap-4">
      <div data-print-hide className="flex flex-wrap items-center justify-between gap-2">
        <button type="button" onClick={back} className={GHOST}>
          <ArrowLeft aria-hidden size={18} />
          {t('notes.print.back')}
        </button>
        <button
          type="button"
          onClick={() => {
            window.print();
          }}
          className={BUTTON}
        >
          <Printer aria-hidden size={18} />
          {t('notes.print.print')}
        </button>
      </div>
      <h1 className="font-display text-h1 text-ink break-words">
        {note.title.trim() === '' ? t('notes.untitled') : note.title}
      </h1>
      <NoteTitlesContext value={titles}>
        <EditorContent editor={editor} />
      </NoteTitlesContext>
    </article>
  );
}

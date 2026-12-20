import { useId } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { useRepos } from '@/app/hooks';
import { noteHref } from '@/app/routes';
import { NoteStatusLabel } from './NoteStatusLabel';

/** Notatki linkujące do `noteId` (żywe, bieżące tytuły, na żywo) — Ruling 5, 6. */
export function BacklinksPanel({
  noteId,
  listSearch = '',
}: {
  noteId: string;
  /** `?q`/`?status` listy — przekazywane dalej, żeby „wstecz” z kolejnej notatki wracał tam. */
  listSearch?: string;
}) {
  const { t } = useTranslation();
  const repos = useRepos();
  const headingId = useId();
  const notes = useLiveQuery(
    async () =>
      (await repos.notes.backlinks(noteId)).sort(
        (a, b) => b.updatedAt - a.updatedAt || (a.id < b.id ? -1 : 1),
      ),
    [repos, noteId],
  );
  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-2">
      <h2 id={headingId} className="font-display text-h2 text-ink">
        {t('notes.editor.backlinksTitle')}
      </h2>
      {notes !== undefined && notes.length === 0 && (
        <p className="text-muted">{t('notes.editor.backlinksEmpty')}</p>
      )}
      {notes !== undefined && notes.length > 0 && (
        <ul className="flex flex-col gap-2">
          {notes.map((n) => (
            <li key={n.id}>
              <Link
                to={noteHref(n.id)}
                state={listSearch === '' ? undefined : { listSearch }}
                className="bg-surface rounded-button border-hairline hover:bg-sunk flex min-h-11 items-center justify-between gap-3 border px-4 py-2"
              >
                <span className="text-ink min-w-0 font-semibold break-words">
                  {n.title === '' ? t('notes.untitled') : n.title}
                </span>
                <span className="shrink-0 text-sm">
                  <NoteStatusLabel status={n.status} />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

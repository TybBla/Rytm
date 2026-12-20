import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useSearchParams } from 'react-router';
import { pluralKey } from '@/app/format';
import { useRepos } from '@/app/hooks';
import {
  newNoteHref,
  NotesSearchSchema,
  parseSearch,
  statusFromParam,
  type StatusParam,
} from '@/app/routes';
import { newId } from '@/data/meta';
import { buildNoteList, filterNotes } from '@/domain/noteSearch';
import type { Lang } from '@/i18n';
import { EmptyState } from './EmptyState';
import { NoteRow } from './notes/NoteRow';
import { StatusFilter } from './notes/StatusFilter';

const SEARCH_DEBOUNCE_MS = 150;
const BUTTON =
  'bg-field text-on-field rounded-button inline-flex min-h-11 items-center px-5 font-medium';

interface ParamChanges {
  q?: string | undefined;
  status?: StatusParam | undefined;
}

function withParams(prev: URLSearchParams, changes: ParamChanges): URLSearchParams {
  const next = new URLSearchParams(prev);
  if ('q' in changes) {
    if (changes.q === undefined || changes.q === '') next.delete('q');
    else next.set('q', changes.q);
  }
  if ('status' in changes) {
    if (changes.status === undefined) next.delete('status');
    else next.set('status', changes.status);
  }
  return next;
}

/** Lista notatek (Ruling 20, 21): wyszukiwarka, filtr statusu, wiersze; bez TipTapa. */
export function NotesScreen() {
  const { t, i18n } = useTranslation();
  const lang: Lang = i18n.language === 'en' ? 'en' : 'pl';
  const repos = useRepos();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const { q = '', status: statusParam } = parseSearch(NotesSearchSchema, params);
  const [draft, setDraft] = useState(q);
  // zmiana `q` z zewnątrz (wstecz/naprzód) wraca do pola — dopasowanie stanu w trakcie renderu
  const [seenQ, setSeenQ] = useState(q);
  if (seenQ !== q) {
    setSeenQ(q);
    setDraft(q);
  }

  const notes = useLiveQuery(() => repos.notes.all(), [repos]);
  const items = useMemo(() => (notes === undefined ? undefined : buildNoteList(notes)), [notes]);
  const status = statusFromParam(statusParam);
  const shown = useMemo(
    () => (items === undefined ? [] : filterNotes(items, { query: q, status })),
    [items, q, status],
  );

  const patch = (changes: ParamChanges) => {
    setParams((prev) => withParams(prev, changes), { replace: true });
  };

  // wpisywana fraza trafia do adresu z debounce 150 ms (replace)
  useEffect(() => {
    if (draft === q) return;
    const id = window.setTimeout(() => {
      setParams((prev) => withParams(prev, { q: draft }), { replace: true });
    }, SEARCH_DEBOUNCE_MS);
    return () => {
      window.clearTimeout(id);
    };
  }, [draft, q, setParams]);

  if (items === undefined) return null;

  const listSearch = params.size === 0 ? '' : `?${params.toString()}`;
  const create = () => {
    void navigate(newNoteHref(newId()), {
      state: listSearch === '' ? undefined : { listSearch },
    });
  };
  const clearSearch = () => {
    setDraft('');
    patch({ q: '', status: undefined });
  };

  if (items.length === 0) {
    return (
      <EmptyState
        title={t('notes.emptyTitle')}
        body={t('notes.emptyBody')}
        action={{ label: t('notes.new'), onClick: create }}
      />
    );
  }

  return (
    <section className="flex flex-col gap-4">
      <header className="flex flex-wrap items-center justify-between gap-3 px-1">
        <h1 className="font-display text-h1 text-ink min-w-0 break-words">{t('notes.title')}</h1>
        <button type="button" onClick={create} className={BUTTON}>
          {t('notes.new')}
        </button>
      </header>
      <input
        type="search"
        value={draft}
        onChange={(e) => {
          setDraft(e.target.value);
        }}
        maxLength={200}
        aria-label={t('notes.search')}
        placeholder={t('notes.search')}
        className="border-control bg-surface rounded-button min-h-11 w-full min-w-0 border px-4"
      />
      <StatusFilter
        value={statusParam}
        onChange={(v) => {
          patch({ status: v });
        }}
      />
      <p aria-live="polite" className="text-muted px-1 text-sm">
        {t(`notes.results.${pluralKey(lang, shown.length)}`, { n: shown.length })}
      </p>
      {shown.length === 0 ? (
        <div className="flex flex-col items-start gap-3 px-1 py-4">
          <h2 className="font-display text-h2 text-ink">{t('notes.noResults')}</h2>
          <p className="text-muted">{t('notes.noResultsBody')}</p>
          <button type="button" onClick={clearSearch} className={BUTTON}>
            {t('notes.clearSearch')}
          </button>
        </div>
      ) : (
        <ul className="flex flex-col gap-2">
          {shown.map((item) => (
            <NoteRow key={item.id} item={item} lang={lang} listSearch={listSearch} />
          ))}
        </ul>
      )}
    </section>
  );
}

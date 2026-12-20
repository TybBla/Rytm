import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { pluralKey } from '@/app/format';
import { noteHref } from '@/app/routes';
import type { NoteListItem } from '@/domain/noteSearch';
import type { Lang } from '@/i18n';
import { NoteStatusLabel } from './NoteStatusLabel';

/** Wiersz listy (Ruling 21): cały jest linkiem, min. 46 px; długie tytuły zawijane i przycinane. */
export function NoteRow({
  item,
  lang,
  listSearch = '',
}: {
  item: NoteListItem;
  lang: Lang;
  /** `?q`/`?status` listy — „wstecz” w edytorze wraca do tego samego widoku. */
  listSearch?: string;
}) {
  const { t } = useTranslation();
  const hasLinks = item.links > 0 || item.backlinks > 0;
  return (
    <li>
      <Link
        to={noteHref(item.id)}
        state={listSearch === '' ? undefined : { listSearch }}
        className="bg-surface rounded-button border-hairline hover:bg-sunk block min-h-[46px] border px-4 py-3"
      >
        <span className="flex items-start justify-between gap-3">
          <span className="text-ink line-clamp-2 min-w-0 font-semibold break-words">
            {item.title === '' ? t('notes.untitled') : item.title}
          </span>
          <span className="shrink-0 text-sm">
            <NoteStatusLabel status={item.status} />
          </span>
        </span>
        {item.excerpt !== '' && (
          <span className="text-muted mt-1 line-clamp-2 block break-words">{item.excerpt}</span>
        )}
        {hasLinks && (
          <span className="text-muted mt-1 block text-sm">
            {t(`notes.links.${pluralKey(lang, item.links)}`, { n: item.links })}
            {' · '}
            {t(`notes.backlinks.${pluralKey(lang, item.backlinks)}`, { n: item.backlinks })}
          </span>
        )}
      </Link>
    </li>
  );
}

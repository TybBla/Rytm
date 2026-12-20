import type { RytmDB } from '@/data/db';
import { toDayKey } from '@/domain/day';
import { extractLinkedNoteIds, normalizeDoc } from '@/domain/noteDoc';
import { docToMarkdown, exportFileName } from '@/domain/noteMarkdown';
import type { Lang } from '@/i18n';
import { downloadText } from './download';
import { buildNoteHtml, readPalette } from './exportHtml';

export interface ExportNoteParams {
  db: RytmDB;
  kind: 'md' | 'html';
  title: string;
  /** Bieżący dokument edytora (JSON); przechodzi przez `normalizeDoc`. */
  doc: unknown;
  lang: Lang;
  timeZone: string;
  /** Etykieta dla linków do notatek bez tytułu. */
  untitled: string;
  now: number;
}

/**
 * Bieżące tytuły celów linków (`bulkGet` tylko dla id z dokumentu). Żywa notatka → tytuł
 * (pusty → `untitled`); usunięta/nieistniejąca → `undefined` (martwy link).
 */
export async function resolveLinkTitles(
  db: RytmDB,
  doc: unknown,
  untitled: string,
): Promise<(id: string) => string | undefined> {
  const ids = extractLinkedNoteIds(normalizeDoc(doc), '');
  const recs = await db.notes.bulkGet(ids);
  const map = new Map<string, string>();
  ids.forEach((id, i) => {
    const r = recs[i];
    if (r !== undefined && r.deletedAt === undefined) map.set(id, r.title.trim() || untitled);
  });
  return (id) => map.get(id);
}

/** Eksport jednej notatki do pliku `.md` / `.html` (pobranie przez `downloadText`). */
export async function exportNote(p: ExportNoteParams): Promise<string> {
  const resolveTitle = await resolveLinkTitles(p.db, p.doc, p.untitled);
  const fileName = exportFileName(p.title, p.kind, toDayKey(p.now, p.timeZone));
  if (p.kind === 'md') {
    const md = docToMarkdown(normalizeDoc(p.doc), { title: p.title, resolveTitle });
    downloadText(fileName, 'text/markdown', md);
  } else {
    const html = buildNoteHtml(
      { title: p.title, doc: p.doc },
      { lang: p.lang, resolveTitle, palette: readPalette() },
    );
    downloadText(fileName, 'text/html', html);
  }
  return fileName;
}

/**
 * Szkic awaryjny notatki w `localStorage` (Ruling 11 etapu 1e): zapis synchroniczny przy
 * ukryciu karty, `pagehide`, oddaniu karty i `versionchange`, bo zapis IndexedDB w `pagehide`
 * nie ma gwarancji ukończenia. Wszystkie błędy pamięci (limit, tryb prywatny) są połykane —
 * szkic to zabezpieczenie, nie może zatrzymać zapisu do bazy.
 */
import type { TFunction } from 'i18next';
import { z } from 'zod';
import { NoteDocSchema, NoteStatusSchema, type Note, type NoteStatus } from '@/data/schemas';
import { normalizeDoc, sameDocContent, type NoteDoc } from '@/domain/noteDoc';
import type { Lang } from '@/i18n';

export const NoteDraftSchema = z.object({
  v: z.literal(1),
  noteId: z.string().min(1),
  title: z.string(),
  doc: NoteDocSchema,
  status: NoteStatusSchema,
  /** `fieldClock.doc` wersji, na której oparto zmiany; `null` = notatka bez zapisanej treści. */
  baseDocClock: z.number().nullable(),
  at: z.number(),
});
export type NoteDraft = z.infer<typeof NoteDraftSchema>;

const DRAFT_PREFIX = 'rytm.noteDraft.';

export function draftKey(id: string): string {
  return DRAFT_PREFIX + id;
}

/**
 * `localStorage` albo `null`, gdy go nie ma lub sam dostęp rzuca (tryb prywatny, zablokowane
 * cookies). `host` = `globalThis` (parametr dla testów).
 */
export function safeStorage(host: object = globalThis): Storage | null {
  try {
    const s: unknown = Reflect.get(host, 'localStorage');
    if (typeof s !== 'object' || s === null) return null;
    // cast: obiekt `localStorage` gospodarza — typ `Storage` z lib.dom
    return s as Storage;
  } catch {
    return null;
  }
}

/** Szkic notatki `id` albo `null` (brak, zły JSON, obcy kształt, inna notatka, błąd pamięci). */
export function readDraft(storage: Pick<Storage, 'getItem'> | null, id: string): NoteDraft | null {
  if (storage === null) return null;
  try {
    const raw = storage.getItem(draftKey(id));
    if (raw === null) return null;
    const parsed = NoteDraftSchema.safeParse(JSON.parse(raw));
    if (!parsed.success || parsed.data.noteId !== id) return null;
    return parsed.data;
  } catch {
    return null;
  }
}

/** Surowy wpis szkicu `id` (dokładnie to, co jest w pamięci) albo `null` (brak, błąd pamięci). */
export function readDraftRaw(storage: Pick<Storage, 'getItem'> | null, id: string): string | null {
  if (storage === null) return null;
  try {
    return storage.getItem(draftKey(id));
  } catch {
    return null;
  }
}

/** Postać zapisywana przez `writeDraft` — porównanie w `clearDraftIfSame`. */
export function serializeDraft(d: NoteDraft): string {
  return JSON.stringify(d);
}

/** `true` = szkic zapisany; `false` przy braku pamięci lub błędzie (np. `QuotaExceededError`). */
export function writeDraft(storage: Pick<Storage, 'setItem'> | null, d: NoteDraft): boolean {
  if (storage === null) return false;
  try {
    storage.setItem(draftKey(d.noteId), serializeDraft(d));
    return true;
  } catch {
    return false;
  }
}

export function clearDraft(storage: Pick<Storage, 'removeItem'> | null, id: string): void {
  if (storage === null) return;
  try {
    storage.removeItem(draftKey(id));
  } catch {
    // zostaje — przy kolejnym otwarciu `resolveDraft` da `discard`/`copy`
  }
}

/**
 * Usuwa szkic tylko, gdy w pamięci jest nadal dokładnie `raw` (porównaj-i-usuń): późny zapis
 * karty, która oddała edycję, nie skasuje szkicu zapisanego od tamtej pory przez nową kartę.
 * `true` = usunięto.
 */
export function clearDraftIfSame(
  storage: Pick<Storage, 'getItem' | 'removeItem'> | null,
  id: string,
  raw: string,
): boolean {
  if (storage === null) return false;
  try {
    if (storage.getItem(draftKey(id)) !== raw) return false;
    storage.removeItem(draftKey(id));
    return true;
  } catch {
    return false;
  }
}

export type DraftResolution = 'discard' | 'apply' | 'copy' | 'create';

/**
 * Co zrobić ze szkicem przy otwarciu notatki przez kartę-właściciela (Ruling 11):
 * - `create` — brak rekordu (szkic nowej notatki) → utwórz z niego;
 * - `discard` — treść (dokument, tytuł, status) równa rekordowi → usuń szkic;
 * - `copy` — rekord usunięty albo zmieniony od bazy szkicu → szkic jako kopia konfliktowa;
 * - `apply` — rekord niezmieniony od bazy szkicu → wczytaj szkic do edytora i zapisz.
 *
 * Dokumenty porównywane po `normalizeDoc` + `sameDocContent` (szkic pochodzi z `getJSON`,
 * kolejność znaczników może się różnić od rekordu). Rekord bez `fieldClock.doc` ma bazę
 * `null` — jak w `notes.saveContent`.
 */
export function resolveDraft(d: NoteDraft, rec: Note | undefined): DraftResolution {
  if (rec === undefined) return 'create';
  const same =
    d.title === rec.title &&
    d.status === rec.status &&
    sameDocContent(normalizeDoc(d.doc), normalizeDoc(rec.doc));
  if (same) return 'discard';
  if (rec.deletedAt !== undefined) return 'copy';
  const recClock = rec.fieldClock['doc'] ?? null;
  return recClock === d.baseDocClock ? 'apply' : 'copy';
}

/** „19.12, 14:05” — dzień.miesiąc i godzina w lokalizacji `lang` i strefie `timeZone`. */
export function formatCopyStamp(at: number, lang: Lang, timeZone?: string): string {
  const zone = timeZone === undefined ? {} : { timeZone };
  const date = new Intl.DateTimeFormat(lang, { day: '2-digit', month: '2-digit', ...zone }).format(
    at,
  );
  const time = new Intl.DateTimeFormat(lang, {
    hour: '2-digit',
    minute: '2-digit',
    ...zone,
  }).format(at);
  return `${date}, ${time}`;
}

/**
 * Tytuł kopii: `conflict` — wersja z bazy przegrana w CAS (`saveContent`, Ruling 13),
 * `draft` — szkic awaryjny nieaktualny względem rekordu (Ruling 11). Pusty tytuł → bez
 * wiodącej spacji.
 */
export function noteCopyTitle(
  kind: 'conflict' | 'draft',
  title: string,
  at: number,
  t: TFunction,
  lang: Lang,
  timeZone?: string,
): string {
  const key =
    kind === 'conflict' ? 'notes.editor.conflictCopyTitle' : 'notes.editor.draftCopyTitle';
  return t(key, { title, date: formatCopyStamp(at, lang, timeZone) }).trim();
}

/** Szkic z migawki autozapisu (`NoteSnapshot` z `noteSaver`). */
export function draftFromSnapshot(
  noteId: string,
  snap: { title: string; doc: NoteDoc; status: NoteStatus },
  baseDocClock: number | null,
  at: number,
): NoteDraft {
  return {
    v: 1,
    noteId,
    title: snap.title,
    doc: { ...snap.doc },
    status: snap.status,
    baseDocClock,
    at,
  };
}

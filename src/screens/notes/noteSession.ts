/**
 * Typy sesji edytora bez TipTapa — importowane przez paski i testy spoza leniwego chunka
 * (`editor/useNoteSession.ts` ciągnie ProseMirrora).
 */
import type { TabCoordinator } from '@/app/focus/tabCoordinator';
import type { VisibilitySource } from '@/app/notes/noteSaver';

/** `error` = wczytanie się nie powiodło („Spróbuj ponownie” tworzy sesję od nowa). */
export type NoteRole = 'loading' | 'owner' | 'reader' | 'missing' | 'deleted' | 'error';

/** Czas na „Cofnij” po usunięciu (jak w 1c). */
export const NOTE_UNDO_MS = 5000;

/** Zależności wstrzykiwane w testach (domyślnie przeglądarka). */
export interface NoteSessionDeps {
  createCoordinator?: (noteId: string) => TabCoordinator;
  storage?: Storage | null;
  win?: EventTarget;
  doc?: VisibilitySource;
}

import type { Editor } from '@tiptap/core';
import { toast } from 'sonner';
import type { Repositories } from '@/data/repositories';
import { WIKI_LINK } from '@/domain/noteDoc';
import { i18n } from '@/i18n';
import { trackMapping } from './trackMapping';

function isGone(editor: Editor): boolean {
  return editor.isDestroyed;
}

/**
 * Ruling 7b: „Utwórz notatkę” na martwym linku — tworzy notatkę o tytule `label` i przepina
 * **tylko ten węzeł** na nowe id. Pozycja węzła jest przeliczana przez zmiany dokumentu w
 * trakcie `await`; jeśli węzła już nie ma (usunięty), nic nie przepinamy (notatka zostaje).
 */
export async function createFromDeadLink(
  editor: Editor,
  repos: Pick<Repositories, 'notes'>,
  label: string,
  pos: number,
): Promise<void> {
  const node = editor.state.doc.nodeAt(pos);
  if (node?.type.name !== WIKI_LINK) return;
  const oldId = typeof node.attrs.noteId === 'string' ? node.attrs.noteId : '';
  const tracker = trackMapping(editor);
  try {
    const created = await repos.notes.create({ title: label }, Date.now());
    if (isGone(editor)) return;
    if (!editor.isEditable) {
      toast(i18n.t('notes.link.readOnlyNow'));
      return;
    }
    const target = tracker.map(pos);
    const now = editor.state.doc.nodeAt(target);
    if (now?.type.name !== WIKI_LINK || now.attrs.noteId !== oldId) return;
    editor
      .chain()
      .setNodeSelection(target)
      .updateAttributes(WIKI_LINK, { noteId: created.id })
      .setTextSelection(target + now.nodeSize)
      .focus()
      .run();
  } catch {
    toast.error(i18n.t('notes.link.createFailed'));
  } finally {
    tracker.stop();
  }
}

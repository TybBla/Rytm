import type { Editor } from '@tiptap/core';
import { toast } from 'sonner';
import type { Repositories } from '@/data/repositories';
import { WIKI_LINK } from '@/domain/noteDoc';
import { i18n } from '@/i18n';

/** Pozycja węzła `wikiLink` z `noteId` i `label` — `pos` z kliknięcia albo (gdy dokument się zmienił) pierwszy pasujący. */
function findLink(editor: Editor, pos: number, noteId: string, label: string): number | null {
  const at = editor.state.doc.nodeAt(pos);
  if (at?.type.name === WIKI_LINK && at.attrs.noteId === noteId) return pos;
  let found: number | null = null;
  editor.state.doc.descendants((n, p) => {
    if (
      found === null &&
      n.type.name === WIKI_LINK &&
      n.attrs.noteId === noteId &&
      n.attrs.label === label
    ) {
      found = p;
    }
    return found === null;
  });
  return found;
}

/**
 * Ruling 7b: „Utwórz notatkę” na martwym linku — tworzy notatkę o tytule `label` i przepina
 * **tylko ten węzeł** na nowe id (przez `updateAttributes` na zaznaczonym węźle).
 */
export async function createFromDeadLink(
  editor: Editor,
  repos: Repositories,
  label: string,
  pos: number,
): Promise<void> {
  const node = editor.state.doc.nodeAt(pos);
  if (node?.type.name !== WIKI_LINK) return;
  const oldId = typeof node.attrs.noteId === 'string' ? node.attrs.noteId : '';
  try {
    const created = await repos.notes.create({ title: label }, Date.now());
    if (editor.isDestroyed) return;
    const target = findLink(editor, pos, oldId, label);
    if (target === null) return;
    editor
      .chain()
      .setNodeSelection(target)
      .updateAttributes(WIKI_LINK, { noteId: created.id })
      .run();
  } catch {
    toast.error(i18n.t('notes.link.createFailed'));
  }
}

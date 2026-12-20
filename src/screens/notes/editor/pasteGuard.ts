import { Extension } from '@tiptap/core';
import { Plugin, PluginKey } from '@tiptap/pm/state';

/** Ruling 17: dłuższa wklejka jest odrzucana w całości (nic nie jest przycinane po cichu). */
export const MAX_PASTE_CHARS = 100_000;

/**
 * Wklejka bez `text/plain` (sam HTML) — limit na surowy HTML. Word/strony WWW rozdmuchują
 * HTML kilkadziesiąt razy względem tekstu, więc limit jest luźny: chroni tylko przed
 * zawieszeniem karty przy parsowaniu wielomegabajtowego HTML-a.
 */
export const MAX_PASTE_HTML_CHARS = 50 * MAX_PASTE_CHARS;

type ClipboardLike = Pick<DataTransfer, 'getData'>;

/** Czy wklejka przekracza limit (sprawdzane **przed** parsowaniem HTML przez ProseMirror). */
export function isPasteTooLong(data: ClipboardLike | null | undefined): boolean {
  if (data === null || data === undefined) return false;
  const text = data.getData('text/plain');
  if (text !== '') return text.length > MAX_PASTE_CHARS;
  return data.getData('text/html').length > MAX_PASTE_HTML_CHARS;
}

export const pasteGuardKey = new PluginKey('notePasteGuard');

/**
 * `handleDOMEvents.paste` działa przed `parseFromClipboard`, więc za długa wklejka nie jest
 * w ogóle parsowana. Odrzucona wklejka nie tworzy transakcji — „Cofnij” cofa poprzednią zmianę.
 */
export function pasteGuard(onTooLong: () => void): Extension {
  return Extension.create({
    name: 'notePasteGuard',
    addProseMirrorPlugins() {
      return [
        new Plugin({
          key: pasteGuardKey,
          props: {
            handleDOMEvents: {
              paste: (_view, event) => {
                if (!isPasteTooLong(event.clipboardData)) return false;
                event.preventDefault();
                onTooLong();
                return true;
              },
            },
          },
        }),
      ];
    },
  });
}

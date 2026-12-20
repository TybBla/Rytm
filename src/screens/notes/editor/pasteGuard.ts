import { Extension } from '@tiptap/core';
import type { Slice } from '@tiptap/pm/model';
import { Plugin, PluginKey } from '@tiptap/pm/state';

/** Ruling 17: dłuższa wklejka jest odrzucana w całości (nic nie jest przycinane po cichu). */
export const MAX_PASTE_CHARS = 100_000;

/**
 * Wklejka bez `text/plain` (sam HTML) — limit na surowy HTML przed parsowaniem. Word/strony
 * WWW rozdmuchują HTML kilkadziesiąt razy względem tekstu, więc ten limit jest luźny i chroni
 * tylko przed zawieszeniem karty; właściwy limit tekstu sprawdza `sliceTooLong` po parsowaniu.
 */
export const MAX_PASTE_HTML_CHARS = 50 * MAX_PASTE_CHARS;

type ClipboardLike = Pick<DataTransfer, 'getData'>;

/** Etap 1 (przed parsowaniem): surowy `text/plain` albo — gdy go brak — surowy HTML. */
export function isPasteTooLong(data: ClipboardLike | null | undefined): boolean {
  if (data === null || data === undefined) return false;
  const text = data.getData('text/plain');
  if (text !== '') return text.length > MAX_PASTE_CHARS;
  return data.getData('text/html').length > MAX_PASTE_HTML_CHARS;
}

/** Etap 2 (po parsowaniu): tekst wycinka — łapie HTML z krótkim albo bez `text/plain`. */
export function sliceTooLong(slice: Slice): boolean {
  return slice.content.textBetween(0, slice.content.size, '\n').length > MAX_PASTE_CHARS;
}

export const pasteGuardKey = new PluginKey('notePasteGuard');

/**
 * Wklejanie i upuszczanie: najpierw surowe dane (`handleDOMEvents`, zanim ProseMirror sparsuje
 * HTML), potem tekst sparsowanego wycinka (`handlePaste`/`handleDrop`). Odrzucenie nie tworzy
 * transakcji — „Cofnij” cofa poprzednią zmianę.
 */
export function pasteGuard(onTooLong: () => void): Extension {
  const reject = (event: Event): true => {
    event.preventDefault();
    onTooLong();
    return true;
  };
  return Extension.create({
    name: 'notePasteGuard',
    addProseMirrorPlugins() {
      return [
        new Plugin({
          key: pasteGuardKey,
          props: {
            handleDOMEvents: {
              paste: (_view, event) => isPasteTooLong(event.clipboardData) && reject(event),
              drop: (_view, event) => isPasteTooLong(event.dataTransfer) && reject(event),
            },
            handlePaste: (_view, event, slice) => sliceTooLong(slice) && reject(event),
            handleDrop: (_view, event, slice) => sliceTooLong(slice) && reject(event),
          },
        }),
      ];
    },
  });
}

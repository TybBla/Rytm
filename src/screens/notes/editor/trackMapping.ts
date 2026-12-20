import type { Editor } from '@tiptap/core';
import { Mapping } from '@tiptap/pm/transform';

/**
 * Śledzi zmiany dokumentu od chwili wywołania: `map(pos)` przelicza pozycję sprzed zmian na
 * bieżącą (async w trakcie pisania). `stop()` odpina nasłuch — wołać zawsze po zakończeniu.
 */
export function trackMapping(editor: Editor): { map: (pos: number) => number; stop: () => void } {
  const mapping = new Mapping();
  const onTransaction = ({ transaction }: { transaction: { mapping: Mapping } }): void => {
    mapping.appendMapping(transaction.mapping);
  };
  editor.on('transaction', onTransaction);
  return {
    map: (pos) => mapping.map(pos),
    stop: () => {
      editor.off('transaction', onTransaction);
    },
  };
}

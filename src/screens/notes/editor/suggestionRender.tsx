import { createRoot, type Root } from 'react-dom/client';
import { type SuggestionKeyDownProps, type SuggestionProps } from '@tiptap/suggestion';
import { SuggestionPopup, type PopupOption } from './SuggestionPopup';

export interface SuggestionRenderConfig<T> {
  label: () => string;
  /** Tekst przy braku pozycji; bez niego menu przy braku trafień znika, a klawisze lecą do edytora. */
  emptyText?: () => string;
  toOption: (item: T) => PopupOption;
}

interface Renderer<T> {
  onStart: (props: SuggestionProps<T, T>) => void;
  onUpdate: (props: SuggestionProps<T, T>) => void;
  onKeyDown: (props: SuggestionKeyDownProps) => boolean;
  onExit: () => void;
}

let counter = 0;

/**
 * Most Suggestion (poza Reactem) → `SuggestionPopup`. Jedna instancja na `render()` Suggestion.
 * Nawigacja: strzałki (zawijanie), Home/End, Enter/Tab wybiera, Esc zamyka (obsługuje je
 * sam Suggestion). Kompozycja IME: Suggestion nie woła `onKeyDown` przy `isComposing`, a my
 * dodatkowo ignorujemy `keyCode 229`. Na edytorze ustawiamy wzorzec combobox
 * (`aria-controls`/`aria-expanded`/`aria-activedescendant`), by czytnik ogłaszał pozycje.
 */
export function createSuggestionRender<T>(cfg: SuggestionRenderConfig<T>): () => Renderer<T> {
  return () => {
    const listId = `note-suggest-${String(++counter)}`;
    let root: Root | null = null;
    let host: HTMLDivElement | null = null;
    let items: readonly T[] = [];
    let selected = 0;
    let props: SuggestionProps<T, T> | null = null;
    let queryKey = '';

    const ariaTarget = (): HTMLElement | null => props?.editor.view.dom ?? null;
    const sync = (): void => {
      if (root === null || props === null) return;
      const p = props;
      root.render(
        <SuggestionPopup
          options={items.map(cfg.toOption)}
          selected={selected}
          clientRect={p.clientRect}
          label={cfg.label()}
          emptyText={cfg.emptyText?.()}
          listId={listId}
          onHover={(i) => {
            selected = i;
            sync();
          }}
          onSelect={(i) => {
            const item = items[i];
            if (item !== undefined) p.command(item);
          }}
        />,
      );
      const el = ariaTarget();
      if (el !== null) {
        el.setAttribute('aria-controls', listId);
        el.setAttribute('aria-expanded', 'true');
        el.setAttribute('aria-haspopup', 'listbox');
        if (items.length > 0)
          el.setAttribute('aria-activedescendant', `${listId}-${String(selected)}`);
        else el.removeAttribute('aria-activedescendant');
      }
    };

    const apply = (next: SuggestionProps<T, T>): void => {
      const key = `${next.query}\u0000${String(next.items.length)}`;
      if (key !== queryKey) selected = 0;
      queryKey = key;
      props = next;
      items = next.items;
      if (selected >= items.length) selected = 0;
      sync();
    };

    return {
      onStart(next) {
        host = document.createElement('div');
        document.body.appendChild(host);
        root = createRoot(host);
        apply(next);
      },
      onUpdate: apply,
      onKeyDown({ event }) {
        if (event.isComposing || event.key === 'Process') return false;
        const n = items.length;
        if (n === 0) {
          // z komunikatem „brak” Enter/Tab nie wstawia nowej linii pod wyskakującym oknem
          return cfg.emptyText !== undefined && (event.key === 'Enter' || event.key === 'Tab');
        }
        switch (event.key) {
          case 'ArrowDown':
            selected = (selected + 1) % n;
            break;
          case 'ArrowUp':
            selected = (selected - 1 + n) % n;
            break;
          case 'Home':
            selected = 0;
            break;
          case 'End':
            selected = n - 1;
            break;
          case 'Enter':
          case 'Tab': {
            const item = items[selected];
            if (item !== undefined) props?.command(item);
            return true;
          }
          default:
            return false;
        }
        sync();
        return true;
      },
      onExit() {
        const el = ariaTarget();
        if (el !== null) {
          el.removeAttribute('aria-controls');
          el.removeAttribute('aria-expanded');
          el.removeAttribute('aria-haspopup');
          el.removeAttribute('aria-activedescendant');
        }
        const r = root;
        const h = host;
        root = null;
        host = null;
        props = null;
        items = [];
        queryKey = '';
        // odmontowanie poza bieżącym renderem Reacta (Suggestion może wyjść w jego trakcie)
        queueMicrotask(() => {
          r?.unmount();
          h?.remove();
        });
      },
    };
  };
}

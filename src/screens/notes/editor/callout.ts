import { findParentNode, mergeAttributes, Node } from '@tiptap/core';
import {
  CALLOUT_COLORS,
  CALLOUT_EMOJI,
  type CalloutColor,
  type CalloutEmoji,
} from '@/domain/noteDoc';

/** Ruling 4: blok `callout { emoji, color }` z treścią `block+` (zagnieżdżanie dozwolone). */

export const CALLOUT_CLASS: Readonly<Record<CalloutColor, string>> = {
  sage: 'note-callout-sage',
  clay: 'note-callout-clay',
  sand: 'note-callout-sand',
  sky: 'note-callout-sky',
};

const DEFAULT_EMOJI: CalloutEmoji = '💡';
const DEFAULT_COLOR: CalloutColor = 'sage';

export function calloutEmoji(v: unknown): CalloutEmoji {
  return CALLOUT_EMOJI.find((x) => x === v) ?? DEFAULT_EMOJI;
}

export function calloutColor(v: unknown): CalloutColor {
  return CALLOUT_COLORS.find((x) => x === v) ?? DEFAULT_COLOR;
}

export interface CalloutAttrs {
  emoji: CalloutEmoji;
  color: CalloutColor;
}

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    callout: {
      setCallout: (attrs?: Partial<CalloutAttrs>) => ReturnType;
      updateCallout: (attrs: Partial<CalloutAttrs>) => ReturnType;
      unsetCallout: () => ReturnType;
    };
  }
}

const isCallout = findParentNode((n) => n.type.name === 'callout');

export const Callout = Node.create({
  name: 'callout',
  group: 'block',
  content: 'block+',
  defining: true,

  addAttributes() {
    return {
      emoji: {
        default: DEFAULT_EMOJI,
        parseHTML: (el) => calloutEmoji(el.getAttribute('data-emoji')),
        renderHTML: () => ({}),
      },
      color: {
        default: DEFAULT_COLOR,
        parseHTML: (el) => calloutColor(el.getAttribute('data-color')),
        renderHTML: () => ({}),
      },
    };
  },

  parseHTML() {
    return [
      {
        tag: 'div[data-callout]',
        // Emoji (`span` poza treścią) nie trafia do dokumentu.
        contentElement: (el) => el.querySelector(':scope > [data-callout-body]') ?? el,
      },
    ];
  },

  renderHTML({ node, HTMLAttributes }) {
    const emoji = calloutEmoji(node.attrs.emoji);
    const color = calloutColor(node.attrs.color);
    return [
      'div',
      mergeAttributes(HTMLAttributes, {
        'data-callout': '',
        'data-emoji': emoji,
        'data-color': color,
        class: `note-callout ${CALLOUT_CLASS[color]}`,
      }),
      [
        'span',
        { class: 'note-callout-emoji', 'aria-hidden': 'true', contenteditable: 'false' },
        emoji,
      ],
      ['div', { class: 'note-callout-body', 'data-callout-body': '' }, 0],
    ];
  },

  addCommands() {
    return {
      setCallout:
        (attrs) =>
        ({ commands }) =>
          commands.wrapIn(this.name, {
            emoji: calloutEmoji(attrs?.emoji),
            color: calloutColor(attrs?.color),
          }),
      updateCallout:
        (attrs) =>
        ({ state, tr, dispatch }) => {
          // Najbliższy callout (przy zagnieżdżonych — wewnętrzny), nie wszystkie w zaznaczeniu.
          const found = isCallout(state.selection);
          if (found === undefined) return false;
          if (dispatch !== undefined) {
            tr.setNodeMarkup(found.pos, undefined, {
              emoji: calloutEmoji(attrs.emoji ?? found.node.attrs.emoji),
              color: calloutColor(attrs.color ?? found.node.attrs.color),
            });
          }
          return true;
        },
      unsetCallout:
        () =>
        ({ commands }) =>
          commands.lift(this.name),
    };
  },
});

import type { TFunction } from 'i18next';
import type { Category } from '@/data/schemas';

/** Nazwa kategorii do wyświetlenia (domyślne — przetłumaczone, własne — nazwa użytkownika). */
export function categoryName(c: Category | undefined, t: TFunction): string | undefined {
  if (c === undefined) return undefined;
  switch (c.key) {
    case 'custom':
      return c.name;
    case 'study':
      return t('categories.study');
    case 'work':
      return t('categories.work');
    case 'reading':
      return t('categories.reading');
  }
}

export interface CategoryStyle {
  block: string;
  text: string;
  dot: string;
  badge: string;
}

const STYLES = {
  study: {
    block: 'bg-block-study',
    text: 'text-cat-study-text',
    dot: 'bg-cat-study',
    badge: 'bg-cat-study-text',
  },
  work: {
    block: 'bg-block-work',
    text: 'text-cat-work-text',
    dot: 'bg-cat-work',
    badge: 'bg-cat-work-text',
  },
  reading: {
    block: 'bg-block-reading',
    text: 'text-cat-reading-text',
    dot: 'bg-cat-reading',
    badge: 'bg-cat-reading-text',
  },
} as const satisfies Record<string, CategoryStyle>;

const NEUTRAL: CategoryStyle = {
  block: 'bg-surface border border-hairline',
  text: 'text-muted',
  dot: 'bg-control',
  badge: 'bg-ink',
};

export function categoryStyle(c: Category | undefined): CategoryStyle {
  if (c === undefined || c.key === 'custom') return NEUTRAL;
  return STYLES[c.key];
}

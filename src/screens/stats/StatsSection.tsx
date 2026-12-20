import { useId, type ReactNode } from 'react';

interface StatsSectionProps {
  /** Prefiks identyfikatora nagłówka (`<id>-title`). */
  id: string;
  title: string;
  children?: ReactNode;
  /** Element obok nagłówka (np. legenda). */
  aside?: ReactNode;
}

/** Sekcja ekranu Statystyki: nagłówek `h2` bez karty z ramką. */
export function StatsSection({ id, title, children, aside }: StatsSectionProps) {
  const reactId = useId();
  const headingId = `${id}-${reactId}-title`;
  return (
    <section aria-labelledby={headingId} className="mt-8">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id={headingId} className="font-display text-h2 text-ink">
          {title}
        </h2>
        {aside}
      </div>
      {children}
    </section>
  );
}

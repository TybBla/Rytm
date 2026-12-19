import type { ReactNode } from 'react';

export function Section({
  id,
  title,
  children,
}: {
  id: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={id} className="bg-surface rounded-field flex flex-col gap-1 p-4">
      <h2 id={id} className="font-display text-h2 text-ink mb-1">
        {title}
      </h2>
      {children}
    </section>
  );
}
